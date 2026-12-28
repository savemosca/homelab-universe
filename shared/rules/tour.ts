import type { Universe } from '../universe.ts'
import type { Body } from '../universe.ts'
import type { Arrangement, Board, Purpose } from './arrange.ts'
import { ago, bytes, cores, needsAttention, plural } from './format.ts'
import { isControlPlane } from './impact.ts'

/** The same shape as Focus in store.ts, which imports this file. */
export interface Stop { boardId?: string; bodyId?: string; /** Why the tour stops here. */ note?: string; /** What it is called, in a tour that somebody made. */ title?: string; theme?: string; lens?: string; /** Which part of the tour through all themes this belongs to. Each part has another theme. */ part?: number }
export type TourMode = 'grand' | 'worlds' | 'apps' | 'links' | 'watch' | 'wall' | 'themes' | 'story' | 'mine' | 'nodes' | 'doors' | 'data' | 'jobs' | 'busy' | 'new' | `purpose:${string}`
export interface TourKind { id: TourMode; name: string; text: string; group: 'all' | 'cluster' | 'purpose'; color?: string }

const general: Omit<TourKind, 'group'>[] = [
  { id: 'story', name: 'The story so far', text: 'The best moments of the last month, each seen as it was: who came, who moved, who got back up.' },
  { id: 'mine', name: 'Your tour', text: 'The views that you saved, in your order.' },
  { id: 'grand', name: 'Grand tour', text: 'Every machine and its largest app, then back to the start.' },
  { id: 'worlds', name: 'Machines', text: 'From one machine or group to the next.' },
  { id: 'apps', name: 'Largest apps', text: 'The three largest apps of every machine.' },
  { id: 'links', name: 'Follow the cables', text: 'From an app to one that it needs, or that needs it.' },
  { id: 'watch', name: 'On watch', text: 'What needs attention or restarted today. If nothing did, the fullest machines.' },
  { id: 'wall', name: 'Always on', text: 'Everything, machine by machine and app by app. For a screen on the wall: full screen, awake, and only the controls hide.' },
  { id: 'themes', name: 'All themes', text: 'A few machines in one theme, the next ones in another.' },
]
const cluster: Omit<TourKind, 'group'>[] = [
  { id: 'nodes', name: 'Nodes', text: 'The control plane, then the workers, the fullest first.' },
  { id: 'doors', name: 'Front doors', text: 'Every app with an address to open.' },
  { id: 'data', name: 'Where the data is', text: 'The apps with the largest volumes.' },
  { id: 'jobs', name: 'Clockwork', text: 'Scheduled jobs, the one that ran last first.' },
  { id: 'busy', name: 'Hard at work', text: 'The apps that use the most CPU now.' },
  { id: 'new', name: 'New arrivals', text: 'The youngest apps.' },
]

/** Every tour there is; those by purpose come from the configuration. */
export const toursOf = (purposes: Purpose[]): TourKind[] => [
  ...general.map((t) => ({ ...t, group: 'all' as const })),
  ...cluster.map((t) => ({ ...t, group: 'cluster' as const })),
  ...purposes.filter((p) => p.count > 0).map((p) => ({ id: `purpose:${p.id}` as const, name: p.name, text: '', group: 'purpose' as const, color: p.color })),
]

/** There are four themes. With each round the first one moves on, so that a machine is not always seen in the same. */
export const PARTS = 4
/** Tours for a screen that nobody touches. */
export const forWalls = (mode?: TourMode) => mode === 'wall' || mode === 'themes'

/** Seconds at a stop: longer where there is more to see. */
export const stay = (s: Stop, pace: Pace = 'normal', mode?: TourMode) => (mode === 'story' ? 6 : s.bodyId ? 10 : 14) * PACES[pace]
const PACES = { slow: 2, normal: 1, fast: 0.6 }
export type Pace = keyof typeof PACES
export const paceOf = (text?: string | null): Pace => (text === 'slow' || text === 'fast' ? text : 'normal')
export const sameStop = (a: Stop | undefined, b: Stop | undefined) => !!a && !!b && a.boardId === b.boardId && a.bodyId === b.bodyId

const largest = (b: Board, n: number): Stop[] => [...b.tiles].sort((x, y) => y.bytes - x.bytes || (y.weight ?? 0) - (x.weight ?? 0) || x.body.name.localeCompare(y.body.name)).slice(0, n).map((t) => ({ boardId: b.id, bodyId: t.body.id }))

