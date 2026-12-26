import { time } from '../../core/clock.ts'
import type { Tile } from '../../core/arrange.ts'
import { hash } from '../../core/random.ts'

export type Landmark = 'lighthouse' | 'database' | 'silo' | 'windmill' | 'crane' | 'twins'
export interface Sight { kind: Landmark; size: number }

const DAY = 864e5, GB = 1024 ** 3
const databases = /(^|[-_ ])(postgres(ql)?|mariadb|mysql|mongo(db)?|redis|valkey|clickhouse|influx(db)?|etcd|sql)([-_ ]|$)/i

/** What an app builds on its land tells what it is. In order of importance: a small country has room for the first only. */
export function landmarksOf({ body, pods }: Tile, now = time()): Sight[] {
  if (body.status === 'dormant') return []
  const out: Sight[] = []
  if (databases.test(body.id.split('/').pop()!) || databases.test(body.name)) out.push({ kind: 'database', size: 1 })
  // A page that people can open.
  if (body.url) out.push({ kind: 'lighthouse', size: 1 })
  if (body.schedules.some((s) => !s.suspended)) out.push({ kind: 'windmill', size: 1 })
  if (body.moons.length > 1 || pods.length > 1) out.push({ kind: 'twins', size: 1 })
  // Storage: a silo for each volume, larger for more room.
  for (const v of [...body.volumes].sort((a, b) => (b.capacityBytes ?? 0) - (a.capacityBytes ?? 0)).slice(0, 3)) out.push({ kind: 'silo', size: Math.min(1.35, 0.7 + Math.log10(1 + (v.capacityBytes ?? 0) / GB) * 0.22) })
  if (body.createdAt && now - Date.parse(body.createdAt) < 7 * DAY) out.unshift({ kind: 'crane', size: 1 })
  return out
}
/** Changes only when something is built or removed. */
export const landmarkKey = (t: Tile) => hash(landmarksOf(t).map((s) => `${s.kind}${s.size.toFixed(1)}`).join())
