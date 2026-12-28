import { detail } from './detail.ts'
import type { Arrangement, Board } from '../../shared/rules/arrange.ts'

/** Centre and size on the table; x to the right, z towards the viewer. */
export interface Rect { x: number; z: number; w: number; d: number }

export interface Layout {
  boards: Map<string, Rect>
  tiles: Map<string, Rect & { board: string }>
  /** System and node agents, by board id. */
  overhead: Map<string, Rect>
  /** Bare part of a board, by board id. */
  free: Map<string, Rect>
  /** Streets that join the roads around the machines of the host. */
  roads: Rect[]
  chassis?: Rect
  bounds: Rect
}

const DEPTH = 11
const GB = 1024 ** 3
/** Board width per byte of memory: a wider board really has more. */
const WIDTH_PER_BYTE = 9 / (7 * GB)
const MARGIN = 0.45
const GAP = 2.8
const LIP = 3.6
/** The road around a machine, measured from its edge. */
export const ROAD = { inner: 0.35, outer: 1.15 }

/**
 * Memory moves all the time and blocks must not: a size is redrawn only
 * when it has clearly changed.
 */
export class Settled {
  private seen = new Map<string, number>()
  get(key: string, value: number, tolerance: number): number {
    const old = this.seen.get(key)
    if (old !== undefined && Math.abs(value - old) <= Math.max(old, value) * tolerance) return old
    this.seen.set(key, value)
    return value
  }
}

interface Item { key: string; weight: number }

/** Squarified treemap: areas proportional to weights, blocks close to square. */
export function treemap(items: Item[], area: Rect): Map<string, Rect> {
  const out = new Map<string, Rect>()
  const total = items.reduce((n, i) => n + i.weight, 0)
  if (!total) return out
  const scale = (area.w * area.d) / total
  const queue = [...items].sort((a, b) => b.weight - a.weight || a.key.localeCompare(b.key)).map((i) => ({ key: i.key, a: i.weight * scale }))
  let x = area.x - area.w / 2, z = area.z - area.d / 2, w = area.w, d = area.d
  const worst = (row: number[], side: number) => {
    const s = row.reduce((n, v) => n + v, 0)
    return Math.max((side ** 2 * Math.max(...row)) / s ** 2, s ** 2 / (side ** 2 * Math.min(...row)))
  }
  while (queue.length) {
    const side = Math.min(w, d)
    let n = 1
    while (n < queue.length && worst(queue.slice(0, n + 1).map((q) => q.a), side) <= worst(queue.slice(0, n).map((q) => q.a), side)) n++
    const row = queue.splice(0, n)
    const thick = row.reduce((s, q) => s + q.a, 0) / side
    let at = 0
    for (const q of row) {
      const long = q.a / thick
      out.set(q.key, w >= d ? { x: x + thick / 2, z: z + at + long / 2, w: thick, d: long } : { x: x + at + long / 2, z: z + thick / 2, w: long, d: thick })
      at += long
    }
    if (w >= d) { x += thick; w -= thick } else { z += thick; d -= thick }
  }
  return out
}

/** Apps with the same purpose stand together, the largest group first. */
function districts(list: Board['tiles'], weigh: (list: Board['tiles']) => Item[], area: Rect): Map<string, Rect> {
  const groups = new Map<string, Board['tiles']>()
  for (const t of list) groups.set(t.body.systemId, [...(groups.get(t.body.systemId) ?? []), t])
  const plots = treemap([...groups].map(([key, tiles]) => ({ key, weight: weigh(tiles).reduce((n, i) => n + i.weight, 0) })), area)
  return new Map([...plots].flatMap(([key, plot]) => [...treemap(weigh(groups.get(key)!), plot)]))
}

function boardWidth(b: Board): number {
  if (b.capacity) return Math.max(6, b.capacity * WIDTH_PER_BYTE)
  if (b.kind === 'stranded') return Math.max(7, b.tiles.reduce((n, t) => n + t.bytes, 0) * WIDTH_PER_BYTE)
  return Math.max(9, b.tiles.length * (b.kind === 'host' ? 1.35 : 0.95))
}

