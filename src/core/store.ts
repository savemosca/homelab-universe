import { create } from 'zustand'
import type { Body, Status, Universe } from '../../shared/universe.ts'
import { arrange, type Arrangement, type Board } from './arrange.ts'
import { needsAttention, statusLabel } from './format.ts'
import { beats, note } from './pulse.ts'
import { news, useSky } from './sky.ts'
import { impactOf, type Impact } from './impact.ts'
import { groundAspect, layoutBoards, Settled, type Layout } from './layout.ts'

export interface Focus { boardId?: string; bodyId?: string }
export interface Notice { id: number; bodyId: string; status: Status; text: string }
/** A purpose id, or one of the fixed questions. */
export type Filter = { purpose: string } | 'attention' | 'restarted'

interface State {
  universe?: Universe
  /** Bodies and boards as shown, simulation included. */
  bodies: Map<string, Body>
  view: Arrangement
  layout?: Layout
  impact?: Impact
  connection: 'connecting' | 'open' | 'lost'
  phase: 'intro' | 'explore'
  focus: Focus
  hovered?: string
  filter?: Filter
  panel?: 'search' | 'themes' | 'legend'
  notices: Notice[]
  themeId: string
  crt: boolean
  music: boolean
  /** The piece that plays. */
  track: string
  /** 0 to 1. */
  volume: number
  /** Counts requests to go somewhere: asking for the current place again brings the view back to it. */
  recentre: number
  receive(u: Universe): void
  travel(focus: Focus): void
  /** Go to a body wherever it is. */
  visit(bodyId: string): void
  /** Pretend that a body stops; no argument ends it. */
  simulate(bodyId?: string): void
  up(): void
  step(by: 1 | -1): void
  set(partial: Partial<Pick<State, 'hovered' | 'panel' | 'phase' | 'connection' | 'themeId' | 'crt' | 'music' | 'track' | 'volume' | 'filter'>>): void
  dismiss(id: number): void
}

export const restartedToday = (b: Body) => b.moons.some((m) => m.lastRestart && Date.now() - Date.parse(m.lastRestart) < 864e5)

export const matches = (b: Body, f: Filter) =>
  f === 'attention' ? needsAttention(b) : f === 'restarted' ? restartedToday(b) : b.systemId === f.purpose

let known: { universe?: Universe; id?: string; ids: Set<string> } = { ids: new Set() }
/** What a body needs and what needs it; machines it runs on are not included. */
export function relatedTo(universe: Universe | undefined, id: string | undefined): Set<string> {
  if (known.universe !== universe || known.id !== id) {
    const ids = new Set<string>()
    if (id) for (const l of universe?.links ?? []) if (l.kind !== 'runs-on') { if (l.from === id) ids.add(l.to); else if (l.to === id) ids.add(l.from) }
    known = { universe, id, ids }
  }
  return known.ids
}

export const bySize = (b: Board) => [...b.tiles].sort((x, y) => y.bytes - x.bytes || x.body.name.localeCompare(y.body.name))

const parseHash = (): Focus => {
  const [boardId, bodyId] = location.hash.replace(/^#\/?/, '').split('/').map((p) => {
    try { return decodeURIComponent(p) } catch { return '' }
  })
  return { boardId: boardId || undefined, bodyId: bodyId || undefined }
}
const toHash = (f: Focus) => `#/${[f.boardId, f.bodyId].filter(Boolean).map((p) => encodeURIComponent(p!)).join('/')}`

/** The board in focus. The host is not one: it holds the others. */
export const boardInFocus = (s: { focus: Focus; view: Arrangement }) => (s.focus.boardId === s.view.host?.id ? undefined : s.focus.boardId)

/** An app may have moved since: follow the app, not the place. */
const valid = (f: Focus, view: Arrangement): Focus => {
  const homes = f.bodyId ? view.homes.get(f.bodyId) : undefined
  const boardId = homes && !homes.includes(f.boardId ?? '') ? homes[0] : f.boardId
  if (view.host && boardId === view.host.id) return { boardId }
  const board = view.boards.find((b) => b.id === boardId)
  if (!board) return {}
  return homes && f.bodyId !== board.machine?.id ? { boardId: board.id, bodyId: f.bodyId } : { boardId: board.id }
}

let settled = new Settled()
let shape = groundAspect(innerWidth, innerHeight)
/** The homelab as it was when the simulation began: new readings must not reshuffle its answer. */
let frozen: Universe | undefined
function derive(latest: Universe, simulated: string | undefined) {
  frozen = simulated ? frozen ?? latest : undefined
  const universe = frozen ?? latest
  const impact = simulated ? impactOf(universe, simulated) : undefined
  const shown = impact
    ? { ...universe, systems: universe.systems.map((s) => ({ ...s, bodies: s.bodies.map((b) => { const h = impact.hits.get(b.id); return h ? { ...b, status: h.status, statusReason: h.reason } : b }) })) }
    : universe
  const view = arrange(shown, impact)
  return {
    impact, view,
    bodies: new Map(shown.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const))),
    layout: layoutBoards(view, settled, shape),
  }
}

