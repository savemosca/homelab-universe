import type { Body, Universe } from '../../shared/universe.ts'
import { time } from './clock.ts'
import { faultsOf } from './cause.ts'
import { ago, bytes, daysLeft, expiring, fullness, holed, percent, plural, statusLabel } from './format.ts'
import { impactOf } from './impact.ts'

export type Grade = 'now' | 'soon' | 'later'
/** One thing to do: what, why it matters, and how to begin. `ids`: what it is about. */
export interface Todo { id: string; grade: Grade; title: string; why: string; how: string; ids: string[] }
const order: Grade[] = ['now', 'soon', 'later']

const names = (list: { name: string }[], most = 4) => {
  const all = [...new Set(list.map((b) => b.name))]
  return all.length <= most ? all.join(', ') : `${all.slice(0, most - 1).join(', ')} and ${all.length - most + 1} more`
}
const live = (b: Body) => b.kind === 'app' && b.moons.length > 0

/** Memory that one app reserves and has not come near in a week. A quarter is left on top of its peak. */
export function spareReserve(b: Body): number {
  const asked = b.moons.reduce((n, m) => n + (m.requestBytes ?? 0), 0)
  // A few days are needed to know a week.
  if (!b.peakBytes || !asked || !b.createdAt || time() - Date.parse(b.createdAt) < 3 * 864e5) return 0
  return Math.max(0, asked - b.peakBytes * 1.25 * b.moons.length)
}
export const wasteful = (bodies: Body[]) => bodies.filter((b) => live(b) && spareReserve(b) > 64 * 2 ** 20).sort((x, y) => spareReserve(y) - spareReserve(x))

/** Copies that would all go with one node, though they are there so that one can. */
export const huddled = (b: Body) => live(b) && !b.perNode && b.moons.length > 1 && b.moons.every((m) => m.nodeId && m.nodeId === b.moons[0].nodeId)

