import type { Body, Universe } from './universe.ts'

/** One reading that was kept. `bad`: something went down in it. */
export interface Mark { at: number; down: number; bad?: boolean; changes?: string[] }

const all = (u: Universe) => u.systems.flatMap(s => s.bodies)
export const downIn = (u: Universe) => all(u).filter(b => b.status === 'down').length

/** What a person would want to know happened between two readings. */
export function changesBetween(before: Universe, now: Universe): Pick<Mark, 'bad' | 'changes'> {
  const old = new Map(all(before).map(b => [b.id, b])), went: string[] = [], other: string[] = [], bodies = all(now)
  // A source that stops answering takes all it knew with it: that is not a hundred apps gone.
  const whole = [before, now].every(u => u.sources.every(s => s.ok))
  const name = (id?: string) => bodies.find(b => b.id === id)?.name ?? 'another node'
  for (const b of bodies) {
    const was = old.get(b.id)
    if (!was) { if (whole && b.kind === 'app') other.push(`${b.name} is new`); continue }
    old.delete(b.id)
    if (b.status !== was.status && b.status === 'down') went.push(`${b.name} went down`)
    else if (was.status === 'down' && b.status === 'healthy') other.push(`${b.name} came back`)
    const home = (x: Body) => (x.moons.length === 1 ? x.moons[0].nodeId : undefined)
    if (home(was) && home(b) && home(was) !== home(b)) other.push(`${b.name} moved to ${name(home(b))}`)
    if (b.version && was.version && b.version !== was.version) other.push(`${b.name}: ${was.version} to ${b.version}`)
  }
  if (whole) for (const b of old.values()) if (b.kind === 'app') other.push(`${b.name} is gone`)
  if (before.power && now.power && before.power.battery !== now.power.battery) (now.power.battery ? went : other).push(now.power.battery ? 'The mains went out' : 'The mains came back')
  const changes = [...went, ...other]
  return { ...(went.length && { bad: true }), ...(changes.length && { changes: changes.length > 8 ? [...changes.slice(0, 8), `and ${changes.length - 8} more`] : changes }) }
}
