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
/** Room to either side in open water. A large shoal needs all of it. */
const OPEN = 9
/**
 * Moves `eye`, which looks at `look`, to where it is in the water. At the glass and at `posts` it comes closer; over a dune it
 * rises, and under the surface it sinks. There it stays as far away as it was, or nobody could step back. `back` and `front` are how far it may go.
 */
export function inWater({ tank, wreck }: Pick<Bay, 'tank' | 'wreck'>, posts: Post[], look: THREE.Vector3, eye: THREE.Vector3, back = tank.back + 3, front = tank.front - 3): THREE.Vector3 {
  const near = () => {
    let k = 1
    for (const [from, to, least, most] of [[look.x, eye.x, 2 - tank.x, tank.x - 2], [look.z, eye.z, back, front]]) {
      if (to > most) k = Math.min(k, (most - from) / (to - from)); else if (to < least) k = Math.min(k, (least - from) / (to - from))
    }
    if (k < 1) eye.sub(look).multiplyScalar(Math.max(0, k)).add(look)
  }
  near()
  for (let i = 0; i < 6; i++) {
    const least = bottom(eye.x, eye.z, wreck) + SAND, most = tank.top - LID
    if (eye.y >= least && eye.y <= most) break
    const d = eye.distanceTo(look), up = eye.y > most ? most - 0.05 - look.y : Math.min(d * 0.95, least + 0.05 - look.y), flat = Math.max(1e-3, Math.hypot(eye.x - look.x, eye.z - look.z)), k = Math.sqrt(Math.max(0, d * d - up * up)) / flat
    eye.set(look.x + (eye.x - look.x) * k, look.y + up, look.z + (eye.z - look.z) * k); near()
  }
  // Not inside of anything: on this side of it, if there is a place.
  const inside = (p: THREE.Vector3) => posts.some((q) => p.y < q.top + 1 && Math.hypot(p.x - q.x, p.z - q.z) < q.r + 1)
  if (inside(eye)) for (let i = 1; i < 40; i++) { step.lerpVectors(eye, look, i / 40); if (!inside(step) && step.y > bottom(step.x, step.z, wreck) + SAND) { eye.copy(step); break } }
  return eye
}
const step = new THREE.Vector3()
/** Holds whoever swims freely in the water: along glass, sand, surface, rock and towers they slide on. */
export function afloat({ tank, wreck }: Pick<Bay, 'tank' | 'wreck'>, posts: Post[], p: THREE.Vector3, front = tank.front - 3): THREE.Vector3 {
  // Not between the towers: only whoever follows a shoal sees more there than walls.
  p.z = Math.max(p.z, ROWS[0] + 7)
  // Twice: the way out of one may lead into the next.
  for (let n = 0; n < 2; n++) for (const q of posts) {
    const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz), over = q.top + 1.2 - p.y, out = q.r + 1.2 - d
    if (over <= 0 || out <= 0) continue
    if (over < out) p.y = q.top + 1.2; else { const k = (q.r + 1.2) / Math.max(1e-3, d); p.x = q.x + dx * k; p.z = q.z + dz * k }
  }
  p.x = THREE.MathUtils.clamp(p.x, 2 - tank.x, tank.x - 2); p.z = THREE.MathUtils.clamp(p.z, ROWS[0] + 7, front)
  p.y = Math.min(tank.top - LID, Math.max(bottom(p.x, p.z, wreck) + SAND, p.y)); return p
}
/** How far it is from `p` to the glass, the surface or the bottom, along `way`. */
export const ahead = ({ x, front, back, floor, top }: Bay['tank'], p: THREE.Vector3, way: THREE.Vector3) => Math.min(...([[p.x, way.x, -x, x], [p.y, way.y, floor, top], [p.z, way.z, back, front]] as const).map(([at, by, low, high]) => (Math.abs(by) < 1e-4 ? Infinity : Math.max(0, ((by > 0 ? high : low) - at) / by))))
/** The eye keeps so far above the sand, and so does what it looks at. */
export const SAND = 1.4
/** And so far below the top of the tank, where the surface is. */
export const LID = 2

