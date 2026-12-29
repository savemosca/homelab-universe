import type { Board, Tile } from '../../../shared/rules/arrange.ts'
import { fbm, hash } from '../../../shared/rules/random.ts'
import { routeOf, type Course } from './course.ts'
import { planetRadius } from '../../core/space.ts'

/** Where a shoal is. `still` lies on the bottom; one that `roams` follows its route. */
export interface Spot { x: number; y: number; z: number; r: number; still?: boolean; roams?: boolean; /** Its machine is off: it goes no further. */ held?: boolean; yaw?: number; pitch?: number }
export interface Bay { shoals: Map<string, Spot>; wreck?: Spot; half: { x: number; z: number }; /** How high the shoals reach. */ high: number; /** From how far one sees it all. */ eye: number; routes: Map<string, Course>; /** Inside of the glass. */ tank: { x: number; front: number; back: number; floor: number; top: number }; /** The sand below whoever sees it all, too near for them to see: how far from the middle. Not in the tank at home, at which one looks from outside. */ behind?: number }

const NAME = 7.4, WRECK = 10
/** A shoal is tipped towards the reader, who would see its rings as lines. */
export const TIP = 0.34
export const radiusOf = (b: Board) => Math.max(3, planetRadius(b) * 3.4)
export const level = (z: number) => -0.05 * z
/** Dunes, which are level under the wreck. */
export function bottom(x: number, z: number, wreck?: Spot) {
  const y = level(z) + (fbm(x * 0.07 + 9, 0, z * 0.07, 5) - 0.5) * 4 - 0.4
  if (!wreck) return y
  const d = Math.min(1, Math.max(0, Math.hypot((x - wreck.x) * 0.8, z - wreck.z) / 9 - 0.7)), w = 1 - d * d * (3 - 2 * d)
  return y + (wreck.y - 0.2 - y) * w
}

/** An app of which nothing runs: switched off, or a job that waits for its time. It lies on the sand. */
const asleep = ({ body }: Tile) => body.kind === 'app' && !body.moons.length
export const lies = (b: Board) => b.tiles.length > 0 && b.tiles.every(asleep)
/** Places on the sand, by the eight: jobs come and go all day, and the ground is not to be made anew for each. */
export const bedsOf = (b: Board) => Math.ceil(b.tiles.length / 8) * 8
/** Where the bed `n` of so many lies from the middle of a place that is `r` wide: as the seeds of a sunflower, so that all are equally far apart. */
export const bedAt = (n: number, beds: number, r: number) => { const a = n * 2.39996, d = Math.sqrt((n + 0.6) / Math.max(n + 1, beds)) * r * 0.95; return { x: Math.cos(a) * d, z: Math.sin(a) * d } }
/** The largest that a shell may be there, so that no two of them touch, whichever way each is turned. */
export const shellIn = (beds: number, r: number) => (r / Math.sqrt(beds)) * 1.04
/**
 * How large the tank is, and who stays where. Machines, and what else the host carries, swim through all of it, each on a
 * route of its own: with more than seven of them the tank grows. What stands apart from the host stays close to the bottom, around the wreck.
 */
export function layoutBay(boards: Board[], host: boolean, aspect: number): Bay {
  const rides = (b: Board) => b.inside || b.kind === 'node', still = lies, wide = (b: Board) => (still(b) ? 1.3 + Math.sqrt(bedsOf(b)) * 0.68 : radiusOf(b))
  const riders = boards.filter((b) => rides(b) && !still(b)), rest = boards.filter((b) => !riders.includes(b)).map((b) => ({ id: b.id, r: wide(b), still: still(b), w: Math.max(wide(b) * 2.3, NAME) + 1.2 }))
  const high = 31 * Math.min(1.8, Math.max(1, Math.sqrt(riders.length / 7)))
  let half = { x: 0, z: 10 }, wreck: Spot | undefined, shoals: Bay['shoals'] = new Map()
  // Large groups on the bottom get a wider tank, or they would float before the wreck. Not on a narrow screen, where all would become too small.
  const beside = 11.5 + rest.reduce((n, i) => n + (i.still ? 0 : i.w), 0)
  half = { x: Math.max(host ? 37 : 17, (high * aspect) / 2, host && aspect > 1 ? Math.min(43, beside) : 0), z: 10 }; shoals = new Map()
  wreck = host ? { x: 0, y: level(-8), z: -8, r: WRECK } : undefined
  // Rows on the bottom: to the right of the wreck as long as there is room, then before it. To the left lies the grotto.
  const rows: { list: typeof rest; w: number }[] = [{ list: [], w: host ? half.x + 11.5 : 0 }], free = half.x * 2 - (host ? 15 : 0)
  for (const i of rest) { let row = rows[rows.length - 1]; if (row.w + i.w > (row === rows[0] ? half.x * 2 : free) && (row.list.length || row.w)) rows.push((row = { list: [], w: 0 })); row.list.push(i); row.w += i.w }
  rows.forEach(({ list, w }, n) => {
    const hole = n === 0 && host ? 11.5 : 0; let right = hole
    if (hole) list.forEach((i) => { const x = (right += i.w) - i.w / 2; shoals.set(i.id, { x, y: 0, z: -3, r: i.r, still: i.still || undefined }) })
    else { let x = host ? Math.min(half.x - w, Math.max(15 - half.x, 6 - w / 2)) : -w / 2; for (const i of list) { shoals.set(i.id, { x: x + i.w / 2, y: 0, z: i.still ? Math.max(9, 7.5 + i.r) : n * 7 - 2, r: i.r, still: i.still || undefined }); x += i.w } }
  })
  for (const s of shoals.values()) { half.x = Math.max(half.x, Math.abs(s.x) + 4); s.y = bottom(s.x, s.z, wreck) + (s.still ? 1 : 3.4 + s.r * 0.5) }
  for (const b of riders) shoals.set(b.id, { x: 0, y: high / 2, z: 0, r: Math.min(6, radiusOf(b)), roams: true })
  // Wider than one sees at once, so that there is room to swim: the ends of the tank are for whoever goes there.
  const need = Math.max(high * 0.9, (half.x * 2 * (host ? 0.74 : 1)) / aspect) + 1
  const front = Math.max(need * 1.6 + 16, (half.x * 3.3) / aspect + 6)
  return { shoals, wreck, half, high, behind: front - 11, eye: need * 1.5, routes: new Map(riders.map((b) => [b.id, routeOf({ half, high, wreck }, hash(b.id) % 9973)])), tank: { x: half.x + 22, front, back: -76, floor: -10, top: high + need * 0.2 + 7 } }
}

