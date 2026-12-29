import { repeats, startsAtDesk } from '../../shared/rules/opening.ts'
import { create } from 'zustand'
import type { Body, Status, Universe } from '../../shared/universe.ts'
import type { AccessState } from '../../shared/access.ts'
import type { Mark } from '../../shared/changes.ts'
import { clock } from '../../shared/rules/clock.ts'
import { arrange, type Arrangement, type Board } from '../../shared/rules/arrange.ts'
import { restartedToday, statusLabel } from '../../shared/rules/format.ts'
import { detail } from './detail.ts'
import { firstChoice, firstUpscale, wantsLight, type Quality, type Upscale } from './quality.ts'
import { mend } from '../../shared/rules/mend.ts'
import { beats, note } from '../../shared/rules/pulse.ts'
import { storyOf, type Moment } from '../../shared/rules/story.ts'
import { allViews } from './views.ts'
import { paceOf, sameStop, stopsOf, type Pace, type Stop, type TourMode } from '../../shared/rules/tour.ts'
import { themeById, themes } from '../themes/index.ts'
import { news, useSky } from './sky.ts'
import { impactOf, type Impact } from '../../shared/rules/impact.ts'
import { lenses, type LensId } from '../../shared/rules/lens.ts'
import type { View } from '../../shared/views.ts'
import { groundAspect, layoutBoards, Settled, type Layout } from './layout.ts'

export interface Focus { boardId?: string; bodyId?: string }
export interface Notice { id: number; bodyId: string; status: Status; text: string }
/** A tour under way. `turn` counts its steps. */
export interface Tour { /** Rounds done, for the tour through all themes. */ lap?: number; mode: TourMode; at: number; count: number; turn: number; paused: boolean; /** Why it is here. */ note?: string; /** Of a saved view. */ title?: string; /** The scenes of the story, which go through the past. */ story?: Moment[] }
/** Looking back. `index` is the reading asked for; `busy` until it is on screen. */
export interface Past { marks: Mark[]; index: number; busy: boolean; failed: boolean }
/** A group of the chosen lens, or one of the fixed questions. */
export type Filter = { group: string } | { ids: string[] } | 'restarted' | 'updates'

interface State {
  universe?: Universe
  /** Bodies and boards as shown, simulation included. */
  bodies: Map<string, Body>
  view: Arrangement
  layout?: Layout
  impact?: Impact
  lens: LensId
  connection: 'connecting' | 'open' | 'lost'
  phase: 'intro' | 'explore'
  /** The fall through the old computer's screen has begun: from here on, everything is seen on that screen. */
  through: boolean
  focus: Focus
  hovered?: string
  filter?: Filter
  panel?: 'search' | 'legend' | 'tour' | 'settings'
  tour?: Tour
  past?: Past
  notices: Notice[]
  themeId: string
  crt: boolean
  /** In a theme that has one: the eye goes round by itself while nobody touches anything. */
  cruise: boolean
  /** The light follows the hour. */
  daylight: boolean
  /** In a headset one is at the place of the theme, such as a control room, and not in the middle of the map. */
  placed: boolean
  quality: Quality
  /** Shadows, reflections and the glow of what shines by rays. */
  rays: boolean
  /** The rays were turned off because this device could not keep up. */
  raysGaveUp: boolean
  /** What was given up to keep the rays smooth: 1, some of them; 2 and 3, also sharpness of the picture. */
  spared: number
  /** Draw a smaller picture and scale it up. */
  upscale: Upscale
  /** Show how many pictures a second are drawn. */
  fps: boolean
  /** A photo is being taken; the number says how far it has come. */
  photo?: number
  /** During a tour, show the scene and nothing else. */
  clean: boolean
  /** The screen of the device stays on outside of a tour too. During one it always does. */
  awake: boolean
  /** The panel of a phone is down. */
  folded: boolean
  /** Nobody has touched anything for some seconds. */
  idle: boolean
  /** What `quality` comes to on this device. */
  light: boolean
  music: boolean
  /** Music is on, but the browser lets nothing sound until somebody touches the page. */
  hushed: boolean
  /** The picture is dark while a tour goes from one theme to the next. */
  veiled: boolean
  /** A tour begins again at its end. */
  repeat: boolean
  pace: Pace
  /** The piece that plays. */
  track: string
  /** Where the music comes from: `app`, `theme`, `station:…` or `playlist:…`. */
  source: string
  /** 0 to 1. */
  volume: number
  /** Counts requests to go somewhere: asking for the current place again brings the view back to it. */
  recentre: number
  /** On the way to another place. The camera says when it is there. */
  moving: boolean
  receive(u: Universe): void
  /** Ends a tour, unless the tour itself asks. */
  travel(focus: Focus, byTour?: boolean): void
  /** Go to a body wherever it is. */
  visit(bodyId: string): void
  /** Pretend that a body stops; no argument ends it. */
  simulate(bodyId?: string): void
  up(): void
  /** This device cannot keep up: draw less, unless told not to. */
  tooMuch(): void
  startTour(mode: TourMode): void
  endTour(): void
  pauseTour(paused: boolean): void
  /** To the next or previous stop. */
  tourStep(by: 1 | -1): void
  step(by: 1 | -1): void
  colourBy(lens: LensId): void
  /** Opens the past, at its end or at a moment. False when nothing was kept yet. */
  lookBack(from?: number): Promise<boolean>
  lookAt(index: number): void
  toPresent(): void
  set(partial: Partial<Pick<State, 'hovered' | 'panel' | 'phase' | 'through' | 'connection' | 'themeId' | 'crt' | 'cruise' | 'daylight' | 'placed' | 'quality' | 'rays' | 'upscale' | 'fps' | 'photo' | 'clean' | 'awake' | 'repeat' | 'pace' | 'source' | 'folded' | 'idle' | 'music' | 'track' | 'volume' | 'filter'>>): void
  dismiss(id: number): void
}

