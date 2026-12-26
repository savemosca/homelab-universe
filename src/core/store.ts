import { create } from 'zustand'
import type { Body, Status, Universe } from '../../shared/universe.ts'
import { layoutKey, layoutUniverse, type Layout } from './layout.ts'
import { arrange, type Arrangement, type Group, type Lens } from './arrange.ts'
import { statusLabel } from './format.ts'
import { impactOf, type Impact } from './impact.ts'

export interface Focus { systemId?: string; bodyId?: string }
export interface Notice { id: number; bodyId: string; status: Status; text: string }

interface State {
  universe?: Universe
  /** The universe as the current lens and simulation show it. */
  view: Arrangement
  layout?: Layout
  lens: Lens
  impact?: Impact
  crt: boolean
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
  /** Go to a body wherever the current lens shows it. */
  visit(bodyId: string): void
  look(lens: Lens): void
  /** Pretend that a body stops; no argument ends it. */
  simulate(bodyId?: string): void
  up(): void
  step(by: 1 | -1): void
  set(partial: Partial<Pick<State, 'hovered' | 'panel' | 'details' | 'phase' | 'connection' | 'searchQuery' | 'themeId' | 'crt'>>): void
  dismiss(id: number): void
}

/** The tour visits the busiest planets first. */
export const tourOrder = (s: Group) =>
  [...s.bodies].sort((a, b) => (b.memoryBytes ?? 0) - (a.memoryBytes ?? 0) || a.name.localeCompare(b.name))

const parseHash = (): Focus & { lens: Lens } => {
  const [lens, systemId, bodyId] = location.hash.replace(/^#\/?/, '').split('/').map((p) => {
    try { return decodeURIComponent(p) } catch { return '' }
  })
  return { lens: lens === 'purpose' ? 'purpose' : 'where', systemId: systemId || undefined, bodyId: bodyId || undefined }
}
const toHash = (lens: Lens, f: Focus) => `#/${[lens, f.systemId, f.bodyId].filter(Boolean).map((p) => encodeURIComponent(p!)).join('/')}`

const valid = (f: Focus, view: Arrangement): Focus => {
  const group = view.groups.find((g) => g.id === f.systemId)
  if (!group) return {}
  return group.bodies.some((b) => b.id === f.bodyId) ? { systemId: group.id, bodyId: f.bodyId } : { systemId: group.id }
}

/** Everything that follows from the data, the lens and the simulation. */
function derive(universe: Universe, lens: Lens, simulated: string | undefined, layout: Layout | undefined) {
  const impact = simulated ? impactOf(universe, simulated) : undefined
  const shown = impact
    ? { ...universe, systems: universe.systems.map((s) => ({ ...s, bodies: s.bodies.map((b) => { const h = impact.hits.get(b.id); return h ? { ...b, status: h.status, statusReason: h.reason } : b }) })) }
    : universe
  const view = arrange(shown, lens)
  return {
    impact, view, lens,
    bodies: new Map(shown.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const))),
    layout: layout?.key === layoutKey(view.groups) ? layout : layoutUniverse(view.groups, innerWidth < 760),
  }
}

/** A pod may have moved to another node since: follow the app, not the place. */
const refocus = (f: Focus, view: Arrangement): Focus => {
  const next = valid(f, view)
  const home = f.bodyId && !next.bodyId ? view.homes.get(f.bodyId)?.[0] : undefined
  return home ? valid({ systemId: home, bodyId: f.bodyId }, view) : next
}

let noticeId = 0

