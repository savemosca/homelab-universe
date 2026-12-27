import type { Body } from '../universe.ts'

/** The machines that apps run on: every node of Kubernetes, and whatever else carries a copy of an app. */
export function carriers(bodies: Body[]): Body[] {
  const used = new Set(bodies.flatMap((b) => b.moons.flatMap((m) => m.nodeId ?? [])))
  return bodies.filter((b) => b.kind === 'node' || (b.kind !== 'app' && used.has(b.id)))
}
