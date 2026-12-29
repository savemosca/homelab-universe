import * as THREE from 'three'
import { bottom, type Bay } from './bay.ts'
import { archOf, grotto, within, type Post } from './course.ts'

/** The room in the grotto and the rock round it, for who builds it and for who must not swim through its walls. */
export const CAVE = { long: 9.5, inner: 6.2, flat: 0.86, wall: 1.9, roof: 2.4, up: 4.4 }
/** How wide the room in the grotto is along its length, as a share: from its closed end at -1 to a mouth at 1 that is much narrower than what lies behind it. */
export const caveWide = (u: number) => (u < 0 ? Math.sqrt(Math.max(0, 1 - u * u)) : 1 - 0.38 * Math.min(1, u) ** 2)
export const ARCH = { long: 2, inner: 5, wall: 1.7, roof: 1.9 }

/** Everything that has a place of its own on the bottom. Two of them never share one: see the test. */
export function standing(bay: Bay) {
  const X = bay.half.x, w = bay.wreck?.x ?? 0, g = grotto(X), gate = archOf(X)
  return {
    eel: { x: w - 4.5, z: 3.6, long: 9 }, /** Crabs are at home here and there, and stroll about it. */ disk: (i: number) => { const [x, z] = [[6.9, 3.5], [10.3, 5.4], [13.6, 3.1], [16.2, 6], [8, 6.1]][i % 5]; return { x: w + x, z } }, urchin: (i: number) => { const [x, z] = [[-9.8, 0.3], [-8.5, 1.1], [-10.9, 1.5], [-7.2, 0.4], [-9.3, 2.3], [-6.4, 1.7], [-11.6, 0.1]][i % 7]; return { x: w + x, z } }, /** Two tufts, as anemones grow. */ source: (i: number) => { const [x, z] = [[19.6, 3.4], [21, 4.3], [20.3, 2.1], [25.2, 5.9], [18.5, 4.5], [26.5, 5.1], [24.4, 4.6], [26.1, 6.9]][i % 8]; return { x: w + x, z } },
    box: { x: w - 8.6, z: 5.8, r: 1.6 }, 
    /** The round of the diver. */
    walk: { x: w + 2, z: Math.max(14.4, ...[...bay.shoals.values()].map((q) => (q.still ? q.z + q.r + 3.8 : 0))), rx: X * 0.4, rz: 1.7 }, /** Where a backup is carried across. */ carry: { z: 9.6, from: X * 1.02, to: w - 5 },
    grotto: { x: g.x, z: g.z, r: CAVE.inner + CAVE.wall + 1.7 }, legs: [-1, 1].map((q) => ({ x: gate.x + gate.way.z * q * (ARCH.inner + 1.1), z: gate.z - gate.way.x * q * (ARCH.inner + 1.1), r: 1.9 })),
  }
}
/** `turn` is how it is turned: whoever built it had it look along +z. */
export interface Place { x: number; z: number; r: number; turn: number }
export type Relic = 'submarine' | 'chest' | 'computer' | 'temple' | 'statue' | 'heads' | 'house' | 'vending' | 'radio' | 'probe'
/** How the boat lies to who looks at it, and where along it, from its middle, it is as thick as `r`. */
export const LIES = { yaw: 1.82, along: [-7, -2.4, 2.4, 7] }
/**
 * What somebody lost, or what was never here. It tells nothing, and one finds it by turning round: a place to the left, one to the right, one right behind, and
 * a small one in each corner between them. More would make it as full there as it was in front: whatever shares a place takes turns, and `n` counts them. The tank at home has no room behind
 * anybody, so it holds only what is small.
 */
