import type { Body, Universe } from '../../shared/universe.ts'
import { bytes, plural } from './format.ts'
import { isControlPlane, type Impact } from './impact.ts'
import { huddled } from './todo.ts'

/** What to do, in order, to switch a machine off for a while and lose as little as possible. */
export interface Step { text: string; command?: string }

export function planFor(universe: Universe, { source, moves, apps, machines, isolated }: Impact): Step[] {
  const bodies = universe.systems.flatMap((s) => s.bodies), by = new Map(bodies.map((b) => [b.id, b])), out: Step[] = []
  const list = (some: Body[]) => (some.length > 6 ? `${some.slice(0, 5).map((b) => b.name).join(', ')} and ${some.length - 5} more` : some.map((b) => b.name).join(', '))
  if (source.kind === 'node') {
    const node = source.id.replace(/^node\//, ''), sick = bodies.filter((b) => b.kind === 'node' && b.id !== source.id && (b.status === 'down' || b.cordoned))
    if (sick.length) out.push({ text: `Wait until ${list(sick)} ${sick.length === 1 ? 'is' : 'are'} back: one node at a time.` })
    if (isControlPlane(source)) out.push({ text: 'Check that the other control plane nodes are healthy: the cluster needs most of them.' })
    for (const b of bodies.filter((b) => huddled(b) && b.moons[0].nodeId === source.id && bodies.some((o) => o.via === b.id)))
      out.push({ text: `Bring a copy of ${b.name} to another node first: ${plural(bodies.filter((o) => o.via === b.id).length, 'address goes', 'addresses go')} through it, and all its copies are here.` })
    const stuck = moves.filter((m) => !m.to && m.why !== 'bound').map((m) => by.get(m.bodyId)!), need = stuck.reduce((n, b) => n + b.moons.filter((m) => m.nodeId === source.id).reduce((k, m) => k + (m.requestBytes ?? 0), 0), 0)
    if (stuck.length) out.push({ text: `Make room for ${list(stuck)}: ${need ? `they reserve ${bytes(need)} that` : 'their memory'} the other nodes do not have free. Without it, they wait until this node is back.` })
    const bound = moves.filter((m) => m.why === 'bound').map((m) => by.get(m.bodyId)!)
    if (bound.length) out.push({ text: `Accept that ${list(bound)} ${bound.length === 1 ? 'is' : 'are'} off meanwhile: ${bound.length === 1 ? 'it runs' : 'they run'} only here.` })
    out.push({ text: `Empty the node. ${apps.restarts.length ? `${plural(apps.restarts.length, 'app is', 'apps are')} away for a moment while ${apps.restarts.length === 1 ? 'it moves' : 'they move'}.` : ''}`.trim(), command: `kubectl drain ${node} --ignore-daemonsets --delete-emptydir-data` })
    out.push({ text: 'Switch it off, do the work, and switch it on again.' })
    out.push({ text: 'Open it to apps again. Those that moved stay where they are.', command: `kubectl uncordon ${node}` })
    return out
  }
  const nodes = machines.filter((b) => b.kind === 'node'), others = machines.filter((b) => b.kind === 'vm')
  if (nodes.length || others.length) {
    out.push({ text: 'Check that every machine on it has a recent backup.' })
    const workers = nodes.filter((b) => !isControlPlane(b)), planes = nodes.filter(isControlPlane)
    if (workers.length) out.push({ text: `Shut down the workers: ${list(workers)}.` })
    if (planes.length) out.push({ text: `Then the control plane: ${list(planes)}.` })
    if (others.length) out.push({ text: `Then the other machines, those that others need last: ${list([...others].sort((x, y) => users(universe, x) - users(universe, y)))}.` })
    out.push({ text: `Shut down ${source.name}. Start everything again in the opposite order.` })
    return out
  }
  if (apps.stops.length) out.push({ text: `Stop first what writes to it: ${list(apps.stops)}.` })
  if (isolated.length) out.push({ text: `Nothing has to be stopped, but ${plural(isolated.length, 'machine or device is', 'machines and devices are')} out of reach meanwhile. Pick a quiet hour.` })
  if (apps.address.length) out.push({ text: `${plural(apps.address.length, 'app')} cannot be opened meanwhile.` })
  out.push({ text: apps.stops.length ? `Switch off ${source.name}; afterwards, start those apps again.` : `Switch off ${source.name}. What needs it finds it again by itself.` })
  return out
}
const users = (universe: Universe, b: Body) => universe.links.filter((l) => l.to === b.id).length
