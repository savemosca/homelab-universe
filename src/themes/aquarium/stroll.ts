import { hash } from '../../../shared/rules/random.ts'

const TURN = Math.PI * 2, spot = (who: number, n: number) => { const h = hash(`${who}/${n}`), a = ((h % 997) / 997) * TURN, r = 0.75 * Math.sqrt(((h >>> 10) % 991) / 991); return [Math.cos(a) * r, Math.sin(a) * r] as const }
/** A crab about its home: it sits for a while, turns, and runs sideways to another place nearby. Never further than 0.75 from home. */
export function stroll(t: number, who: number) {
  const each = 7 + (who % 5) * 1.7, at = t / each + who * 0.37, n = Math.floor(at), q = at - n, k = Math.min(1, Math.max(0, (q - 0.6) / 0.25)), go = k * k * (3 - 2 * k)
  const [x0, z0] = spot(who, n), [x1, z1] = spot(who, n + 1), [x2, z2] = spot(who, n - 1), way = (x: number, z: number) => Math.atan2(x, z) + Math.PI / 2
  const was = way(x0 - x2, z0 - z2), turn = Math.min(1, Math.max(0, (q - 0.4) / 0.2)); let by = (way(x1 - x0, z1 - z0) - was) % TURN; if (by > Math.PI) by -= TURN; else if (by < -Math.PI) by += TURN
  return { x: x0 + (x1 - x0) * go, z: z0 + (z1 - z0) * go, yaw: was + by * turn, going: k > 0 && k < 1 ? 1 : 0 }
}

export type Chore = 'walk' | 'drill' | 'look' | 'check' | 'watch'
/** The day of the diver, in seconds: a few heavy steps, then something to do. */
export const CHORES: [Chore, number][] = [['walk', 13], ['drill', 11], ['look', 6], ['walk', 10], ['check', 7], ['walk', 15], ['watch', 6], ['drill', 8], ['check', 5], ['walk', 12], ['look', 7]]
const DAY = CHORES.reduce((n, [, s]) => n + s, 0)
/** What it does at `t`, and for how many seconds already. */
export function choreAt(t: number): { kind: Chore; since: number } {
  let q = ((t % DAY) + DAY) % DAY
  for (const [kind, s] of CHORES) { if (q < s) return { kind, since: q }; q -= s }
  return { kind: 'walk', since: 0 }
}