/** Everything that asks for something, worst first. */
export function todosOf(universe: Universe): Todo[] {
  const bodies = universe.systems.flatMap((s) => s.bodies), out: Todo[] = []
  const add = (grade: Grade, id: string, about: Body[], title: string, why: string, how: string) => out.push({ id, grade, title, why, how, ids: about.map((b) => b.id) })

  const { power } = universe
  if (power?.battery) add('now', 'power', [], 'The mains are out', `Everything runs on the battery${power.charge === undefined ? '' : `, ${percent(power.charge)} left`}.`, 'Shut down what you can do without, and the host before the battery is empty.')
  for (const { root, because } of faultsOf(universe)) add(root.status === 'down' ? 'now' : 'soon', `fault ${root.id}`, [root, ...because], `${root.name}: ${statusLabel[root.status].toLowerCase()}`,
    [root.statusReason, because.length && `Probably also behind the trouble of ${names(because)}.`].filter(Boolean).join(' ') || 'It does not answer as it should.', because.length ? 'Begin here: the others should follow.' : root.moons.length ? 'Look at the events and the log of its pods.' : 'See whether it is on and reachable.')
  for (const s of universe.sources) if (!s.ok) add('soon', `source ${s.id}`, [], `${s.name} is not answering`, `${s.message ?? 'No reason given'}. What the map shows of it may be old.`, 'Check its address and the credentials of the map.')

  const open = bodies.filter(holed), attacked = open.filter((b) => b.risk!.exploited), fixes = (list: Body[]) => list.filter((b) => b.risk!.holes.some((h) => h.fixed))
  const holes = (list: Body[], id: string, grade: Grade, title: string, why: string) => list.length && add(grade, id, list, title, `${names(list)}. ${why}`, fixes(list).length ? `Update ${names(fixes(list))}: a fix exists. The panel of each app lists the holes.` : 'There is no fix yet. Until there is, keep them away from the internet.')
  holes(attacked.filter((b) => b.reach === 'internet'), 'attacked open', 'now', 'Holes that attackers use, open to the internet', 'Anybody can reach them.')
  holes(attacked.filter((b) => b.reach !== 'internet'), 'attacked', 'soon', 'Holes that attackers use', 'They are not open to the internet.')
  holes(open.filter((b) => !b.risk!.exploited), 'critical', 'soon', 'Critical holes, open to the internet', 'No attack is known yet.')

  const ending = bodies.filter(expiring), least = Math.min(...ending.map((b) => daysLeft(b)!))
  if (ending.length) add(least < 4 ? 'now' : 'soon', 'certificates', ending, least < 0 ? 'A certificate has run out' : `A certificate runs out in ${plural(least, 'day')}`, `${names(ending)}. Browsers will refuse them.`, 'It should have been renewed by itself: look at what renews it.')

  const machines = bodies.filter((b) => b.kind === 'vm' && b.status !== 'dormant'), stale = machines.filter((b) => b.backup && !b.backup.good), never = machines.some((b) => b.backup) ? machines.filter((b) => !b.backup) : []
  if (stale.length) {
    const oldest = stale.map((b) => b.backup!.at).sort((x, y) => (x ?? '').localeCompare(y ?? ''))[0]
    add('now', 'backups', stale, `${plural(stale.length, 'machine')} without a good backup`, `${names(stale)}. The oldest copy is from ${ago(oldest)}${stale.some((b) => b.backup!.failed) ? ', and some runs failed' : ''}.`, 'Look at the backup jobs: did they fail, or are they not scheduled?')
  }
  if (never.length) add('later', 'never saved', never, `${plural(never.length, 'machine')} in no backup job`, `${names(never)}.`, 'Add them to a job, unless they are quick to build again.')
  const loose = bodies.flatMap((b) => b.volumes.filter((v) => v.unsaved).map((v) => ({ b, v }))), claims = new Set(loose.map(({ b, v }) => `${b.namespace}/${v.name}`))
  if (claims.size) add('soon', 'volumes', [...new Set(loose.map((x) => x.b))], `${plural(claims.size, 'app volume')} without a copy elsewhere`, `The data of ${names(loose.map((x) => x.b))}. If the disks under them fail, it is lost; snapshots are on the same disks.`, 'Copy databases and settings to another machine every night. Say in the config which volumes may be lost.')

  // Many claims are often folders of one share: it fills once.
  const filling = new Map<string, { days: number; ratio: number; name: string; users: Body[] }>()
  for (const b of bodies) for (const v of b.volumes) {
    const ratio = fullness(v), soon = v.fullInDays !== undefined && v.fullInDays < 45 && ratio > 0.5
    if (ratio < 0.9 && !soon) continue
    const share = v.source?.match(/^\/\/([^/]+)/)?.[1], key = share ? `${share} ${v.capacityBytes}` : `${b.namespace}/${v.name}`, one = filling.get(key) ?? { days: Infinity, ratio, name: share ? `The share on ${share.split('.')[0]}` : v.name, users: [] }
    one.days = Math.min(one.days, v.fullInDays ?? Infinity); one.ratio = Math.max(one.ratio, ratio); if (!one.users.includes(b)) one.users.push(b)
    filling.set(key, one)
  }
  for (const [key, f] of filling) add(f.ratio > 0.95 || f.days < 7 ? 'now' : 'soon', `disk ${key}`, f.users, f.days < Infinity ? `${f.name} is full in about ${plural(f.days, 'day')}` : `${f.name} is ${percent(f.ratio)} full`, `${percent(f.ratio)} is used${f.days < Infinity ? ', at the pace of the last week' : ''}. It holds data of ${names(f.users)}.`, 'Delete what is not needed, or make it larger.')
  for (const d of universe.stores ?? []) { const ratio = 1 - d.freeBytes / d.capacityBytes; if (ratio > 0.85) add(ratio > 0.95 ? 'now' : 'soon', `store ${d.name}`, [], `${d.name} is ${percent(ratio)} full`, `${bytes(d.freeBytes)} left. When it is full, every machine on it stops.`, 'Move a machine to another datastore, or remove old snapshots.') }

  for (const b of bodies.filter(huddled)) {
    const behind = bodies.filter((o) => o.via === b.id).length, node = bodies.find((n) => n.id === b.moons[0].nodeId)?.name ?? 'one node'
    if (behind) add('soon', `huddle ${b.id}`, [b], `${b.name}: ${b.moons.length === 2 ? 'both' : `all ${b.moons.length}`} copies on ${node}`, `If that node stops, ${plural(behind, 'more app loses its', 'more apps lose their')} address.`, 'Add a podAntiAffinity or topologySpreadConstraints on kubernetes.io/hostname.')
  }
  const rest = bodies.filter((b) => huddled(b) && !bodies.some((o) => o.via === b.id))
  if (rest.length) add('later', 'huddles', rest, `${plural(rest.length, 'app')} with all copies on one node`, `${names(rest)}. A second copy there does not help when the node stops.`, 'Add topologySpreadConstraints on kubernetes.io/hostname, or keep one copy and save the memory.')

  const nodes = bodies.filter((b) => b.kind === 'node' && b.status !== 'down'), worst = nodes.map((n) => ({ n, stuck: impactOf(universe, n.id)?.moves.filter((m) => !m.to && (m.why === 'reserved' || m.why === 'full')).length ?? 0 })).sort((x, y) => y.stuck - x.stuck)[0]
  const greedy = wasteful(bodies), back = greedy.reduce((n, b) => n + spareReserve(b), 0)
  if (worst?.stuck) add('soon', 'room', greedy, `${plural(worst.stuck, 'app')} would find no room if ${worst.n.name} stopped`, 'The other nodes have promised their memory, though not all of it is used.', back ? `Lower what ${names(greedy)} reserve${greedy.length === 1 ? 's' : ''}: that gives back up to ${bytes(back)}. Or add memory.` : 'Add memory to the workers.')
  else if (back > 512 * 2 ** 20) add('later', 'reserve', greedy, `${bytes(back)} reserved and never used`, `${names(greedy)} asked for more than the most they used in a week.`, 'Lower their memory requests; the panel of each app says to what.')
  const closed = bodies.filter((b) => b.cordoned)
  if (closed.length) add('later', 'cordoned', closed, `${names(closed)}: closed to new apps`, 'Somebody cordoned it, perhaps for maintenance.', 'When that is over: kubectl uncordon.')
  return out.sort((x, y) => order.indexOf(x.grade) - order.indexOf(y.grade))
}