/** Centred rows of boards, no wider than `max`. */
function rows(boards: Board[], max: number, top: number) {
  const gap = (b: Board) => (b.inside ? GAP : GAP + 3)
  const out: (Rect & { id: string })[] = []
  let x = 0, z = top
  for (const b of boards) {
    const w = boardWidth(b)
    if (x > 0 && x + w > max) { x = 0; z += DEPTH + GAP + LIP }
    out.push({ id: b.id, x: x + w / 2, z: z + DEPTH / 2, w, d: DEPTH })
    x += w + gap(b)
  }
  const right = (r: Rect) => r.x + r.w / 2
  const widest = Math.max(0, ...out.map(right))
  for (const row of new Set(out.map((r) => r.z))) {
    const line = out.filter((r) => r.z === row), shift = (widest - right(line[line.length - 1])) / 2
    for (const r of line) r.x += shift
  }
  return out
}

/** The row length that shows the boards largest in a window of this shape. */
function bestWidth(boards: Board[], aspect: number): number {
  const inside = boards.filter((b) => b.inside), outside = boards.filter((b) => !b.inside)
  let best = 26, size = Infinity
  for (let max = 20; max <= 110; max += 3) {
    const lists = [rows(inside, max, 0), rows(outside, max, 0)].filter((l) => l.length)
    const w = Math.max(...lists.flat().map((r) => r.x + r.w / 2))
    const d = lists.reduce((n, l) => n + l[l.length - 1].z + DEPTH / 2 + 4, 0)
    const needed = Math.max(w / aspect, d)
    if (needed < size - 0.01) { size = needed; best = max }
  }
  return best
}

/** In clean view a line of text is left at the bottom. */
const CAPTION = 60
/** A phone held upright has the panel at the bottom. The styles ask the same. */
export const isPhone = (width: number, height: number) => width < 760 && height >= width
/** What is left of the panel when it is folded, as in ui.css. */
const FOLDED = 132
/** Room taken by the panel: on the left, or at the bottom on a phone. In pixels. */
export const panelSize = (width: number, height: number) => (detail.bare ? { x: 0, y: CAPTION } : isPhone(width, height) ? { x: 0, y: detail.folded ? FOLDED : height * 0.44 } : { x: Math.min(430, width * 0.34), y: detail.past ? (width > 1180 ? 150 : 215) : 0 })

/** Room for which the orbits are laid out. On a phone it is the same with the panel up or down: folding it moves the view, not the planets. */
export function spaceRoom(width: number, height: number): { w: number; h: number; aspect: number } {
  const p = isPhone(width, height) ? { x: 0, y: height * 0.44 } : panelSize(width, height), w = width - p.x, h = height - p.y - 64
  return { w, h, aspect: shapeOf(w, h) }
}
const shapeOf = (w: number, h: number) => Math.min(3, Math.max(0.5, Math.round((w / Math.max(200, h)) * 0.8 * 5) / 5))

/** Shape of the ground that fills the free part of the window, in steps so that a small resize changes nothing. */
export function groundAspect(width: number, height: number): number {
  const p = panelSize(width, height)
  return shapeOf(width - p.x, height - p.y - 64)
}

const around = (list: Rect[], pad: number): Rect => {
  const x0 = Math.min(...list.map((r) => r.x - r.w / 2)) - pad, x1 = Math.max(...list.map((r) => r.x + r.w / 2)) + pad
  const z0 = Math.min(...list.map((r) => r.z - r.d / 2)) - pad, z1 = Math.max(...list.map((r) => r.z + r.d / 2)) + pad
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 }
}

/** Joins neighbours in a row at both ends, and every machine to one in the row behind. */
export function streets(boards: Rect[]): Rect[] {
  const out: Rect[] = [], wide = ROAD.outer - ROAD.inner, mid = (ROAD.inner + ROAD.outer) / 2
  const lines = [...new Set(boards.map((b) => b.z))].sort((a, b) => a - b).map((z) => boards.filter((b) => b.z === z).sort((a, b) => a.x - b.x))
  lines.forEach((line, n) => line.forEach((b, i) => {
    const left = b.x - b.w / 2 - ROAD.outer, next = line[i + 1]
    if (next) {
      const x0 = b.x + b.w / 2 + ROAD.outer, x1 = next.x - next.w / 2 - ROAD.outer
      for (const side of [-1, 1]) if (x1 > x0) out.push({ x: (x0 + x1) / 2, z: b.z + side * (b.d / 2 + mid), w: x1 - x0, d: wide })
    }
    const reach = (o: Rect) => Math.min(b.x + b.w / 2, o.x + o.w / 2) + ROAD.outer - Math.max(left, o.x - o.w / 2 - ROAD.outer)
    const behind = lines[n - 1]?.reduce((best, o) => (reach(o) > reach(best) ? o : best))
    if (!behind || reach(behind) < wide) return
    const z0 = behind.z + behind.d / 2 + ROAD.outer, z1 = b.z - b.d / 2 - ROAD.outer
    // At the right end of what they share, clear of the names on the left.
    const x = Math.min(b.x + b.w / 2, behind.x + behind.w / 2) + ROAD.outer - wide / 2
    out.push({ x, z: (z0 + z1) / 2, w: wide, d: z1 - z0 })
  }))
  return out
}