export { restartedToday }

export const matches = (b: Body, f: Filter) =>
  f === 'restarted' ? restartedToday(b) : f === 'updates' ? !!b.update : 'ids' in f ? f.ids.includes(b.id) : useStore.getState().view.groupOf.get(b.id) === f.group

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

export const bySize = (b: Board) => [...b.tiles].sort((x, y) => y.bytes - x.bytes || (y.weight ?? 0) - (x.weight ?? 0) || x.body.name.localeCompare(y.body.name))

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
function derive(latest: Universe, simulated: string | undefined, lens: LensId) {
  frozen = simulated ? frozen ?? latest : undefined
  const universe = frozen ?? latest
  const impact = simulated ? impactOf(universe, simulated) : undefined
  const shown = impact
    ? { ...universe, systems: universe.systems.map((s) => ({ ...s, bodies: s.bodies.map((b) => { const h = impact.hits.get(b.id); return h ? { ...b, status: h.status, statusReason: h.reason } : b }) })) }
    : universe
  const view = arrange(shown, impact, lens)
  return {
    impact, view,
    bodies: new Map(shown.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const))),
    layout: layoutBoards(view, settled, shape),
  }
}

/** What the arrows lead to: the next app here, or the next machine. */
export function beside({ view: { boards }, focus }: { view: Arrangement; focus: Focus }, by: 1 | -1): { name: string; focus: Focus } | undefined {
  if (!boards.length) return
  const i = boards.findIndex((b) => b.id === focus.boardId)
  if (!focus.bodyId || i < 0) {
    const b = boards[i < 0 ? (by > 0 ? 0 : boards.length - 1) : (i + by + boards.length) % boards.length]
    return { name: b.name, focus: { boardId: b.id } }
  }
  const list = bySize(boards[i]), t = list[(list.findIndex((t) => t.body.id === focus.bodyId) + by + list.length) % list.length]
  return t && { name: t.body.name, focus: { boardId: boards[i].id, bodyId: t.body.id } }
}

