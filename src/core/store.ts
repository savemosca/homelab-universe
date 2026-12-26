import { create } from 'zustand'
import type { Body, Status, System, Universe } from '../../shared/universe.ts'
import { layoutKey, layoutUniverse, type Layout } from './layout.ts'
import { statusLabel } from './format.ts'

export interface Focus { systemId?: string; bodyId?: string }
export interface Notice { id: number; bodyId: string; status: Status; text: string }

interface State {
  universe?: Universe
  layout?: Layout
  bodies: Map<string, Body>
  connection: 'connecting' | 'open' | 'lost'
  phase: 'intro' | 'explore'
  focus: Focus
  hovered?: string
  panel?: 'search' | 'legend' | 'themes'
  searchQuery: string
  details: boolean
  notices: Notice[]
  themeId: string
  receive(u: Universe): void
  travel(focus: Focus): void
  up(): void
  step(by: 1 | -1): void
  set(partial: Partial<Pick<State, 'hovered' | 'panel' | 'details' | 'phase' | 'connection' | 'searchQuery' | 'themeId'>>): void
  dismiss(id: number): void
}

/** The tour visits the busiest planets first. */
export const tourOrder = (s: System) =>
  [...s.bodies].sort((a, b) => (b.memoryBytes ?? 0) - (a.memoryBytes ?? 0) || a.name.localeCompare(b.name))

const parseHash = (): Focus => {
  const [systemId, bodyId] = location.hash.replace(/^#\/?/, '').split('/').map((p) => {
    try { return decodeURIComponent(p) } catch { return '' }
  })
  return { systemId: systemId || undefined, bodyId: bodyId || undefined }
}
const toHash = (f: Focus) => `#/${[f.systemId, f.bodyId].filter(Boolean).map((p) => encodeURIComponent(p!)).join('/')}`

const valid = (f: Focus, u: Universe | undefined): Focus => {
  const system = u?.systems.find((s) => s.id === f.systemId)
  if (!system) return {}
  return system.bodies.some((b) => b.id === f.bodyId) ? f : { systemId: system.id }
}

let noticeId = 0

export const useStore = create<State>((set, get) => ({
  bodies: new Map(),
  connection: 'connecting',
  phase: sessionStorage.getItem('introSeen') ? 'explore' : 'intro',
  focus: {},
  searchQuery: '',
  details: false,
  notices: [],
  themeId: localStorage.getItem('theme') ?? 'deep-space',

  receive(universe) {
    const { bodies: before, layout, focus, notices, universe: previous } = get()
    const bodies = new Map(universe.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const)))
    const changes: Notice[] = []
    for (const b of bodies.values()) {
      const old = before.get(b.id)
      if (old && old.status !== b.status) {
        changes.push({ id: ++noticeId, bodyId: b.id, status: b.status, text: `${b.name}: ${statusLabel[b.status].toLowerCase()}` })
      }
    }
    set({
      universe,
      bodies,
      connection: 'open',
      layout: layout?.key === layoutKey(universe) ? layout : layoutUniverse(universe),
      focus: valid(previous ? focus : parseHash(), universe),
      notices: [...notices, ...changes].slice(-4),
    })
  },

  travel(next) {
    const focus = valid(next, get().universe)
    set({ focus, panel: undefined, hovered: undefined, details: focus.bodyId ? get().details : false })
    if (location.hash !== toHash(focus)) history.pushState(null, '', toHash(focus))
  },

  up() {
    const { focus, travel, panel, details } = get()
    if (panel) set({ panel: undefined })
    else if (details) set({ details: false })
    else travel(focus.bodyId ? { systemId: focus.systemId } : {})
  },

  step(by) {
    const { universe, focus, travel } = get()
    const systems = universe?.systems ?? []
    if (!systems.length) return
    const i = systems.findIndex((s) => s.id === focus.systemId)
    const neighbour = systems[(i + by + systems.length) % systems.length] ?? systems[0]
    if (!focus.bodyId) return travel({ systemId: i < 0 ? systems[0].id : neighbour.id })
    const tour = tourOrder(systems[i])
    const next = tour[tour.findIndex((b) => b.id === focus.bodyId) + by]
    travel(next ? { systemId: systems[i].id, bodyId: next.id } : { systemId: neighbour.id })
  },

  set(partial) {
    if (partial.themeId) localStorage.setItem('theme', partial.themeId)
    if (partial.phase === 'explore') sessionStorage.setItem('introSeen', '1')
    set(partial)
  },
  dismiss: (id) => set({ notices: get().notices.filter((n) => n.id !== id) }),
}))

window.addEventListener('popstate', () => useStore.setState({ focus: valid(parseHash(), useStore.getState().universe), panel: undefined }))

export function connect(): () => void {
  const events = new EventSource('/api/events')
  events.addEventListener('universe', (e) => useStore.getState().receive(JSON.parse((e as MessageEvent<string>).data)))
  events.onerror = () => useStore.getState().set({ connection: 'lost' })
  events.onopen = () => useStore.getState().set({ connection: useStore.getState().universe ? 'open' : 'connecting' })
  return () => events.close()
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