/** Where a tour goes, from the latest reading. */
export function stopsOf(mode: TourMode, { boards, host, homes }: Arrangement, universe: Universe, restarted: (id: string) => boolean): Stop[] {
  const all: Stop = {}, worlds: Stop[] = [...(host ? [{ boardId: host.id }] : []), ...boards.map((b) => ({ boardId: b.id }))]
  const home = (id: string): Stop => ({ boardId: homes.get(id)![0], bodyId: id })
  const every = () => [...new Map(boards.flatMap((b) => b.tiles.map((t) => [t.body.id, t.body] as const))).values()]
  /** The first `n` apps by a number, largest first, each with the reason. */
  const top = (n: number, by: (b: Body) => number | undefined, note: (b: Body) => string): Stop[] => every().flatMap((b) => { const v = by(b); return v ? [{ b, v }] : [] })
    .sort((x, y) => y.v - x.v || x.b.name.localeCompare(y.b.name)).slice(0, n).map(({ b }) => ({ ...home(b.id), note: note(b) }))
  const room = (b: Body) => b.volumes.reduce((n, v) => n + (v.capacityBytes ?? 0), 0)
  const ran = (b: Body) => Math.max(0, ...b.schedules.map((s) => Date.parse(s.lastSuccess ?? '') || 0))
  if (mode.startsWith('purpose:')) return boards.flatMap((b) => b.tiles.filter((t) => t.body.systemId === mode.slice(8)).sort((x, y) => y.bytes - x.bytes).map((t) => ({ boardId: b.id, bodyId: t.body.id })))
  if (mode === 'nodes') {
    const full = (b: Board) => (b.used ?? 0) / (b.capacity || 1), role = (b: Board) => !!b.machine && isControlPlane(b.machine)
    return boards.filter((b) => b.kind === 'node').sort((a, b) => Number(role(b)) - Number(role(a)) || full(b) - full(a))
      .map((b) => ({ boardId: b.id, note: `${role(b) ? 'Control plane' : 'Worker'}, ${Math.round(full(b) * 100)}% full` }))
  }
  if (mode === 'doors') return every().filter((b) => b.url && b.kind === 'app').sort((a, b) => a.name.localeCompare(b.name)).map((b) => ({ ...home(b.id), note: new URL(b.url!).host }))
  if (mode === 'data') return top(15, room, (b) => `${bytes(room(b))} in ${plural(b.volumes.length, 'volume')}`)
  if (mode === 'jobs') return top(Infinity, (b) => b.schedules.length && ran(b) + 1, (b) => (ran(b) ? `Ran ${ago(new Date(ran(b)).toISOString())}` : 'Has not run yet'))
  if (mode === 'busy') return top(12, (b) => b.cpuCores, (b) => cores(b.cpuCores!))
  if (mode === 'new') return top(12, (b) => (b.kind === 'app' && b.createdAt ? Date.parse(b.createdAt) : undefined), (b) => `Arrived ${ago(b.createdAt)}`)
  if (mode === 'grand') return [all, ...(host ? [{ boardId: host.id }] : []), ...boards.flatMap((b) => [{ boardId: b.id }, ...largest(b, 1)]), all]
  if (mode === 'wall') {
    // Between machines the whole, and first whatever needs attention.
    const sick = [...new Set(boards.flatMap((b) => b.tiles.map((t) => t.body)).filter(needsAttention).map((b) => b.id))].map(home)
    return [all, ...(host ? [{ boardId: host.id }] : []), ...boards.flatMap((b, i) => [...(i ? [...sick, all] : []), { boardId: b.id }, ...largest(b, Infinity)])]
  }
  if (mode === 'themes') {
    // Every theme has as many turns as the others, and each shows something else.
    const each = Math.min(2, boards.length), parts = PARTS * Math.max(1, Math.ceil(boards.length / (2 * PARTS)))
    const sick = [...new Set(boards.flatMap((b) => b.tiles.map((t) => t.body)).filter(needsAttention).map((b) => b.id))].slice(0, 2).map(home)
    return Array.from({ length: parts }, (_, part) => [all, ...sick, ...Array.from({ length: each }, (_, k) => boards[(part * each + k) % boards.length]).flatMap((b) => [{ boardId: b.id }, ...largest(b, 1)])].map((s) => ({ ...s, part }))).flat()
  }
  if (mode === 'apps') return boards.flatMap((b) => largest(b, 3))
  if (mode === 'watch') {
    const ids = [...new Set(boards.flatMap((b) => b.tiles.map((t) => t.body)))].sort((a, b) => Number(needsAttention(b)) - Number(needsAttention(a)))
      .filter((b) => needsAttention(b) || restarted(b.id)).map((b) => b.id)
    const full = (b: Board) => (b.used ?? 0) / b.capacity!
    return [all, ...(ids.length ? [...new Set(ids)].map(home) : boards.filter((b) => b.capacity).sort((a, b) => full(b) - full(a)).map((b) => ({ boardId: b.id })))]
  }
  if (mode === 'links') {
    const near = new Map<string, string[]>(), shown = new Set(boards.flatMap((b) => b.tiles.map((t) => t.body.id)))
    for (const l of universe.links) if (l.kind !== 'runs-on' && l.from !== l.to && shown.has(l.from) && shown.has(l.to)) {
      near.set(l.from, [...near.get(l.from) ?? [], l.to])
      near.set(l.to, [...near.get(l.to) ?? [], l.from])
    }
    // Along the cables, back to the last fork at a dead end, then on from the best connected app that is left.
    const left = new Set([...near.keys()].sort((a, b) => near.get(b)!.length - near.get(a)!.length || a.localeCompare(b))), stops: Stop[] = [], path: string[] = []
    while (left.size) {
      const next = path.length ? near.get(path.at(-1)!)!.find((n) => left.has(n)) : [...left][0]
      if (!next) { path.pop(); continue }
      left.delete(next)
      path.push(next)
      stops.push(home(next))
    }
    if (stops.length) return stops
  }
  return [all, ...worlds]
}