let noticeId = 0

export const useStore = create<State>((set, get) => ({
  bodies: new Map(),
  view: { boards: [], purposes: [], homes: new Map() },
  connection: 'connecting',
  phase: sessionStorage.getItem('introSeen') ? 'explore' : 'intro',
  focus: {},
  notices: [],
  themeId: localStorage.getItem('look') ?? 'planets',
  recentre: 0,
  music: localStorage.getItem('music') !== 'off',
  track: localStorage.getItem('track') ?? 'drift',
  volume: Number(localStorage.getItem('volume') ?? 0.5),
  crt: localStorage.getItem('crt') !== 'off',

  receive(universe) {
    const { focus, notices, universe: previous, impact } = get()
    const before = new Map(previous?.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const)))
    const changes: Notice[] = []
    for (const b of universe.systems.flatMap((s) => s.bodies)) {
      const old = before.get(b.id)
      if (!old) continue
      const moved = old.moons.length === 1 && b.moons.length === 1 && b.moons[0].nodeId && old.moons[0].nodeId !== b.moons[0].nodeId
      const text = old.status !== b.status ? statusLabel[b.status].toLowerCase()
        : moved ? `moved to ${before.get(b.moons[0].nodeId!)?.name ?? 'another node'}` : undefined
      if (text) changes.push({ id: ++noticeId, bodyId: b.id, status: b.status, text: `${b.name}: ${text}` })
    }
    if (previous) note(beats(previous, universe))
    if (previous && !impact && get().themeId === 'planets') for (const e of news(previous, universe)) useSky.getState().add(e)
    const next = derive(universe, impact?.source.id)
    set({ universe, ...next, connection: 'open', focus: valid(previous ? focus : parseHash(), next.view), notices: [...notices, ...changes].slice(-4) })
  },

  travel(next) {
    const focus = valid(next, get().view)
    set({ focus, panel: undefined, hovered: undefined, filter: undefined, recentre: get().recentre + 1 })
    if (location.hash !== toHash(focus)) history.pushState(null, '', toHash(focus))
  },
  visit(bodyId) {
    const { view, travel, focus } = get()
    const homes = view.homes.get(bodyId)
    if (homes) travel({ boardId: homes.includes(focus.boardId ?? '') ? focus.boardId : homes[0], bodyId })
  },
  simulate(bodyId) {
    const { universe, travel, focus } = get()
    if (!universe) return
    frozen = undefined
    set({ ...derive(universe, bodyId), panel: undefined, filter: undefined })
    // The answer is spread over the whole table: step back to see it.
    travel(bodyId ? {} : focus)
  },
  up() {
    const { focus, travel, panel, impact, simulate, filter } = get()
    if (panel) set({ panel: undefined })
    else if (filter) set({ filter: undefined })
    else if (!focus.boardId && impact) simulate()
    else travel(focus.bodyId ? { boardId: focus.boardId } : {})
  },
  step(by) {
    const { view: { boards }, focus, travel } = get()
    if (!boards.length) return
    const i = boards.findIndex((b) => b.id === focus.boardId)
    if (!focus.bodyId) return travel({ boardId: boards[i < 0 ? (by > 0 ? 0 : boards.length - 1) : (i + by + boards.length) % boards.length].id })
    const list = bySize(boards[i])
    const next = list[(list.findIndex((t) => t.body.id === focus.bodyId) + by + list.length) % list.length]
    if (next) travel({ boardId: boards[i].id, bodyId: next.body.id })
  },
  set(partial) {
    if (partial.crt !== undefined) localStorage.setItem('crt', partial.crt ? 'on' : 'off')
    if (partial.music !== undefined) localStorage.setItem('music', partial.music ? 'on' : 'off')
    if (partial.track) localStorage.setItem('track', partial.track)
    if (partial.volume !== undefined) localStorage.setItem('volume', String(partial.volume))
    if (partial.themeId) localStorage.setItem('look', partial.themeId)
    if (partial.phase === 'explore') sessionStorage.setItem('introSeen', '1')
    set(partial)
  },
  dismiss: (id) => set({ notices: get().notices.filter((n) => n.id !== id) }),
}))

window.addEventListener('popstate', () => useStore.setState({ focus: valid(parseHash(), useStore.getState().view), panel: undefined, filter: undefined }))
// A window of another shape gets the islands arranged for it.
addEventListener('resize', () => {
  const { universe, impact } = useStore.getState(), now = groundAspect(innerWidth, innerHeight)
  if (now === shape) return
  shape = now
  settled = new Settled()
  if (universe) useStore.setState(derive(universe, impact?.source.id))
})

export function connect(): () => void {
  const events = new EventSource('/api/events')
  events.addEventListener('universe', (e) => useStore.getState().receive(JSON.parse((e as MessageEvent<string>).data)))
  events.onerror = () => useStore.getState().set({ connection: 'lost' })
  events.onopen = () => useStore.getState().set({ connection: useStore.getState().universe ? 'open' : 'connecting' })
  return () => events.close()
}

const still = matchMedia('(prefers-reduced-motion: reduce)')
export const reducedMotion = () => still.matches
