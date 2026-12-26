import type { Arrangement, Board } from './arrange.ts'
import { isControlPlane } from './impact.ts'

/** An ellipse measured as it looks on screen, so that planets moving along it keep their distance. */
interface Track { a: number; b: number; from: number; at: number[] }
/** Where a planet starts on its track, and turns per second. */
export interface Orbit { track: Track; s: number; rate: number }
export interface Place { x: number; z: number; r: number; orbit?: Orbit }
export interface Space {
  planets: Map<string, Place>
  /** Half axes of the orbits inside the host and of the line around them. */
  orbits: { a: number; b: number }[]
  border?: { a: number; b: number }
  sun: number
  half: { x: number; z: number }
}

const GB = 1024 ** 3
/** Seen from above at this angle, depth on the ground looks this much shorter. */
export const TILT = 0.86
const SHORT = Math.sin(TILT)
/** Room for the memory ring, the name and some space, in radii. */
const ROOM = 1.45

/** The disc of a planet is proportional to its memory; groups go by how much they hold. */
export function planetRadius(b: Board): number {
  if (b.capacity) return Math.min(3.4, Math.max(1.1, Math.sqrt(b.capacity / GB) * 0.5))
  if (b.kind === 'stranded') return Math.max(1.3, Math.min(2.4, Math.sqrt(b.tiles.reduce((n, t) => n + t.bytes, 0) / GB) * 0.7))
  return Math.min(1.8, Math.max(1.2, Math.sqrt(b.tiles.length) * 0.45))
}

/** Spreads planets over an ellipse so that the gaps look the same from where you stand; those above each other need more, for the name. */
function around(list: { id: string; r: number }[], a: number, b: number, from: number): { places: [string, Place & { s: number }][]; spare: number; track: Track } {
  const N = 720, at: number[] = [0]
  const point = (i: number) => { const t = from + (i / N) * Math.PI * 2; return [a * Math.cos(t), b * Math.sin(t)] }
  for (let i = 1; i <= N; i++) { const [x, z] = point(i), [u, v] = point(i - 1); at.push(at[i - 1] + Math.hypot(x - u, (z - v) * SHORT * 0.8)) }
  const sizes = list.map((p) => p.r * 2 * ROOM), spare = (at[N] - sizes.reduce((n, s) => n + s, 0)) / list.length
  let s = -sizes[0] / 2
  const places = list.map((p, i): [string, Place & { s: number }] => {
    s += sizes[i] / 2 + (i ? spare : 0)
    const here = s, [x, z] = point(at.findIndex((v) => v >= here))
    s += sizes[i] / 2
    return [p.id, { x, z, r: p.r, s: here }]
  })
  return { places, spare, track: { a, b, from, at } }
}

/** Seconds of orbiting so far. It stands still while you look at one planet or point at any. */
export const flow = { time: 0, held: false }
/** Seconds for one turn on the outermost orbit. Closer in it is shorter, as in a real system. */
const YEAR = 420

/** Where a planet is after `time` seconds. Orbits run the same way as the planets turn. */
export function whereAt({ x, z, orbit }: Place, time: number): { x: number; z: number } {
  if (!orbit) return { x, z }
  const { a, b, from, at } = orbit.track, N = at.length - 1, whole = at[N]
  const s = (((orbit.s - time * orbit.rate * whole) % whole) + whole) % whole
  let lo = 0, hi = N
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (at[m] <= s) lo = m; else hi = m }
  const t = from + ((lo + (s - at[lo]) / (at[hi] - at[lo])) / N) * Math.PI * 2
  return { x: a * Math.cos(t), z: b * Math.sin(t) }
}

/**
 * Machines inside the host go round it like planets round a sun: the control plane on an orbit of its own, close to it.
 * Everything else stays outside the border, in the corners.
 */
export function layoutSpace({ boards }: Pick<Arrangement, 'boards'>, aspect = 1.4): Space {
  const planets = new Map<string, Place>()
  const sized = (list: Board[]) => list.map((b) => ({ id: b.id, r: planetRadius(b) }))
  const inside = boards.filter((b) => b.inside), core = inside.filter((b) => b.machine && isControlPlane(b.machine)), rest = inside.filter((b) => !core.includes(b))
  const rings = (core.length && rest.length > 1 ? [core, rest] : [inside]).filter((l) => l.length).map(sized)
  const outside = sized(boards.filter((b) => !b.inside).sort((a, b) => Number(b.kind === 'stranded') - Number(a.kind === 'stranded')))
  const sun = inside.length ? 1.9 : 0
  const shape = Math.min(2.2, Math.max(0.6, aspect * 1.4))
  const biggest = (l: { r: number }[]) => Math.max(0, ...l.map((p) => p.r))
  /** The smallest orbit on which these have `gap` between them, no closer than `least` on screen. */
  const fit = (list: { id: string; r: number }[], least: number, gap: number, from = Math.PI) => {
    for (let k = least; ; k += 0.4) {
      const a = shape > 1 ? k * shape : k, b = (shape > 1 ? k : k / shape) / SHORT, r = around(list, a, b, from)
      if (r.spare >= gap) return { a, b, ...r }
    }
  }
  const orbits: Space['orbits'] = []
  let reach = sun + (rings.length > 1 ? 2.2 : 1.1)
  const running: [string, Place & { s: number }, Track][] = []
  rings.forEach((list, i) => {
    const big = biggest(list)
    const { a, b, places, track } = fit(list, reach + big * 1.3, 1.5, i === 0 && rings.length > 1 && list.length % 2 ? Math.PI * 1.5 : Math.PI)
    orbits.push({ a, b })
    for (const [id, p] of places) running.push([id, p, track])
    // Room for the names of those that pass in front.
    reach = Math.min(a, b * SHORT) + big * 1.3 + (shape < 1 ? 3 : 1.9)
  })
  const last = orbits[orbits.length - 1]
  for (const [id, { s, ...p }, track] of running) planets.set(id, { ...p, orbit: { track, s, rate: (last.a / track.a) ** 1.5 / YEAR } })
  const edge = biggest(rings[rings.length - 1] ?? [])
  const border = last && { a: last.a + edge * 1.5 + 0.8, b: last.b + (edge * 1.6 + 1) / SHORT }
  if (border && outside.length <= 4) {
    // The corners of the window around an oval are free. What has no room comes to the front.
    const corners = [[1, 1], [-1, -1], [1, -1], [-1, 1]]
    const slots = boards.some((b) => b.kind === 'stranded') ? corners : [...corners.slice(1), corners[0]]
    outside.forEach((p, i) => {
      const [sx, sz] = slots[i]
      planets.set(p.id, { x: sx * (border.a * 0.8 + p.r), z: (sz * (border.b * SHORT * 0.72 + p.r)) / SHORT, r: p.r })
    })
  } else if (outside.length) {
    const least = border ? Math.max(border.a, border.b * SHORT) + biggest(outside) * 1.5 : outside.length > 1 ? 4 : 0
    if (!least) planets.set(outside[0].id, { x: 0, z: 0, r: outside[0].r })
    else for (const [id, p] of fit(outside, least, 1.2).places) planets.set(id, p)
  }
  const list = [...planets.values()]
  return {
    planets, orbits, border, sun,
    half: { x: Math.max(border?.a ?? 0, ...list.map((p) => Math.abs(p.x) + p.r * 1.3)), z: Math.max(border?.b ?? 0, ...list.map((p) => Math.abs(p.z) + (p.r * 1.3) / SHORT)) },
  }
}
