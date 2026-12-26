import type { Universe } from '../../shared/universe.ts'
import type { Arrangement, Board } from './arrange.ts'
import { needsAttention } from './format.ts'

/** The same shape as Focus in store.ts, which imports this file. */
interface Stop { boardId?: string; bodyId?: string }
export type TourMode = 'grand' | 'worlds' | 'apps' | 'links' | 'watch'

export const tours: { id: TourMode; name: string; text: string; loop: boolean }[] = [
  { id: 'grand', name: 'Grand tour', text: 'Every machine and its largest app, then back to the start.', loop: false },
  { id: 'worlds', name: 'Machines', text: 'From one machine or group to the next.', loop: true },
  { id: 'apps', name: 'Largest apps', text: 'The three largest apps of every machine.', loop: true },
  { id: 'links', name: 'Follow the cables', text: 'From an app to one that it needs, or that needs it.', loop: true },
  { id: 'watch', name: 'On watch', text: 'What needs attention or restarted today. If nothing did, the fullest machines.', loop: true },
]

/** Seconds at a stop: longer where there is more to see. */
export const stay = (s: Stop) => (s.bodyId ? 9 : s.boardId ? 11 : 12)
export const sameStop = (a: Stop | undefined, b: Stop | undefined) => !!a && !!b && a.boardId === b.boardId && a.bodyId === b.bodyId

const largest = (b: Board, n: number): Stop[] => [...b.tiles].sort((x, y) => y.bytes - x.bytes || x.body.name.localeCompare(y.body.name)).slice(0, n).map((t) => ({ boardId: b.id, bodyId: t.body.id }))

/** Where a tour goes, from the latest reading. */
export function stopsOf(mode: TourMode, { boards, host, homes }: Arrangement, universe: Universe, restarted: (id: string) => boolean): Stop[] {
  const all: Stop = {}, worlds: Stop[] = [...(host ? [{ boardId: host.id }] : []), ...boards.map((b) => ({ boardId: b.id }))]
  const home = (id: string): Stop => ({ boardId: homes.get(id)![0], bodyId: id })
  if (mode === 'grand') return [all, ...(host ? [{ boardId: host.id }] : []), ...boards.flatMap((b) => [{ boardId: b.id }, ...largest(b, 1)]), all]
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