export function relics(bay: Bay, n = 0): Partial<Record<Relic, Place>> {
  const { half: { x: X }, behind: b } = bay
  if (b === undefined) return { radio: { x: X * 0.8, z: 8.6, r: 0.8, turn: 0 }, computer: { x: -X - 9.5, z: 13, r: 1.6, turn: 0 }, probe: { x: X + 9, z: -7, r: 3, turn: 0 } }
  const { left, back, right, chest, radio } = places(bay)
  return {
    chest, radio, ...(n % 2 ? { temple: right } : { submarine: { ...right, r: 4 } }),
    ...[{ statue: { ...back, r: 1.9 } }, { heads: back }, { computer: { ...back, r: 2.4 } }][n % 3],
    ...[{ house: { ...left, r: 4.6 } }, { vending: { ...left, r: 2 } }, { probe: { ...left, r: 3.4 } }][n % 3],
  }
}
/** After so many turns all of them have been there, in every company. */
export const TURNS = 6
/** Where the eye is by the time it looks to the side: it goes into the tank and down while it turns, see `Look`. */
export const beside = ({ behind = 0 }: Bay) => behind - 21
/** To the left and to the right of whoever looks at the tank, and behind them. All look at the eye. */
const places = (bay: Bay) => {
  const b = bay.behind!, z = beside(bay)
  return { right: { x: 40, z, r: 5.2, turn: -Math.PI / 2 }, left: { x: -40, z, r: 4.8, turn: Math.PI / 2 }, back: { x: 1, z: b + 2, r: 4.4, turn: Math.PI }, chest: { x: -23, z: b - 3, r: 2.2, turn: Math.PI * 0.75 }, radio: { x: 23, z: b - 3, r: 1.5, turn: -Math.PI * 0.75 } }
}
/** The lanterns there. */
export const lampsBehind = (bay: Bay) => (bay.behind === undefined ? [] : [[8, bay.behind - 7], [-8, bay.behind - 3], ...[-1, 1].flatMap((q) => [[q * 29, beside(bay) - 6], [q * 31, beside(bay) + 8.5]])].map(([x, z]) => ({ x, z })))
/** The same as circles, for whatever still looks for a place. */
export function grounds(bay: Bay): { name: string; x: number; z: number; r: number }[] {
  const s = standing(bay), out = [{ name: 'grotto', ...s.grotto }, { name: 'leg', ...s.legs[0] }, { name: 'leg', ...s.legs[1] }], w = bay.wreck
  out.push({ name: 'box', ...s.box })
  if (bay.behind === undefined) for (const [name, at] of Object.entries(relics(bay))) out.push({ name, ...at })
  // A place is kept free for the largest of those that share it.
  else { const { left, right, back, chest, radio } = places(bay), yaw = right.turn + LIES.yaw; for (const [name, at] of Object.entries({ left, right, back, chest, radio })) out.push({ name, ...at }); for (const d of LIES.along) out.push({ name: 'right', x: right.x + Math.sin(yaw) * d, z: right.z + Math.cos(yaw) * d, r: 4 }) }
  if (w) { for (const x of [-9, -6, -2.5, 1, 4.5, 8]) out.push({ name: 'wreck', x: w.x + x, z: w.z, r: 3.4 }); for (let i = 0; i <= 6; i++) out.push({ name: 'eel', x: s.eel.x + (i / 6) * s.eel.long, z: s.eel.z, r: 0.8 }); for (let i = 0; i < 5; i++) out.push({ name: 'disk', ...s.disk(i), r: 1.2 }); for (let i = 0; i < 7; i++) out.push({ name: 'urchin', ...s.urchin(i), r: 0.5 }) }
  for (const [id, b] of bay.shoals) if (b.still) out.push({ name: id, x: b.x, z: b.z, r: b.r })
  return out
}
const lost = new WeakMap<Bay, { x: number; z: number }[]>()
/** Where those lie who are down: here and there before the wreck, each at a place that is free. */
export function graves(bay: Bay) {
  const kept = lost.get(bay); if (kept) return kept
  const all = grounds(bay), out: { x: number; z: number }[] = []
  for (const row of [7, 9.2]) for (let q0 = bay.half.x * 0.72, n = 0; q0 > -bay.half.x * 0.3; q0 -= 2.6, n++) { const x = q0 + Math.sin(n * 5.3 + row) * 0.6, z = row + Math.sin(n * 3.7 + row) * 0.45; if (all.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + 1.3)) out.push({ x, z }) }
  lost.set(bay, out); return out
}