/** The theme of a part: the chosen one first, then the others in turn. */
const lookOf = (n: number) => { const first = themes.findIndex((t) => t.id === own), k = themes.length; return themes[(((first + n) % k) + k) % k] }
/** The colours before a tour of saved views, and those of one of them. */
let ownLens: LensId = 'purpose'
const dress = ({ lens = 'purpose' }: { lens?: string }) => { const s = useStore.getState(), to = lenses.find((l) => l.id === lens)?.id ?? 'purpose'; if (s.lens !== to) s.colourBy(to) }
/** Opens a saved view, and stays there. */
export function openView({ theme, lens, boardId, bodyId }: View) {
  const s = useStore.getState()
  s.toPresent(); if (s.tour) s.endTour(); if (s.impact) s.simulate()
  if (theme && themes.some((t) => t.id === theme) && !worn()) s.set({ themeId: theme })
  dress({ lens })
  useStore.getState().travel({ boardId, bodyId })
}
const worn = () => document.documentElement.hasAttribute('data-headset')
/** Saved views as a tour: each in its own theme and colours. */
const viewStops = (): Stop[] => allViews().filter((v) => !v.apart).map(({ name, note, theme, lens, boardId, bodyId }) => ({ title: name, note, theme, lens, boardId, bodyId }))
const stopsNow = ({ view, universe, bodies }: State, mode: TourMode) =>
  mode === 'mine' ? viewStops() :
  universe ? stopsOf(mode, view, universe, (id) => { const b = bodies.get(id); return !!b && restartedToday(b) }) : []

/** The latest reading, while the past is on screen. */
let present: Universe | undefined
const readings = new Map<number, Universe>()
let loading = false
async function readingOf(at: number): Promise<Universe | undefined> {
  const u = readings.get(at) ?? await fetch(`/api/history/${at}`).then((r) => (r.ok ? r.json() as Promise<Universe> : undefined), () => undefined)
  if (u) { readings.set(at, u); if (readings.size > 60) readings.delete(readings.keys().next().value!) }
  return u
}
function showReading(u: Universe, at: number) {
  clock.past = at
  const { lens, focus } = useStore.getState()
  frozen = undefined
  const next = derive(u, undefined, lens)
  useStore.setState({ universe: u, ...next, focus: valid(focus, next.view) })
}
const marksKept = () => fetch('/api/history', { cache: 'no-store' }).then((r) => (r.ok ? r.json() as Promise<Mark[]> : []), () => [])
/** What the story would tell, from what was kept. Nothing on the screen of a wall, which has no past. */
export const storyKept = async () => { const marks = await marksKept(); return { marks, story: storyOf(marks.filter((m) => m.at > (marks.at(-1)?.at ?? 0) - 30 * 864e5)) } }
/** Goes to the scene that the story has come to: the map as it was, then whoever it is about. */
async function tell() {
  const { tour } = useStore.getState(), moment = tour?.story?.[tour.at]
  if (!moment) return
  const u = await readingOf(moment.at), now = useStore.getState()
  if (now.tour?.turn !== tour.turn || !now.tour.story || !now.past) return
  if (u) showReading(u, moment.at)
  const { view, bodies, past, travel, themeId } = useStore.getState(), same = moment.name ? [...bodies.values()].filter((b) => b.name === moment.name) : [], body = same.find((b) => b.kind === 'app') ?? same[0]
  useStore.setState({ past: { ...past!, index: past!.marks.findIndex((m) => m.at === moment.at), busy: false, failed: !u } })
  travel(body ? { boardId: view.homes.get(body.id)?.[0], bodyId: body.id } : {}, true)
  const next = tour.story![tour.at + 1]
  if (next) void readingOf(next.at)
  // What it meant then is seen again in the sky.
  if (body && themeById(themeId).sky && (moment.kind === 'new' || moment.kind === 'back' || moment.kind === 'version')) {
    useSky.setState({ event: undefined, queue: [] })
    useSky.getState().add({ kind: moment.kind === 'version' ? 'cargo' : 'nova', color: moment.kind === 'new' ? '#9fd0ff' : '#ffd9a0', bodyId: body.id, text: `${body.name}: ${moment.text}` })
  }
}

/** Loads one reading at a time; when it arrives, goes on with the one asked for last. */
async function showPast() {
  if (loading) return
  loading = true
  try {
    for (;;) {
      const past = useStore.getState().past
      if (!past) return
      const { at } = past.marks[past.index]
      const u = await readingOf(at), now = useStore.getState().past
      if (!now) return
      if (u) showReading(u, at)
      if (now.marks[now.index].at === at) return useStore.setState({ past: { ...now, busy: false, failed: !u } })
    }
  } finally { loading = false }
}

