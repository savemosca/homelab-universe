import * as THREE from 'three'
import { seeded } from '../../../shared/rules/random.ts'
import type { Bay } from './bay.ts'
import { bottom } from './bay.ts'

/** A thing that stands in the way of whoever looks: upright, round. */
export interface Post { x: number; z: number; r: number; top: number }
export interface Course {
  length: number
  /** Where one is after `s` along it, and which way it leads there. Gives how much room there is to either side. */
  at(s: number, place: THREE.Vector3, way?: THREE.Vector3): number
}
type Stop = [x: number, y: number, z: number, room: number]
type Tank = Pick<Bay, 'half' | 'high' | 'wreck'>
const N = 1000
/** Where across the tank the grotto lies: beside the wreck, with its mouth to the reader. */
export const grotto = (x: number) => 5 - x
/** The middle of the arch, and the way through it. */
export const archOf = (x: number) => ({ x: 0.7 * x, y: 8.4, z: -14, way: new THREE.Vector3(0.12, 0, 1).normalize() })

/** What there is to visit, each as a way that leads through it and ends in open water. Some can be swum from either end. */
function sights({ half: { x: X }, high: H, wreck }: Tank): Record<'grotto' | 'west' | 'east' | 'arch' | 'wreck' | 'garden', Stop[]> {
  const over = (x: number, up: number, z: number) => bottom(x, z, wreck) + up, g = grotto(X), w = wreck?.x ?? 0, a = archOf(X), arch = (d: number): Stop => [a.x + a.way.x * d, a.y + Math.max(0, d) * 0.12, a.z + a.way.z * d, 1.7]
  return {
    // In on one side, round at its end, and out again on the other, then up before its roof.
    grotto: [[g + 6, over(g + 6, 6, 17), 17, 3.4], [g + 2.8, over(g, 4.3, 8), 8, 1.3], [g + 3.1, over(g, 4.5, 0), 0, 1.3], [g, over(g, 4.8, -5.4), -5.4, 1.2], [g - 3.1, over(g, 4.8, 0), 0, 1.3], [g - 2.8, over(g, 4.8, 8), 8, 1.3], [g - 1.4, 9, 15, 2.6]],
    // The streets of the city, which leaves them free.
    west: [[-0.6 * X, 0.62 * H, -13, 3], [-0.56 * X, 0.42 * H, -24, 1.6], [-0.4 * X, 0.36 * H, -34, 1.6], [-0.12 * X, 0.46 * H, -38, 1.6], [0.1 * X, 0.5 * H, -29, 1.6], [0.13 * X, 0.72 * H, -17, 3]],
    east: [[0.1 * X, 0.74 * H, -15, 3], [0.13 * X, 0.5 * H, -27, 1.6], [0.36 * X, 0.42 * H, -37, 1.6], [0.62 * X, 0.5 * H, -30, 1.6], [0.84 * X, 0.64 * H, -17, 3]],
    arch: [[0.4 * X, 0.4 * H, -20.5, 1.8], arch(-3), arch(0), arch(3), [0.8 * X, 11, -2, 2.8], [0.76 * X, 12, 8, 4]],
    wreck: [[w - 0.16 * X, 0.5 * H, 5, 4], [w, 9.8, -8, 1.3], [w + 0.14 * X, 0.44 * H, -17, 2]],
    garden: [[0.52 * X, over(0.52 * X, 6.6, 14), 14, 4.4], [0, over(0, 6.4, 16), 16, 4.6], [-0.3 * X, over(-0.3 * X, 7.4, 14), 14, 4]],
  }
}

/** Every shoal has a round of its own through the tank: the same sights, in an order, a direction and with detours that nobody else has. */
export function routeOf(tank: Tank, seed: number): Course {
  const all = sights(tank), r = seeded(seed * 7919 + 13), X = tank.half.x, H = tank.high, stops: Stop[] = [], names = Object.keys(all) as (keyof typeof all)[], open = (): Stop => [(r() * 1.3 - 0.65) * X, (0.68 + r() * 0.2) * H, r() * 13 - 1, 5]
  for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [names[i], names[j]] = [names[j], names[i]] }
  for (const name of names) { const list = all[name]; stops.push(...(r() < 0.5 ? [...list].reverse() : list), open()); if (r() < 0.45) stops.push(open()) }
  const curve = new THREE.CatmullRomCurve3(stops.map(([x, y, z]) => new THREE.Vector3(x, y, z)), true, 'centripetal'); curve.arcLengthDivisions = 1400
  const length = curve.getLength(), spots = Array.from({ length: N }, (_, i) => curve.getPointAt(i / N)), marks = stops.map((_, k) => (curve.getLengths()[Math.round((k / stops.length) * 1400)] / length) * N)
  const room = spots.map((_, i) => { let k = marks.length - 1; while (k > 0 && marks[k] > i) k--; const a = marks[k], b = k + 1 < marks.length ? marks[k + 1] : N; return THREE.MathUtils.lerp(stops[k][3], stops[(k + 1) % stops.length][3], (i - a) / Math.max(1e-6, b - a)) })
  return {
    length,
    at(s, place, dir) {
      const f = ((((s / length) % 1) + 1) % 1) * N, i = Math.floor(f) % N, j = (i + 1) % N, t = f - Math.floor(f)
      place.lerpVectors(spots[i], spots[j], t); dir?.subVectors(spots[(j + 1) % N], spots[(i + N - 1) % N]).normalize()
      return room[i] + (room[j] - room[i]) * t
    },
  }
}
/** Where on its round each starts, so that they are well apart. */
export function starts(routes: Map<string, Course>): Map<string, number> {
  const out = new Map<string, number>(), taken: THREE.Vector3[] = [], p = new THREE.Vector3()
  for (const [id, route] of routes) {
    let best = 0, most = -1
    for (let i = 0; i < 80; i++) { const s = (i / 80) * route.length, room = route.at(s, p), d = Math.min(30, ...taken.map((q) => Math.hypot(p.x - q.x, (p.y - q.y) * 1.4, (p.z - q.z) * 0.6))) + Math.min(3, room); if (d > most) { most = d; best = s } }
    route.at(best, p); taken.push(p.clone()); out.set(id, best)
  }
  return out
}
/** Free line of sight, as a share of the way from `from` to `to`. */
export function clear(from: THREE.Vector3, to: THREE.Vector3, posts: Post[]): number {
  for (let i = 1; i <= 14; i++) { const t = i / 14, x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t, z = from.z + (to.z - from.z) * t; if (posts.some((p) => y < p.top && Math.hypot(p.x - x, p.z - z) < p.r + 0.7)) return (i - 1) / 14 }
  return 1
}
