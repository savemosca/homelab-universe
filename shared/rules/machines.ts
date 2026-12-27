import type { Body } from '../universe.ts'

/** The machines that apps run on: every node of Kubernetes, and whatever else carries a copy of an app. */
export function carriers(bodies: Body[]): Body[] {
  const used = new Set(bodies.flatMap((b) => b.moons.flatMap((m) => m.nodeId ?? [])))
  return bodies.filter((b) => b.kind === 'node' || (b.kind !== 'app' && used.has(b.id)))
}

/** Memory of a machine and what of it is in use. Of a virtual machine it is known what it was given, not what it uses: then its apps tell. */
export function roomOf(n: Body, bodies: Body[]): { capacity?: number; used?: number } {
  const lent = n.memoryCapacityBytes === undefined || (n.kind !== 'node' && n.memoryRatio === undefined), capacity = n.memoryCapacityBytes ?? n.memoryBytes
  if (!lent) return { capacity, used: n.memoryBytes }
  const sum = bodies.reduce((all, b) => all + b.moons.reduce((m, x) => m + (x.nodeId === n.id ? x.memoryBytes ?? 0 : 0), 0), 0)
  return { capacity, used: Math.min(sum, capacity ?? sum) }
}