/** The place of one in its shoal: on a ring, at an angle and a height. In radii of the shoal, the length too. */
export interface Slot { a: number; ring: number; y: number; length: number }
/** How long an animal is, by what its app uses. The same measure in every shoal. */
export const lengthOf = ({ bytes, body }: Tile) => (body.kind === 'app' ? 1.5 : 2.3) + Math.min(1.7, Math.sqrt(bytes / 1024 ** 3) * 1.15)
/** With many animals in the tank each is drawn smaller in the overview, all by the same measure. */
export const crowded = (animals: number) => Math.max(0.62, Math.min(1, Math.cbrt(60 / Math.max(1, animals))))
/**
 * Everyone has a place on a ring, and all rings turn together: they swim all the time, and cannot meet.
 * Places without an owner are free memory; they come after the others, side by side.
 */
export function shoalOf(lengths: number[], free: number, r: number): { taken: Slot[]; free: Slot[] } {
  const total = lengths.length + free, rings = Math.min(5, Math.max(1, Math.ceil(total / 7))), each = Math.ceil(total / rings), gap = Math.min(0.46, 1.25 / rings), all: Slot[] = []
  for (let i = 0; i < total; i++) {
    const n = Math.floor(i / each), here = Math.min(each, total - n * each), mid = (rings - 1) / 2, ring = 0.96 - 0.1 * Math.abs(n - mid)
    all.push({ a: ((i % each) / here) * Math.PI * 2 + n * 1.1, ring, y: (mid - n) * gap, length: Math.min((lengths[i] ?? 1.5) / r, 0.62, ((Math.PI * 2 * ring) / here) * 0.62, rings > 1 ? gap * 1.7 : 1) })
  }
  return { taken: all.slice(0, lengths.length), free: all.slice(lengths.length) }
}
/** Where a place is when the shoal has turned by `phase`, and which way one swims there. */
export function placeAt({ a, ring, y }: Slot, phase: number, tip = TIP) {
  const t = a + phase, x = Math.cos(t) * ring, z = Math.sin(t) * ring, sin = Math.sin(tip), cos = Math.cos(tip)
  return { x, y: y * cos - z * sin, z: y * sin + z * cos, yaw: Math.atan2(-Math.sin(t), Math.cos(t) * cos), pitch: Math.asin(Math.cos(t) * sin) }
}
/** Places for more apps, of nine that an empty machine would have. */
export const freePlaces = (b: Board) => (b.capacity && b.machine?.status !== 'down' ? Math.min(7, Math.max(0, Math.round((1 - ((b.used ?? 0) + (b.incoming ?? 0)) / b.capacity) * 9))) : 0)

/** CPU between 0 and 1, by orders of magnitude: 1 millicore, 10, 100, a full core. */
export const load = (pods: Tile['pods']) => Math.min(1, Math.max(0, Math.log10(Math.max(pods.reduce((n, m) => n + (m.cpuCores ?? 0), 0), 0.001) / 0.001) / 3))

export type Species = 'clown' | 'angel' | 'sword' | 'manta' | 'seahorse' | 'lungfish' | 'whale' | 'narwhal' | 'sunfish' | 'plesiosaur' | 'octopus' | 'puffer' | 'turtle' | 'nautilus' | 'jelly' | 'shell' | 'oyster'
const small: Species[] = ['clown', 'angel', 'sword', 'seahorse'], leaders: Species[] = ['sunfish', 'whale', 'lungfish', 'manta']
/** What it does decides. The rest only sets one app apart from another. `awake`: what it is while it swims, though nothing of it runs. */
export function speciesOf(tile: Tile, database: boolean, awake = false): Species {
  const { key, body } = tile
  if (body.kind === 'network') return 'jelly'
  // It carries its house with it: a machine within a machine. A device is all shell and chambers.
  if (body.kind === 'vm') return 'turtle'
  if (body.kind !== 'app') return 'nautilus'
  // Neither can swim. A job that waits keeps a pearl.
  if (asleep(tile) && !awake) return body.schedules.some((s) => !s.suspended) ? 'oyster' : 'shell'
  if (database) return 'octopus'
  if (body.schedules.some((s) => !s.suspended)) return 'puffer'
  return small[hash(key) % small.length]
}
/** Who leads a shoal: none of them could live in a tank, and some have not lived anywhere for a long time. Neighbours differ. The plesiosaur leads nobody: it is the rare one that passes far off. */
export const leaderOf = (nth: number, control: boolean): Species => (control ? 'narwhal' : leaders[nth % leaders.length])

/** What sand, rocks and city are made from. As long as it is the same they stay, however many apps a shoal wins or loses. */
export const groundOf = ({ half, high, wreck, tank, routes, shoals }: Bay) => JSON.stringify([half, high, wreck, tank, [...routes.keys()].sort(), [...shoals].filter(([, s]) => s.still).map(([id, s]) => [id, s.x, s.z, s.r])])