export function layoutBoards({ boards }: Arrangement, settled: Settled, aspect = 1.2): Layout {
  const max = bestWidth(boards.filter((b) => b.kind !== 'stranded'), aspect)
  const inside = rows(boards.filter((b) => b.inside), max, 0)
  const chassis = inside.length ? around(inside, 2) : undefined
  if (chassis) { chassis.d += LIP; chassis.z += LIP / 2 }
  // What has no room is the news: it comes first.
  const outer = boards.filter((b) => !b.inside).sort((a, b) => Number(b.kind === 'stranded') - Number(a.kind === 'stranded'))
  const outside = rows(outer, chassis ? Math.max(max, chassis.w + 10) : max, chassis ? chassis.z + chassis.d / 2 + 5 : 0)
  if (chassis && outside.length) {
    const own = around(outside, 0), shift = chassis.x - own.x
    for (const r of outside) r.x += shift
  }
  const places = new Map([...inside, ...outside].map(({ id, ...r }) => [id, r]))

  const tiles: Layout['tiles'] = new Map()
  const overhead: Layout['overhead'] = new Map()
  const free: Layout['free'] = new Map()
  for (const b of boards) {
    const place = places.get(b.id)!
    const full: Rect = { x: place.x, z: place.z, w: place.w - MARGIN * 2, d: place.d - MARGIN * 2 }
    // Some machines do not tell how much their containers use, such as a Raspberry Pi. What runs there needs ground all the same.
    const least = b.tiles.some((t) => !t.guest) ? (b.used ? 0.02 : Math.min(0.5, b.tiles.length * 0.06)) : 0
    const ratio = b.capacity ? Math.max(least, settled.get(`${b.id}/used`, Math.min(1, (b.used ?? 0) / b.capacity), 0.04)) : 1
    // Used memory fills the board from the left; what stays bare is free.
    const area: Rect = { ...full, w: full.w * ratio, x: full.x - (full.w * (1 - ratio)) / 2 }
    const sized = b.kind === 'node' || b.kind === 'host' || b.kind === 'stranded'
    // A floor keeps the smallest apps big enough to point at.
    const weigh = (list: Board['tiles']) => list.map((t) => ({ key: t.key, weight: sized ? settled.get(`${b.id}/${t.key}`, Math.max(t.bytes, b.kind === 'host' ? GB : 0.075 * GB), 0.35) : t.weight ? settled.get(`${b.id}/${t.key}`, t.weight, 0.3) : 1 }))
    if (b.overhead) {
      const share = settled.get(`${b.id}/overhead`, b.overhead / Math.max(1, b.used ?? 1), 0.22)
      const w = Math.min(area.w * 0.9, area.w * share)
      overhead.set(b.id, { x: area.x - area.w / 2 + w / 2, z: area.z, w, d: area.d })
      area.x += w / 2
      area.w -= w
    }
    const guests = b.kind === 'stranded' ? [] : b.tiles.filter((t) => t.guest)
    for (const [key, r] of districts(b.tiles.filter((t) => !guests.includes(t)), weigh, area)) tiles.set(key, { ...r, board: b.id })
    if (b.capacity && ratio < 1) {
      const bare: Rect = { ...full, w: full.w * (1 - ratio), x: full.x + (full.w * ratio) / 2 }
      const w = guests.length ? Math.min(bare.w, Math.max(0.5, (full.w * (b.incoming ?? 0)) / b.capacity)) : 0
      const taken: Rect = { ...bare, w, x: bare.x - bare.w / 2 + w / 2 }
      for (const [key, r] of treemap(weigh(guests), taken)) tiles.set(key, { ...r, board: b.id })
      free.set(b.id, { ...bare, w: bare.w - w, x: bare.x + w / 2 })
    }
  }
  return { boards: places, roads: streets(inside), tiles, overhead, free, chassis, bounds: around([...places.values(), ...(chassis ? [chassis] : [])], 0.5) }
}