/** Where the grotto lies: beside the wreck, with its mouth turned to the middle of the tank, so that one looks into it. */
export const grotto = (x: number) => ({ x: -0.7 * x, z: -0.5, way: new THREE.Vector3(Math.sin(0.5), 0, Math.cos(0.5)) })
/** From the middle of a passage: how far to its side, and how far along it. */
export const within = ({ x, z, way }: { x: number; z: number; way: THREE.Vector3 }, p: { x: number; z: number }): [side: number, along: number] => [(p.x - x) * way.z - (p.z - z) * way.x, (p.x - x) * way.x + (p.z - z) * way.z]
/** The middle of the arch, and the way through it. */
export const archOf = (x: number) => ({ x: 0.68 * x, y: 8.4, z: -18, way: new THREE.Vector3(0.12, 0, 1).normalize() })

/** The rows of towers in the city, and the streets between the first of them that shoals swim along. */
export const ROWS = [-38, -44.5, -51, -57.5, -64, -70], STREETS = [-41.25, -47.75, -54.25]
/** Too narrow to pass each other, so everybody swims them in the same direction. */
const ONE_WAY = new Set(['west', 'east', 'avenue'])

/** What there is to visit, each as a way that leads through it and ends in open water. Some can be swum from either end. */
function sights({ half: { x: X }, high: H, wreck }: Tank): Record<'grotto' | 'west' | 'east' | 'avenue' | 'arch' | 'wreck' | 'garden', Stop[]> {
  const over = (x: number, up: number, z: number) => bottom(x, z, wreck) + up, cave = grotto(X), g = cave.x, w = wreck?.x ?? 0, a = archOf(X), arch = (d: number): Stop => [a.x + a.way.x * d, a.y + Math.max(0, d) * 0.12, a.z + a.way.z * d, 1.7]
  const den = (side: number, up: number, along: number, room: number): Stop => { const x = g + cave.way.z * side + cave.way.x * along, z = cave.z - cave.way.x * side + cave.way.z * along; return [x, bottom(g, 0, wreck) + up, z, room] }
  return {
    // Past its mouth, at a distance, and never in: nobody knows what lives there.
    grotto: [den(17, 11, 17, 3.4), den(6, 8.4, 20, 2.8), den(-6, 8.6, 19, 2.8), den(-13, 14, 9, 3.4)],
    // Down into the city, along a street between two rows of towers, and up again. The towers rise well above whoever swims there.
    west: [[-0.62 * X, 0.52 * H, -25, 3], [-0.6 * X, 0.32 * H, -36, 1.5], [-0.52 * X, 0.26 * H, STREETS[0], 1.3], [-0.36 * X, 0.24 * H, STREETS[0], 1.3], [-0.2 * X, 0.25 * H, STREETS[0], 1.3], [-0.04 * X, 0.32 * H, STREETS[0], 1.3], [0.05 * X, 0.5 * H, -34, 1.6], [0.06 * X, 0.68 * H, -24, 3]],
    east: [[0.12 * X, 0.66 * H, -25, 3], [0.17 * X, 0.4 * H, -37, 1.5], [0.24 * X, 0.28 * H, STREETS[1], 1.3], [0.4 * X, 0.25 * H, STREETS[1], 1.3], [0.58 * X, 0.25 * H, STREETS[1], 1.3], [0.76 * X, 0.28 * H, STREETS[1], 1.3], [0.9 * X, 0.4 * H, -38, 1.5], [0.96 * X, 0.62 * H, -26, 3]],
    avenue: [[-0.3 * X, 0.7 * H, -27, 3], [-0.34 * X, 0.46 * H, -43, 1.5], [-0.28 * X, 0.32 * H, STREETS[2], 1.3], [-0.1 * X, 0.28 * H, STREETS[2], 1.3], [0.1 * X, 0.28 * H, STREETS[2], 1.3], [0.28 * X, 0.32 * H, STREETS[2], 1.3], [0.36 * X, 0.5 * H, -43, 1.5], [0.32 * X, 0.72 * H, -27, 3]],
    arch: [[0.4 * X, 0.4 * H, -27, 1.8], arch(-3), arch(0), arch(3), [0.8 * X, 11, -2, 2.8], [0.76 * X, 12, 8, 4]],
    wreck: [[w - 0.16 * X, 0.5 * H, 5, 4], [w, 9.8, -8, 1.3], [w + 0.14 * X, 0.44 * H, -17, 2]],
    garden: [[0.52 * X, over(0.52 * X, 6.6, 14), 14, 4.4], [0, over(0, 6.4, 16), 16, 4.6], [-0.3 * X, over(-0.3 * X, 7.4, 14), 14, 4]],
  }
}