export const useStore = create<State>((set, get) => ({
  bodies: new Map(),
  view: { groups: [], homes: new Map() },
  lens: parseHash().lens,
  crt: localStorage.getItem('crt') !== 'off',
  connection: 'connecting',
  phase: sessionStorage.getItem('introSeen') ? 'explore' : 'intro',
  focus: {},
  searchQuery: '',
  details: false,
  notices: [],
  themeId: localStorage.getItem('theme') ?? 'deep-space',

  receive(universe) {
    const { layout, focus, notices, universe: previous, lens, impact } = get()
    const before = new Map(previous?.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const)))
    const changes: Notice[] = []
    for (const b of universe.systems.flatMap((s) => s.bodies)) {
      const old = before.get(b.id)
      if (old && old.status !== b.status) {
        changes.push({ id: ++noticeId, bodyId: b.id, status: b.status, text: `${b.name}: ${statusLabel[b.status].toLowerCase()}` })
      }
    }
    const next = derive(universe, lens, impact?.source.id, layout)
    set({
      universe, ...next,
      connection: 'open',
      focus: refocus(previous ? focus : parseHash(), next.view),
      notices: [...notices, ...changes].slice(-4),
    })
  },

  travel(next) {
    const { view, lens, details } = get()
    const focus = valid(next, view)
    set({ focus, panel: undefined, hovered: undefined, details: focus.systemId ? details : false })
    if (location.hash !== toHash(lens, focus)) history.pushState(null, '', toHash(lens, focus))
  },

  visit(bodyId) {
    const { view, travel, look, lens, focus } = get()
    const homes = view.homes.get(bodyId)
    if (homes) return travel({ systemId: homes.includes(focus.systemId ?? '') ? focus.systemId : homes[0], bodyId })
    // Node agents have no planet in the "where" lens.
    if (lens === 'where') { look('purpose'); get().visit(bodyId) }
  },

  look(lens) {
    const { universe, impact, focus, layout, view } = get()
    if (!universe || lens === get().lens) return
    const subject = focus.bodyId ?? view.groups.find((g) => g.id === focus.systemId)?.star?.id
    set({ ...derive(universe, lens, impact?.source.id, layout), focus: {} })
    if (subject) get().visit(subject)
    else get().travel({})
  },

  simulate(bodyId) {
    const { universe, lens, layout } = get()
    if (universe) set({ ...derive(universe, lens, bodyId, layout), panel: undefined })
  },

  up() {
    const { focus, travel, panel, details, impact, simulate } = get()
    if (panel) set({ panel: undefined })
    else if (details) set({ details: false })
    else if (!focus.systemId && impact) simulate()
    else travel(focus.bodyId ? { systemId: focus.systemId } : {})
  },

  step(by) {
    const { view, focus, travel } = get()
    const systems = view.groups
    if (!systems.length) return
    const i = systems.findIndex((s) => s.id === focus.systemId)
    const neighbour = systems[(i + by + systems.length) % systems.length] ?? systems[0]
    if (!focus.bodyId) return travel({ systemId: i < 0 ? systems[0].id : neighbour.id })
    const tour = tourOrder(systems[i])
    const next = tour[tour.findIndex((b) => b.id === focus.bodyId) + by]
    travel(next ? { systemId: systems[i].id, bodyId: next.id } : { systemId: neighbour.id })
  },

  set(partial) {
    if (partial.crt !== undefined) localStorage.setItem('crt', partial.crt ? 'on' : 'off')
    if (partial.themeId) localStorage.setItem('theme', partial.themeId)
    if (partial.phase === 'explore') sessionStorage.setItem('introSeen', '1')
    set(partial)
  },
  dismiss: (id) => set({ notices: get().notices.filter((n) => n.id !== id) }),
}))

window.addEventListener('popstate', () => {
  const { universe, lens, impact, layout, view } = useStore.getState()
  const target = parseHash()
  const next = universe && target.lens !== lens ? derive(universe, target.lens, impact?.source.id, layout) : undefined
  useStore.setState({ ...next, focus: valid(target, next?.view ?? view), panel: undefined })
})

export function connect(): () => void {
  const events = new EventSource('/api/events')
  events.addEventListener('universe', (e) => useStore.getState().receive(JSON.parse((e as MessageEvent<string>).data)))
  events.onerror = () => useStore.getState().set({ connection: 'lost' })
  events.onopen = () => useStore.getState().set({ connection: useStore.getState().universe ? 'open' : 'connecting' })
  return () => events.close()
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