let noticeId = 0
const query = new URLSearchParams(location.search)
/** The theme that was chosen. A tour may show others for a while. */
let own = themeById(query.get('theme') ?? localStorage.getItem('look') ?? '').id
/** How long the picture takes to go dark, as `.veiled` in ui.css. */
const DARK = 700
/** Every visit begins at the desk, also after a reload; but not when the page has reloaded itself. */
function begunBefore() {
  const own = sessionStorage.getItem('own-reload')
  sessionStorage.removeItem('own-reload')
  return !!own
}
export function reloadMyself() {
  sessionStorage.setItem('own-reload', '1')
  location.reload()
}

export const useStore = create<State>((set, get) => ({
  bodies: new Map(),
  view: { boards: [], purposes: [], groups: [], groupOf: new Map(), homes: new Map() },
  lens: 'purpose',
  connection: 'connecting',
  phase: begunBefore() || !startsAtDesk(query) ? 'explore' : 'intro',
  through: false,
  focus: {},
  notices: [],
  themeId: own,
  recentre: 0,
  moving: false,
  music: localStorage.getItem('music') !== 'off',
  hushed: false,
  veiled: false,
  pace: paceOf(query.get('pace') ?? localStorage.getItem('pace')),
  repeat: repeats(query, localStorage.getItem('repeat')),
  track: localStorage.getItem('track') ?? 'drift',
  source: query.get('music') ?? localStorage.getItem('source') ?? 'app',
  volume: Number(localStorage.getItem('volume') ?? 0.5),
  crt: localStorage.getItem('crt') !== 'off',
  cruise: localStorage.getItem('cruise') !== 'off',
  daylight: localStorage.getItem('daylight') !== 'off',
  placed: localStorage.getItem('placed') === 'on',
  clean: new URLSearchParams(location.search).has('clean') || localStorage.getItem('clean') === 'on',
  awake: query.has('awake') || localStorage.getItem('awake') === 'on',
  folded: false,
  idle: false,
  quality: firstChoice(),
  rays: localStorage.getItem('rays') === 'on',
  raysGaveUp: false,
  spared: 0,
  upscale: firstUpscale(),
  fps: localStorage.getItem('fps') === 'on',
  light: (detail.light = wantsLight(firstChoice())),

  receive(universe) {
    // The present waits while somebody looks back.
    if (get().past) return void (present = universe)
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
    const mended = previous ? mend(previous, universe) : [], sky = previous && !impact && themeById(get().themeId).sky
    if (sky) for (const e of news(previous, universe, themeById(get().themeId).words)) useSky.getState().add(e)
    // One scan may close many at once: one line tells them all.
    if (sky && mended.length) useSky.getState().add({ kind: 'note', bodyId: mended.length === 1 ? mended[0].id : undefined, text: `${mended.length === 1 ? mended[0].name : `${mended.length} apps`}: security holes closed` })
    const next = derive(universe, impact?.source.id, get().lens)
    set({ universe, ...next, connection: 'open', focus: valid(focus, next.view), notices: [...notices, ...changes].slice(-4) })
  },

  travel(next, byTour) {
    const focus = valid(next, get().view)
    set({ focus, moving: get().moving || (focus.boardId !== get().focus.boardId && !reducedMotion()), ...(byTour ? {} : { tour: undefined }), panel: undefined, hovered: undefined, filter: undefined, recentre: get().recentre + 1 })
    // A tour is one entry in the history, however long it lasts.
    if (location.hash !== toHash(focus)) history[byTour ? 'replaceState' : 'pushState'](null, '', toHash(focus))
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
    set({ ...derive(universe, bodyId, get().lens), panel: undefined, filter: undefined })
    // The answer is spread over the whole table: step back to see it.
    travel(bodyId ? {} : focus)
  },
  colourBy(lens) {
    const { universe, impact } = get()
    set({ lens, filter: undefined, ...(universe && derive(universe, impact?.source.id, lens)) })
  },
  async lookBack(from) {
    const marks = await marksKept()
    const { universe, impact, simulate, past } = get()
    if (past || !universe || marks.length < 2) return !!past
    if (impact) simulate()
    present = universe
    set({ past: { marks, index: marks.length - 1, busy: false, failed: false }, tour: undefined, panel: undefined, notices: [] })
    const index = from === undefined ? -1 : marks.findIndex((m) => m.at >= from)
    if (index >= 0) get().lookAt(index)
    return true
  },
  lookAt(index) {
    const { past } = get()
    if (!past || index === past.index) return
    set({ past: { ...past, index, failed: false, busy: true } })
    void showPast()
  },
  toPresent() {
    if (!get().past) return
    clock.past = 0
    readings.clear()
    set({ past: undefined })
    const { impact, lens, focus } = get()
    if (!present) return
    // Without news: what happened meanwhile was not seen to happen.
    if (impact) frozen = undefined
    const next = derive(present, undefined, lens)
    set({ universe: present, ...next, focus: valid(focus, next.view) })
    present = undefined
  },
  up() {
    const { focus, travel, panel, impact, simulate, filter, tour, past, toPresent } = get()
    if (tour && !panel) get().endTour()
    else if (panel) set({ panel: undefined })
    else if (filter) set({ filter: undefined })
    else if (!focus.boardId && impact) simulate()
    else if (!focus.boardId && past) toPresent()
    else travel(focus.bodyId ? { boardId: focus.boardId } : {})
  },
  tooMuch() {
    if (get().quality !== 'auto' || get().light) return
    // The rays cost most, so they go first: fewer of them, then a less sharp picture, and then none.
    if (castsRays(get())) {
      const { spared } = get()
      if (spared < (devicePixelRatio > 1 ? 3 : 1)) return set({ spared: spared + 1 })
      get().set({ rays: false }); return set({ raysGaveUp: true }) }
    localStorage.setItem('slow', '1')
    detail.light = true
    set({ light: true })
  },
  step(by) {
    const next = beside(get(), by)
    if (next) get().travel(next.focus)
  },
  startTour(mode) {
    get().toPresent()
    if (mode === 'story') return void storyKept().then(({ marks, story }) => {
      const { universe, impact, simulate, focus, past } = get()
      if (!story.length || !universe || past) return
      if (impact) simulate()
      if (location.hash !== toHash(focus)) history.replaceState(null, '', toHash(focus))
      history.pushState(null, '', toHash({}))
      present = get().universe
      set({ past: { marks, index: 0, busy: true, failed: false }, tour: { mode, story, at: 0, count: story.length, turn: 0, paused: false, note: story[0].text }, panel: undefined, notices: [] })
      void tell()
    })
    const { impact, simulate, travel, focus } = get()
    if (impact) simulate()
    // The place it left from stays in the history.
    if (location.hash !== toHash(focus)) history.replaceState(null, '', toHash(focus))
    history.pushState(null, '', toHash({}))
    const stops = stopsNow(get(), mode)
    if (!stops.length) return
    if (mode === 'themes' && !worn()) set({ themeId: own })
    if (mode === 'mine') { ownLens = get().lens; if (!worn()) set({ themeId: themeById(stops[0].theme ?? own).id }); dress(stops[0]) }
    set({ tour: { mode, at: 0, count: stops.length, turn: 0, paused: false, note: stops[0].note, title: stops[0].title } })
    travel(stops[0], true)
  },
  endTour: () => { const { tour, toPresent } = get(); set({ tour: undefined, ...((tour?.mode === 'themes' || tour?.mode === 'mine') && !worn() && { themeId: own }) }); if (tour?.mode === 'mine') dress({ lens: ownLens }); if (tour?.story) toPresent() },
  pauseTour: (paused) => { const { tour } = get(); if (tour && tour.paused !== paused) set({ tour: { ...tour, paused } }) },
  tourStep(by) {
    const { tour, focus, travel } = get()
    if (!tour) return
    if (tour.story) {
      const { story } = tour, to = tour.at + by
      if (!get().repeat && to >= story.length) { get().endTour(); return travel({}, true) }
      const at = get().repeat ? (to + story.length) % story.length : Math.max(0, to)
      set({ tour: { ...tour, at, turn: tour.turn + 1, note: story[at].text } })
      return void tell()
    }
    const stops = stopsNow(get(), tour.mode), loop = get().repeat
    // The homelab may have changed since the last stop.
    // Some stops come more than once: take the nearest.
    const here = stops.reduce((best, s, i) => (sameStop(s, focus) && (best < 0 || Math.abs(i - tour.at) < Math.abs(best - tour.at)) ? i : best), -1)
    const to = tour.mode === 'mine' ? tour.at + by : here < 0 ? Math.min(tour.at, stops.length - 1) : here + by
    if (!stops.length || (!loop && to >= stops.length)) { get().endTour(); return travel({}, true) }
    const at = loop ? (to + stops.length) % stops.length : Math.max(0, to)
    const lap = (tour.lap ?? 0) + (loop && to >= stops.length ? 1 : loop && to < 0 ? -1 : 0), step = { ...tour, at, lap, count: stops.length, turn: tour.turn + 1, note: stops[at].note, title: stops[at].title }
    const { part } = stops[at], look = tour.mode === 'mine' ? themeById(stops[at].theme ?? own) : part === undefined ? undefined : lookOf(part + lap), after = stops[(at + 1) % stops.length], next = after.part
    if (tour.mode === 'mine' && after.theme) void themeById(after.theme).scene().catch(() => {})
    set({ tour: step })
    // Fetched one stop before it is needed.
    if (next !== undefined && next !== part) void lookOf(next + lap + (at + 1 === stops.length ? 1 : 0)).scene().catch(() => {})
    // Another theme takes one out of the headset.
    if (!look || look.id === get().themeId || worn()) { dress(stops[at]); return travel(stops[at], true) }
    set({ veiled: true })
    setTimeout(() => {
      // Whoever ended it or went on in the meantime stays where they are.
      if (get().tour?.turn !== step.turn) return
      dress(stops[at])
      travel(stops[at], true)
      set({ themeId: look.id, moving: false })
    }, DARK)
  },
  set(partial) {
    if (partial.cruise !== undefined) localStorage.setItem('cruise', partial.cruise ? 'on' : 'off')
    if (partial.daylight !== undefined) localStorage.setItem('daylight', partial.daylight ? 'on' : 'off')
    if (partial.placed !== undefined) localStorage.setItem('placed', partial.placed ? 'on' : 'off')
    if (partial.crt !== undefined) localStorage.setItem('crt', partial.crt ? 'on' : 'off')
    if (partial.clean !== undefined) localStorage.setItem('clean', partial.clean ? 'on' : 'off')
    if (partial.awake !== undefined) localStorage.setItem('awake', partial.awake ? 'on' : 'off')
    if (partial.rays !== undefined) {
      localStorage.setItem('rays', partial.rays ? 'on' : 'off')
      set({ raysGaveUp: false, spared: 0 })
    }
    if (partial.pace) localStorage.setItem('pace', partial.pace)
    if (partial.repeat !== undefined) localStorage.setItem('repeat', partial.repeat ? 'on' : 'off')
    if (partial.upscale) localStorage.setItem('upscale', partial.upscale)
    if (partial.fps !== undefined) localStorage.setItem('fps', partial.fps ? 'on' : 'off')
    if (partial.quality) {
      localStorage.setItem('quality', partial.quality)
      // Asked again, it measures again.
      localStorage.removeItem('slow')
      detail.light = wantsLight(partial.quality)
      set({ light: detail.light })
    }
    if (partial.music !== undefined) localStorage.setItem('music', partial.music ? 'on' : 'off')
    if (partial.track) localStorage.setItem('track', partial.track)
    if (partial.source) localStorage.setItem('source', partial.source)
    if (partial.volume !== undefined) localStorage.setItem('volume', String(partial.volume))
    if (partial.themeId) { localStorage.setItem('look', partial.themeId); own = partial.themeId }
    set(partial)
  },
  dismiss: (id) => set({ notices: get().notices.filter((n) => n.id !== id) }),
}))

