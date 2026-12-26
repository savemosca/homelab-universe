import type { Body } from '../../shared/universe.ts'
import type { Group } from './arrange.ts'
import { hash, seeded } from './random.ts'

export interface BodyLayout {
  id: string
  radius: number
  orbit: number
  angle: number
  speed: number
  lift: number
}

export interface SystemLayout {
  id: string
  position: [number, number, number]
  starRadius: number
  /** Distance from the star to the edge of the outermost orbit. */
  radius: number
  orbits: number[]
  bodies: Map<string, BodyLayout>
}

export interface Layout {
  key: string
  radius: number
  /** Half the width (x) and depth (z) of the whole arrangement. */
  half: [number, number]
  systems: Map<string, SystemLayout>
  /** The circle around everything inside the physical host. */
  boundary?: { position: [number, number, number]; radius: number }
}

const ASPECT = 1.55

/** Identity of the arrangement: metrics may change, positions must not. */
export const layoutKey = (groups: Group[]) =>
  groups.map((s) => `${s.id}:${s.bodies.map((b) => b.id).sort().join(',')}`).join('|')

export function bodyRadius(b: Body): number {
  if (b.kind === 'node') return 1.5
  if (b.memoryBytes === undefined) return b.kind === 'network' ? 1.15 : 0.95
  return Math.min(2.1, 0.62 + 0.3 * Math.log2(1 + b.memoryBytes / (128 * 1024 ** 2)))
}

function layoutSystem(s: Group): Omit<SystemLayout, 'position'> {
  const starRadius = Math.min(4.6, 2.3 + Math.sqrt(s.bodies.length) * 0.36)
  const bodies = new Map<string, BodyLayout>()
  const orbits: number[] = []
  // Hash order mixes big and small planets, and stays stable across refreshes.
  const queue = [...s.bodies].sort((a, b) => hash(a.id) - hash(b.id)).map((b) => ({ id: b.id, r: bodyRadius(b) }))
  let edge = starRadius * 1.7
  while (queue.length) {
    const widest = Math.max(...queue.slice(0, 12).map((q) => q.r))
    const orbit = edge + widest * 1.9
    const room = 2 * Math.PI * orbit
    const ring: typeof queue = []
    let used = 0
    while (queue.length && used + queue[0].r * 4.6 <= room) {
      used += queue[0].r * 4.6
      ring.push(queue.shift()!)
    }
    const random = seeded(`${s.id}/${orbits.length}`)
    let angle = random() * Math.PI * 2
    const spare = (room - used) / ring.length
    const speed = 0.32 / Math.sqrt(orbit) / 4
    for (const q of ring) {
      const share = ((q.r * 4.6 + spare) / room) * Math.PI * 2
      bodies.set(q.id, { id: q.id, radius: q.r, orbit, angle: angle + share / 2, speed, lift: (random() - 0.5) * 1.6 })
      angle += share
    }
    orbits.push(orbit)
    edge = orbit + widest * 1.9
  }
  return { id: s.id, starRadius, radius: edge + 1, orbits, bodies }
}

type Circle = { position: [number, number, number]; radius: number }

/** The closest free spot along a spiral around the origin. */
function findSpot(id: string, radius: number, placed: Circle[], aspect: number): [number, number, number] {
  if (!placed.length) return [0, 0, 0]
  const start = (hash(id) % 628) / 100
  for (let i = 0; i < 9000; i++) {
    const a = start + i * 0.21, d = i * 0.09
    const x = Math.cos(a) * d * aspect, z = Math.sin(a) * d
    if (placed.every((p) => Math.hypot(x - p.position[0], z - p.position[2]) > (p.radius + radius) * 1.08 + 5)) {
      return [x, ((hash(`${id}y`) % 100) / 100 - 0.5) * 10, z]
    }
  }
  return [0, 0, 0]
}

export function layoutUniverse(groups: Group[], portrait = false): Layout {
  const bySize = (list: Group[]) => list.map(layoutSystem).sort((a, b) => b.radius - a.radius || a.id.localeCompare(b.id))
  const placed: SystemLayout[] = []
  for (const s of bySize(groups.filter((g) => g.inside))) placed.push({ ...s, position: findSpot(s.id, s.radius, placed, 1.15) })
  let boundary: Circle | undefined
  if (placed.length) {
    const [cx, cz] = middle(placed)
    boundary = { position: [cx, 0, cz], radius: Math.max(...placed.map((p) => Math.hypot(p.position[0] - cx, p.position[2] - cz) + p.radius)) + 5 }
    for (const p of placed) p.position = [p.position[0] - cx, p.position[1], p.position[2] - cz]
    boundary.position = [0, 0, 0]
  }
  // Beside the host on a wide screen, above and below it on a phone.
  const obstacles: Circle[] = boundary ? [boundary] : []
  for (const s of bySize(groups.filter((g) => !g.inside))) {
    const spot = { ...s, position: findSpot(s.id, s.radius, obstacles, portrait ? 0.4 : boundary ? 2.2 : ASPECT) }
    placed.push(spot)
    obstacles.push(spot)
  }
  if (placed.length) {
    const [cx, cz] = middle(boundary ? [boundary, ...placed] : placed)
    for (const p of boundary ? [boundary, ...placed] : placed) p.position = [p.position[0] - cx, p.position[1], p.position[2] - cz]
  }
  const all: Circle[] = boundary ? [boundary, ...placed] : placed
  return {
    key: layoutKey(groups),
    radius: Math.max(10, ...all.map((p) => Math.hypot(p.position[0] / ASPECT, p.position[2]) + p.radius)),
    half: [0, 2].map((axis) => Math.max(10, ...all.map((p) => Math.abs(p.position[axis]) + p.radius))) as [number, number],
    systems: new Map(placed.map((p) => [p.id, p])),
    boundary,
  }
}

function middle(circles: Circle[]): [number, number] {
  const mid = (axis: 0 | 2) =>
    (Math.min(...circles.map((p) => p.position[axis] - p.radius)) + Math.max(...circles.map((p) => p.position[axis] + p.radius))) / 2
  return [mid(0), mid(2)]
}

export function bodyPosition(b: BodyLayout, time: number): [number, number, number] {
  const a = b.angle + b.speed * time
  return [Math.cos(a) * b.orbit, Math.sin(a * 2) * b.lift, Math.sin(a) * b.orbit]
}
