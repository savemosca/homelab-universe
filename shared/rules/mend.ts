import type { Body, Universe } from '../universe.ts'
import { holed } from './format.ts'

/** What is left of a hole that mattered: `cooling` until a scan has seen the new image, then `closed`, at a time of `performance.now()`. */
export interface Mend { phase: 'cooling' | 'closed'; at: number }
/** For the scene to pick up, by app. Known only to those who saw the hole. */
export const mends = new Map<string, Mend>()

/** Follows the holes from one reading to the next, and gives the apps whose holes a scan has found closed. */
export function mend(before: Universe, now: Universe, at = performance.now()): Body[] {
  const old = new Map(before.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const))), closed: Body[] = [], seen = new Set<string>()
  for (const b of now.systems.flatMap((s) => s.bodies)) {
    seen.add(b.id)
    const was = old.get(b.id), last = mends.get(b.id)
    if (holed(b)) { mends.delete(b.id); continue }
    if (last?.phase === 'closed') { if (at - last.at > 10000) mends.delete(b.id); continue }
    if (!last && !(was && holed(was))) continue
    // No word on its images is no good news: the scan has yet to come, its result is missing, or the app is off.
    if (b.unscanned || !now.scan || b.status === 'dormant') { if (!last) mends.set(b.id, { phase: 'cooling', at }) }
    // Holes are left, but the app is no longer open to the internet: nothing was closed.
    else if (b.risk) mends.delete(b.id)
    else { mends.set(b.id, { phase: 'closed', at }); closed.push(b) }
  }
  for (const id of mends.keys()) if (!seen.has(id)) mends.delete(id)
  return closed
}
