import type { Arrangement, Board } from './arrange.ts'

export interface Place { x: number; z: number; r: number }
export interface Space {
  planets: Map<string, Place>
  /** Half axes of the orbit inside the host and of the line around it. */
  orbit?: { a: number; b: number }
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
  if (b.capacity) return Math.min(4.2, Math.max(1.5, Math.sqrt(b.capacity / GB) * 0.66))
  if (b.kind === 'stranded') return Math.max(1.6, Math.min(3, Math.sqrt(b.tiles.reduce((n, t) => n + t.bytes, 0) / GB) * 0.66 * 1.4))
  return Math.min(3.2, Math.max(1.7, Math.sqrt(b.tiles.length) * 0.62))
}

/** Spreads planets over an ellipse so that the gaps look the same from where you stand; those above each other need more, for the name. */
function around(list: { id: string; r: number }[], a: number, b: number) {
  const N = 720, at: number[] = [0]
  const point = (i: number) => { const t = Math.PI + (i / N) * Math.PI * 2; return [a * Math.cos(t), b * Math.sin(t)] }
  for (let i = 1; i <= N; i++) { const [x, z] = point(i), [u, v] = point(i - 1); at.push(at[i - 1] + Math.hypot(x - u, (z - v) * SHORT * 0.8)) }
  const sizes = list.map((p) => p.r * 2 * ROOM), spare = (at[N] - sizes.reduce((n, s) => n + s, 0)) / list.length
  let s = -sizes[0] / 2
  const places = list.map((p, i): [string, Place] => {
    s += sizes[i] / 2 + (i ? spare : 0)
    const k = at.findIndex((v) => v >= s), [x, z] = point(k)
    s += sizes[i] / 2
    return [p.id, { x, z, r: p.r }]
  })
  return { places, spare }
}

/** Machines inside the host go round it like planets round a sun; everything else stays outside its border, in the corners. */
export function layoutSpace({ boards }: Pick<Arrangement, 'boards'>, aspect = 1.4): Space {
  const planets = new Map<string, Place>()
  const sized = (list: Board[]) => list.map((b) => ({ id: b.id, r: planetRadius(b) }))
  const inside = sized(boards.filter((b) => b.inside))
  const outside = sized(boards.filter((b) => !b.inside).sort((a, b) => Number(b.kind === 'stranded') - Number(a.kind === 'stranded')))
  const sun = inside.length ? 2.3 : 0
  const shape = Math.min(2.4, Math.max(0.6, aspect * 1.45))
  const biggest = (l: { r: number }[]) => Math.max(0, ...l.map((p) => p.r))
  const fit = (list: { id: string; r: number }[], least: number, gap: number) => {
    let a = least
    for (;; a += 0.5) {
      const b = Math.max(least, a / shape) / SHORT, r = around(list, Math.max(a, least), b)
      if (r.spare >= gap) return { a, b, places: r.places }
    }
  }
  let orbit: Space['orbit'], border: Space['border']
  if (inside.length) {
    const big = biggest(inside), { a, b, places } = fit(inside, sun * 1.3 + big * 1.3 + 1, 0.35)
    orbit = { a, b }
    border = { a: a + big * 1.6, b: b + big * 1.75 / SHORT }
    for (const [id, p] of places) planets.set(id, p)
  }
  if (border && outside.length <= 4) {
    // The corners of the window around an oval are free. What has no room comes to the front.
    const corners = [[1, 1], [-1, -1], [1, -1], [-1, 1]]
    const slots = boards.some((b) => b.kind === 'stranded') ? corners : [...corners.slice(1), corners[0]]
    outside.forEach((p, i) => {
      const [sx, sz] = slots[i], out = 1 + (p.r * 1.25) / Math.min(border!.a, border!.b * SHORT)
      planets.set(p.id, { x: sx * border!.a * out * 0.8, z: sz * border!.b * out * 0.68, r: p.r })
    })
  } else if (outside.length) {
    const least = border ? Math.max(border.a, border.b * SHORT) + biggest(outside) * 1.5 : outside.length > 1 ? 4 : 0
    if (!least) planets.set(outside[0].id, { x: 0, z: 0, r: outside[0].r })
    else for (const [id, p] of fit(outside, least, 1.2).places) planets.set(id, p)
  }
  const list = [...planets.values()]
  return {
    planets, orbit, border, sun,
    half: { x: Math.max(border?.a ?? 0, ...list.map((p) => Math.abs(p.x) + p.r * 1.3)), z: Math.max(border?.b ?? 0, ...list.map((p) => Math.abs(p.z) + (p.r * 1.3) / SHORT)) },
  }
}