window.addEventListener('popstate', () => useStore.setState({ recentre: useStore.getState().recentre + 1, focus: valid(parseHash(), useStore.getState().view), tour: undefined, panel: undefined, filter: undefined }))
/** Rays need a city with light in it: not the ink of the blueprint, and not a world with shaders of its own. */
export const castsRays = (s: { rays: boolean; light: boolean }) => s.rays && !s.light
/** The interface is out of the way: a tour runs in clean view. */
export const isBare = (s: { clean: boolean; tour?: Tour }) => !!s.tour && (s.clean || !!s.tour.story)
/** Changes whenever the scene gets more or less of the window. */
export const roomLeft = (s: { clean: boolean; tour?: Tour; folded: boolean; past?: Past }) => (isBare(s) ? 'all' : s.past ? 'less' : s.folded ? 'most' : 'some')
// First of all subscribers, so that whatever is drawn next already has the new room.
useStore.subscribe((now) => { if (detail.bare !== isBare(now) || detail.folded !== now.folded || detail.past !== !!now.past) { detail.bare = isBare(now); detail.past = !!now.past; detail.folded = now.folded; reshape() } })
// A window of another shape gets the islands arranged for it.
addEventListener('resize', reshape)
function reshape() {
  const { universe, impact } = useStore.getState(), now = groundAspect(innerWidth, innerHeight)
  if (now === shape) return
  shape = now
  settled = new Settled()
  if (universe) useStore.setState(derive(universe, impact?.source.id, useStore.getState().lens))
}