/** What lies in the temple, from its middle: the two bronzes, and the stump of the column. */
export const TEMPLE = [[-2.4, 0.1], [1.6, 1.9], [3, -1.8]] as const
/** What of each keeps the eye and the fish out: to the side and to the front from its middle, how thick, and how high. */
const STANDS: Record<Relic, readonly (readonly [number, number, number, number])[]> = {
  submarine: LIES.along.map((d) => [Math.sin(LIES.yaw) * d, Math.cos(LIES.yaw) * d, 2.7, Math.abs(d) < 3 ? 7 : 4.5] as const), chest: [[0, 0, 2, 3]], computer: [[0, 0, 2, 4.5]],
  temple: TEMPLE.map(([x, z], i) => [x, z, i === 2 ? 1.4 : 1.8, i === 2 ? 4 : 1.4] as const),
  statue: [[0, 0, 1.6, 7.5]], heads: [[0, 0, 3.6, 6.5]], house: [[0, 0, 3.8, 9.5]], vending: [[0, 0, 1.9, 6.4]], radio: [[0, 0, 1.2, 3]], probe: [[0, 0, 1.8, 3]],
}
const stands = new WeakMap<Bay, Post[]>()
function standsOf(bay: Bay): Post[] {
  let kept = stands.get(bay)
  if (!kept) { stands.set(bay, (kept = Array.from({ length: 8 }, () => ({ x: 0, z: 0, r: 0, top: -999 })))); furnish(bay, 0) }
  return kept
}
/** Whoever has asked for the posts of this tank keeps them: they move to where those stand whose turn it is. */
export function furnish(bay: Bay, n: number): Post[] {
  const posts = standsOf(bay), now = bay.behind === undefined ? [] : (Object.entries(relics(bay, n)) as [Relic, Place][]).flatMap(([name, at]) => STANDS[name].map(([side, fore, r, top]) => { const s = Math.sin(at.turn), c = Math.cos(at.turn), x = at.x + side * c + fore * s, z = at.z - side * s + fore * c; return { x, z, r, top: bottom(x, z, bay.wreck) + top } }))
  posts.forEach((p, i) => Object.assign(p, now[i] ?? { x: 0, z: 0, r: 0, top: -999 }))
  return posts.filter((p) => p.r)
}
/** The hull, its castle and its masts, and whatever is large behind the eye, as upright posts. */
export function hull(bay: Bay): Post[] {
  const { wreck: w } = bay, out: Post[] = []
  out.push(...standsOf(bay))
  if (w) for (const [x, r, top] of [[-9, 1.7, 6.4], [-6, 2.6, 5], [-2.5, 3.3, 4.6], [1, 3.3, 4.6], [4.6, 3.2, 5], [8.2, 3.2, 9.2], [-3, 0.4, 12], [3, 0.4, 16.4]]) out.push({ x: w.x + x, z: w.z, r, top: w.y + top })
  return out
}

const rock = new WeakMap<Bay, { cave: ReturnType<typeof grotto>; foot: number; arch: ReturnType<typeof archOf> }>()
/** The grotto and the arch stand still, and are asked for by every animal all the time. */
function rocksOf(bay: Bay) {
  let known = rock.get(bay)
  if (!known) { const cave = grotto(bay.half.x); rock.set(bay, (known = { cave, foot: bottom(cave.x, 0, bay.wreck), arch: archOf(bay.half.x) })) }
  return known
}
/** Moves `p`, with `r` round it, out of whatever is solid there. `from` is where its shoal is: on that side of a wall it stays. */
export function avoid(bay: Bay, posts: Post[], p: THREE.Vector3, r: number, from: THREE.Vector3) {
  // Twice: the way out of one may lead into the next.
  for (let n = 0; n < 2; n++) for (const q of posts) {
    if (p.y > q.top + r) continue
    const dx = p.x - q.x, dz = p.z - q.z, min = q.r + r, square = dx * dx + dz * dz
    if (square >= min * min) continue
    const d = Math.sqrt(square)
    // Over it, when that is nearer than round it.
    if (q.top + r - p.y < min - d) p.y = q.top + r; else { const k = min / Math.max(1e-3, d); p.x = q.x + dx * k; p.z = q.z + dz * k }
  }
  const { cave, foot, arch: a } = rocksOf(bay), [side0, along0] = within(cave, p), u = along0 / CAVE.long
  if (u > -1.35 && u < 1.65) {
    // Nobody swims in: round the rock, and in a bow round what is before its mouth.
    const slim = Math.sqrt(Math.max(0, 1 - (u < 0 ? u / 1.35 : Math.max(0, u - 0.7) / 0.95) ** 2)), W = (CAVE.inner + CAVE.wall + 1.2) * slim + r, T = (CAVE.up + 0.6 + CAVE.inner * CAVE.flat + CAVE.roof) * slim + r, d = Math.hypot(side0 / W, (p.y - foot) / T)
    let q = side0; if (d < 1 && slim > 0.05) { const k = 1 / Math.max(0.05, d); q *= k; p.y = foot + (p.y - foot) * k }
    p.x += cave.way.z * (q - side0); p.z -= cave.way.x * (q - side0)
  }
  const along = (q: THREE.Vector3) => (q.x - a.x) * a.way.x + (q.z - a.z) * a.way.z, side = (q: THREE.Vector3) => (q.x - a.x) * a.way.z - (q.z - a.z) * a.way.x, s = side(p), up = p.y - a.y
  if (Math.abs(along(p)) < ARCH.long + 1.6) {
    const rad = Math.hypot(s, Math.max(0, up)), most = ARCH.inner * 0.88 - r, least = ARCH.inner + ARCH.wall + 0.9 + r, inside = Math.hypot(side(from), Math.max(0, from.y - a.y)) < ARCH.inner
    const to = inside ? (rad > most ? most : rad) : rad < least ? least : rad
    if (to !== rad) { const k = to / Math.max(0.05, rad), move = s * (k - 1); p.x += a.way.z * move; p.z -= a.way.x * move; if (up > 0) p.y = a.y + up * k }
  }
  p.y = Math.max(p.y, bottom(p.x, p.z, bay.wreck) + 0.35 + r)
  return p
}
