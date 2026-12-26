import type { Body, System, Universe } from '../../shared/universe.ts'
import { percent, plural } from './format.ts'
import { isControlPlane } from './impact.ts'

/** where = grouped by the machine it runs on; purpose = grouped as in the config. */
export type Lens = 'where' | 'purpose'

/** A solar system as drawn: like System, plus the machine that is its star. */
export interface Group extends System {
  star?: Body
  /** Drawn inside the boundary of the physical host. */
  inside?: boolean
}

export interface Arrangement {
  groups: Group[]
  /** The physical machine drawn as a boundary around the groups inside it. */
  host?: Body
  /** Body id to the groups that show it; the first one is its home. */
  homes: Map<string, string[]>
}

const workers = ['#ffc940', '#ff7a45', '#c06bff', '#ff5f8f', '#2fd6a3', '#9be23d', '#ff9ad5', '#54c8ff']

export const appsOn = (all: Iterable<Body>, nodeId: string) =>
  [...all].filter((b) => b.kind === 'app' && b.moons.some((m) => m.nodeId === nodeId))

function byMachine(u: Universe): Omit<Arrangement, 'homes'> {
  const all = u.systems.flatMap((s) => s.bodies)
  const byId = new Map(all.map((b) => [b.id, b]))
  const parent = new Map<string, string>()
  for (const l of u.links) if (l.kind === 'runs-on' && byId.get(l.from)?.kind !== 'app' && byId.has(l.to)) parent.set(l.from, l.to)
  const hosts = [...new Set(parent.values())].map((id) => byId.get(id)!)
  // Only one boundary can be drawn; with several hosts each is still a star.
  const host = hosts.length === 1 ? hosts[0] : undefined
  const nodes = all.filter((b) => b.kind === 'node').sort((a, b) => Number(isControlPlane(a)) - Number(isControlPlane(b)) || a.id.localeCompare(b.id))
  const groups: Group[] = nodes.map((n, i) => {
    const apps = appsOn(all, n.id)
    const agents = apps.filter((b) => b.perNode).length
    return {
      id: n.id, name: n.name, star: n, inside: !!host && parent.get(n.id) === host.id,
      color: isControlPlane(n) ? '#7f9fc4' : workers[i % workers.length],
      tagline: `${plural(apps.length - agents, 'app')} and ${plural(agents, 'node agent')} run here.`,
      bodies: apps.filter((b) => !b.perNode),
    }
  })
  for (const h of hosts) {
    const guests = all.filter((b) => parent.get(b.id) === h.id && b.kind !== 'node')
    groups.push({ id: h.id, name: h.name, star: h, inside: h === host, color: '#ff9a2e', bodies: guests, tagline: `${plural(guests.length, 'virtual machine')} beside the Kubernetes nodes.` })
  }
  const placed = new Set([...hosts, ...nodes].map((b) => b.id).concat(groups.flatMap((g) => g.bodies.map((b) => b.id))))
  const rest = all.filter((b) => !placed.has(b.id) && !b.perNode)
  const extra = (id: string, name: string, tagline: string, color: string, bodies: Body[]) => { if (bodies.length) groups.push({ id, name, tagline, color, bodies }) }
  extra('idle', 'Not running now', 'Scaled to zero, or jobs waiting for their schedule. They use no machine.', '#8fb8d6', rest.filter((b) => b.kind === 'app'))
  extra('separate', 'Separate machines', host ? `Hardware of its own: it stays up when ${host.name} stops.` : 'Hardware of its own.', '#3d8bff', rest.filter((b) => b.kind !== 'app' && b.kind !== 'network'))
  extra('networks', 'Networks', 'The VLANs everything is plugged into.', '#54c8ff', rest.filter((b) => b.kind === 'network'))
  return { groups, host }
}

export function arrange(u: Universe, lens: Lens): Arrangement {
  const { groups, host }: Omit<Arrangement, 'homes'> = lens === 'where' ? byMachine(u) : { groups: u.systems }
  const homes = new Map<string, string[]>()
  for (const g of groups) for (const b of g.star ? [g.star, ...g.bodies] : g.bodies) homes.set(b.id, [...homes.get(b.id) ?? [], g.id])
  return { groups, host, homes }
}

export function groupSummary(g: Group): string | undefined {
  if (g.star?.memoryRatio !== undefined) return `${percent(g.star.memoryRatio)} memory, ${plural(g.bodies.length, 'app')}`
}