/** After an update of the server, a page that nobody holds takes the new version. */
async function renew() {
  const mine = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.getAttribute('src')
  if (!mine?.startsWith('/assets/') || !useStore.getState().tour) return
  const page = await fetch('/', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''), () => '')
  if (page.includes('/assets/') && !page.includes(mine)) reloadMyself()
}

/** Opens this screen anew on what its owner has chosen, without the desk: nobody may be there to switch it on. */
function showView(view: string) {
  localStorage.setItem('shown', view)
  sessionStorage.setItem('own-reload', '1')
  if (location.search === `?${view}`) location.reload()
  else location.replace(`/?${view}`)
}
/** A screen that still shows what was chosen for it before goes on to what is chosen now. One that was opened on something of its own stays there. */
export function follows({ kiosk }: Pick<AccessState, 'kiosk'>) {
  const before = localStorage.getItem('shown')
  if (!kiosk || kiosk === before || !before || location.search !== `?${before}`) return false
  showView(kiosk)
  return true
}

/** Whether the server lets this page in, as far as it can be told. */
const asked = () => fetch('/api/access', { cache: 'no-store' }).then((r) => r.json() as Promise<AccessState>)
const comeIn = () => asked().then((a) => !a.needed || a.name !== undefined, () => true)

export function connect(): () => void {
  // It always opens on the whole, whatever the address says.
  if (parseHash().boardId) history.replaceState(null, '', location.pathname + location.search)
  let events: EventSource, again: ReturnType<typeof setTimeout> | undefined, lost = false
  // Taking in a reading costs a moment, which would be seen on the way from one place to another.
  let waiting: Universe | undefined, since = 0
  const take = () => { if (waiting && (!useStore.getState().moving || Date.now() - since > 6000)) { const u = waiting; waiting = undefined; useStore.getState().receive(u) } }
  const landed = useStore.subscribe((now, before) => { if (before.moving && !now.moving) setTimeout(take, 400) })
  const open = () => {
    events = new EventSource('/api/events')
    events.addEventListener('universe', (e) => { since = waiting ? since : Date.now(); waiting = JSON.parse((e as MessageEvent<string>).data); take() })
    // The owner has chosen something else for this screen.
    events.addEventListener('view', (e) => showView(JSON.parse((e as MessageEvent<string>).data) as string))
    events.onerror = () => {
      lost = true
      useStore.getState().set({ connection: 'lost' })
      // The browser tries again by itself, but not after an error page, such as a gateway shows while the server restarts.
      if (events.readyState === EventSource.CLOSED) again = setTimeout(() => void comeIn().then((may) => { if (may) open(); else location.reload() }), 5000)
    }
    events.onopen = () => {
      useStore.getState().set({ connection: useStore.getState().universe ? 'open' : 'connecting' })
      // The config may say something else for this screen since the server was away.
      if (lost) void asked().then((a) => { if (!follows(a)) void renew() }, () => renew())
      lost = false
    }
  }
  open()
  return () => { landed(); clearTimeout(again); events.close() }
}

const still = matchMedia('(prefers-reduced-motion: reduce)')
/** Asked thousands of times a second, and the browser is slow to answer. */
let calm = still.matches
still.addEventListener('change', () => { calm = still.matches })
export const reducedMotion = () => calm
