import type { Body } from '../../shared/universe.ts'

/** The apps that hold a share of a GPU on a node, and how many. */
export const sharesOn = (bodies: Iterable<Body>, nodeId: string) =>
  [...bodies].map((body) => ({ body, shares: body.moons.reduce((n, m) => n + (m.nodeId === nodeId ? m.gpuShares ?? 0 : 0), 0) })).filter((x) => x.shares > 0)