/**
 * Every shoal has a round of its own through the tank: a street of the city and some of the other sights, in an order, a direction and with
 * detours that nobody else has. Not all of the sights, or all shoals would be at the same few places.
 * What there is to visit lies low and in the middle, so after each sight the way leads through open water on both sides, up to the surface.
 */
export function routeOf(tank: Tank, seed: number): Course {
  const all = sights(tank), r = seeded(seed * 7919 + 13), X = tank.half.x, H = tank.high, stops: Stop[] = [], names = Object.keys(all) as (keyof typeof all)[], open = (side: number): Stop => [side * (0.38 + r() * 0.68) * X, (0.56 + r() * 0.54) * H, r() * 42 - 16, OPEN]
  for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [names[i], names[j]] = [names[j], names[i]] }
  const street = names.find((n) => ONE_WAY.has(n))!, others = names.filter((n) => !ONE_WAY.has(n)).slice(0, 2), visits = names.filter((n) => n === street || others.includes(n))
  for (const name of visits) { const list = all[name]; const side = r() < 0.5 ? -1 : 1; stops.push(...(r() < 0.5 && !ONE_WAY.has(name) ? [...list].reverse() : list), open(side), open(-side), open(side)) }
  const curve = new THREE.CatmullRomCurve3(stops.map(([x, y, z]) => new THREE.Vector3(x, y, z)), true, 'centripetal'); curve.arcLengthDivisions = 1400
  const length = curve.getLength(), spots = Array.from({ length: N }, (_, i) => curve.getPointAt(i / N)), ways = spots.map((_, i) => new THREE.Vector3().subVectors(spots[(i + 1) % N], spots[(i + N - 1) % N]).normalize()), marks = stops.map((_, k) => (curve.getLengths()[Math.round((k / stops.length) * 1400)] / length) * N)
  const room = spots.map((_, i) => { let k = marks.length - 1; while (k > 0 && marks[k] > i) k--; const a = marks[k], b = k + 1 < marks.length ? marks[k + 1] : N; return THREE.MathUtils.lerp(stops[k][3], stops[(k + 1) % stops.length][3], (i - a) / Math.max(1e-6, b - a)) })
  return {
    length,
    at(s, place, dir) {
      const f = ((((s / length) % 1) + 1) % 1) * N, i = Math.floor(f) % N, j = (i + 1) % N, t = f - Math.floor(f)
      // The direction turns as evenly as the way does: whoever swims far to the side would jump at every step of it.
      place.lerpVectors(spots[i], spots[j], t); dir?.lerpVectors(ways[i], ways[j], t).normalize()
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
/** The open water before the city, where shoals swim during a tour. Behind the towers one would see windows only. */
export const BEFORE = -25
const SOFT = 2
/** Whether the way before the city is the same as its own there, so that a shoal can change from one to the other without a jump. */
export const apart = (z: number) => z > BEFORE + SOFT * 4
/** Whether a whole shoal is there, with everybody before and behind its leader. */
export const allApart = (route: Course, head: number) => { for (let d = -32; d <= 12; d += 4) { route.at(head + d, probe); if (!apart(probe.z)) return false } return true }
const probe = new THREE.Vector3()
/** Leads a way that goes into the city along its front instead, and turns whoever swims it. */
export function before(place: THREE.Vector3, dir: THREE.Vector3) {
  const k = (place.z - BEFORE) / SOFT
  place.z = BEFORE + SOFT * (k > 20 ? k : Math.log1p(Math.exp(k))); dir.z /= 1 + Math.exp(-k)
  if (dir.lengthSq() > 1e-6) dir.normalize()
}
/** Free line of sight, as a share of the way from `from` to `to`. */
export function clear(from: THREE.Vector3, to: THREE.Vector3, posts: Post[]): number {
  for (let i = 1; i <= 14; i++) { const t = i / 14, x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t, z = from.z + (to.z - from.z) * t; if (posts.some((p) => y < p.top && Math.hypot(p.x - x, p.z - z) < p.r + 0.7)) return (i - 1) / 14 }
  return 1
}
