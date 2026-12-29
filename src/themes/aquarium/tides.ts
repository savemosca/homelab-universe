import type { Body, Universe } from '../../../shared/universe.ts'

/** What comes out of hiding, and why. Every visit follows something that has just happened in the cluster. */
export type Visitor = 'moray' | 'serpent' | 'kraken' | 'squid' | 'crab' | 'dolphins'
export interface Visit { kind: Visitor; text: string; bodyId?: string }

const bodies = (u: Universe) => u.systems.flatMap((s) => s.bodies), worse = (b: Body) => (b.status === 'down' ? 2 : b.status === 'degraded' ? 1 : 0)

/** A time that only moves along with the clock, as in the demo, is no new run. */
const later = (now: string, was: string) => Date.parse(now) - Date.parse(was) > 3e5
/** Of all dolphins that ever pass, each seventh is pink. */
export const isPink = (nth: number) => nth % 7 === 6

/** What two readings in a row have to tell, beyond the events that all themes share. */
export function tides(before: Universe, now: Universe): Visit[] {
  const old = new Map(bodies(before).map((b) => [b.id, b])), out: Visit[] = []
  // The worst first: it comes out once, however much broke.
  const broken = bodies(now).filter((b) => { const was = old.get(b.id); return b.kind !== 'node' && was && worse(b) > worse(was) }).sort((a, b) => worse(b) - worse(a))
  if (broken.length) out.push({ kind: 'moray', bodyId: broken[0].id, text: `${broken[0].name} is ${broken[0].status}${broken.length > 1 ? `, and ${broken.length - 1} more` : ''}` })
  const back = bodies(now).filter((b) => b.kind === 'node' && b.status === 'healthy' && old.get(b.id)?.status === 'down'), ill = (u: Universe) => bodies(u).some((b) => worse(b) > 0)
  if (back.length) out.push({ kind: 'dolphins', bodyId: back[0].id, text: `${back[0].name} is back` })
  else if (ill(before) && !ill(now)) out.push({ kind: 'dolphins', text: 'Everything works again' })
  const copied = bodies(now).filter((b) => { const was = old.get(b.id)?.backup?.at; return was && b.backup?.at && !b.backup.failed && later(b.backup.at, was) })
  if (copied.length) out.push({ kind: 'crab', bodyId: copied[0].id, text: copied.length > 1 ? `Backups of ${copied.length} machines are done` : `The backup of ${copied[0].name} is done` })
  if (before.scan && now.scan && later(now.scan.at, before.scan.at)) out.push({ kind: 'squid', text: `${now.scan.images} images looked at for holes` })
  // A machine stops: rare, and worse than all the rest, so its word is the last one.
  const gone = bodies(now).filter((b) => { const was = old.get(b.id)?.status; return b.kind === 'node' && b.status === 'down' && was && was !== 'down' })
  if (gone.length) out.push({ kind: 'serpent', bodyId: gone[0].id, text: `${gone[0].name} has stopped${gone.length > 1 ? `, and ${gone.length - 1} more` : ''}` })
  return out
}
