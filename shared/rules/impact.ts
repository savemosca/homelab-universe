import type { Body, Status, Universe } from '../universe.ts'
import { bytes, plural } from './format.ts'

/**
 * What happens to one body, worst first. `cut`: a machine that goes on, but out of reach. `misses`: it works, without something it calls. `address`: it works, but
 * nobody finds it. `fewer`: other copies go on. `restarts`: it is away for a moment, then runs elsewhere.
 */
export type Effect = 'stops' | 'cut' | 'restarts' | 'fewer' | 'address' | 'misses'
const rank: Effect[] = ['stops', 'cut', 'restarts', 'fewer', 'address', 'misses']
export interface Hit { status: Extract<Status, 'down' | 'degraded'>; effect: Effect; reason: string }

/** One app that has to leave a node; without `to` it finds no place, and `why` says what is in the way. */
export interface Move { bodyId: string; bytes: number; to?: string; why?: 'bound' | 'spread' | 'reserved' | 'full' }

export interface Impact {
  source: Body
  moves: Move[]
  hits: Map<string, Hit>
  /** Every app but the node agents, by what happens to it. */
  apps: Record<Exclude<Effect, 'cut'>, Body[]>
  /** Machines, devices and networks that would be off, and those that would go on out of reach. */
  machines: Body[]
  isolated: Body[]
  /** What the reader should know beyond the counts, most important first. */
  notes: string[]
}

export const isControlPlane = (b: Body) => b.kind === 'node' && b.facts.some((f) => f.label === 'Roles' && f.value.includes('control-plane'))
const isNode = (b: Body) => b.kind === 'node'
const unused = (b: Body) => Math.max(0, (b.memoryCapacityBytes ?? 0) - (b.memoryBytes ?? 0))
const unreserved = (b: Body) => Math.max(0, (b.memoryCapacityBytes ?? 0) - (b.reservedBytes ?? 0))
/** Nothing is lost when these stop: they are off, or broken already. */
const off = (b: Body) => b.status === 'dormant' || b.status === 'down'

/**
 * What would happen if one body stopped, and how far it would spread.
 * It follows: what runs on what, where an app may restart, where the data is, declared dependencies, addresses.
 */
export function impactOf(universe: Universe, id: string): Impact | undefined {
  const bodies = new Map(universe.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const)))
  const source = bodies.get(id)
  if (!source) return
  const hits = new Map<string, Hit>([[id, { status: 'down', effect: 'stops', reason: 'Stopped in this simulation.' }]])
  const down = (key: string) => hits.get(key)?.effect === 'stops'
  const cut = (key: string) => hits.get(key)?.effect === 'cut'
  let grew = false
  const hit = (b: Body, effect: Effect, reason: string) => {
    const known = hits.get(b.id)
    if (off(b) || (known && rank.indexOf(known.effect) <= rank.indexOf(effect))) return
    hits.set(b.id, { status: effect === 'stops' ? 'down' : 'degraded', effect, reason })
    grew = true
  }
  // First where its apps go: what depends on one that finds a place only waits for it.
  const moves = relocate(source, bodies)
  for (const m of moves) {
    const b = bodies.get(m.bodyId)!, others = copiesLeft(b, (n) => n === id)
    if (others) hit(b, 'fewer', m.to ? `One copy would restart on ${bodies.get(m.to)!.name}; ${others} ${others === 1 ? 'keeps' : 'keep'} running.` : `It keeps running on another node, but this copy finds no place.`)
    else if (m.to) hit(b, 'restarts', `It would restart on ${bodies.get(m.to)!.name}.`)
    else hit(b, 'stops', m.why === 'bound' ? `Its rules let it run only on ${source.name}.` : m.why === 'spread' ? 'Every other node that may run it has a copy already.' : m.why === 'reserved' ? 'The other nodes have promised their memory to other apps.' : 'No other node has enough free memory for it.')
  }
  const moved = new Set(moves.map((m) => m.bodyId))
  do {
    grew = false
    for (const l of universe.links) {
      const from = bodies.get(l.from), to = bodies.get(l.to)
      if (!from || !to) continue
      // A cable that leads nowhere stops no machine: it goes on alone.
      if (l.label === 'Uplink') { if (down(to.id) || cut(to.id)) hit(from, 'cut', `It goes on, but is connected through ${to.name}.`); continue }
      if (l.kind === 'runs-on' && from.kind !== 'app' && cut(to.id)) hit(from, 'cut', `It goes on, but ${to.name} is cut off.`)
      if (!down(to.id)) {
        if (l.kind === 'depends-on' && !l.found && hits.get(to.id)?.effect === 'restarts') hit(from, 'misses', `It waits while ${to.name} restarts.`)
        continue
      }
      if (l.kind === 'runs-on' && from.kind !== 'app') hit(from, 'stops', `It runs on ${to.name}.`)
      // It calls the other, but nobody said that it cannot do without.
      if (l.found) hit(from, 'misses', `It calls ${to.name}.`)
      else if (l.kind === 'depends-on') hit(from, 'stops', l.label === 'Storage' ? `Its data is on ${to.name}.` : `It depends on ${to.name}.`)
    }
    for (const b of bodies.values()) {
      if (b.via && down(b.via)) hit(b, 'address', `It works, but its address goes through ${bodies.get(b.via)!.name}.`)
      const alive = b.moons.filter((m) => m.nodeId && m.status === 'healthy')
      if (alive.length && alive.every((m) => cut(m.nodeId!))) hit(b, 'address', `It goes on, but ${bodies.get(alive[0].nodeId!)!.name} is cut off.`)
      const lost = b.moons.filter((m) => m.nodeId && down(m.nodeId))
      if (!lost.length || (moved.has(b.id) && lost.every((m) => m.nodeId === id))) continue
      const left = copiesLeft(b, down)
      if (left) hit(b, 'fewer', `${left} of ${b.moons.length} copies are left.`)
      else hit(b, 'stops', lost.length === 1 ? `Its only copy runs on ${bodies.get(lost[0].nodeId!)?.name}.` : `All ${lost.length} copies are on machines that stop.`)
    }
  } while (grew)
  const apps: Impact['apps'] = { stops: [], restarts: [], fewer: [], address: [], misses: [] }, machines: Body[] = [], isolated: Body[] = []
  for (const [key, h] of hits) {
    const b = bodies.get(key)!
    if (key === id || b.perNode) continue
    if (b.kind === 'app') { if (h.effect !== 'cut') apps[h.effect].push(b) } else if (h.effect === 'stops') machines.push(b)
    else if (h.effect === 'cut') isolated.push(b)
  }
  return { source, hits, moves, apps, machines, isolated, notes: notes(universe, source, bodies, down, moves) }
}

const copiesLeft = (b: Body, lost: (nodeId: string) => boolean) => b.moons.filter((m) => m.nodeId && !lost(m.nodeId) && m.status === 'healthy').length

/** Nothing restarts without the majority of the control plane. */
const steered = (source: Body, bodies: Map<string, Body>) => {
  const planes = [...bodies.values()].filter(isControlPlane)
  return !planes.length || planes.filter((n) => n.id !== source.id && !off(n)).length > planes.length / 2
}

/**
 * Where the apps of a lost node could go: biggest first, each to the node with the most room. An app goes only
 * where it is allowed to, and needs memory that is neither reserved, as Kubernetes demands, nor in use.
 */
function relocate(source: Body, bodies: Map<string, Body>): Move[] {
  if (!isNode(source) || !steered(source, bodies)) return []
  const nodes = [...bodies.values()].filter((b) => isNode(b) && b.id !== source.id && b.status !== 'down' && b.memoryCapacityBytes)
  const room = new Map(nodes.map((b) => [b.id, { use: b.memoryCapacityBytes! - (b.memoryBytes ?? 0), ask: b.reservedBytes === undefined ? Infinity : b.memoryCapacityBytes! - b.reservedBytes }]))
  const usual = nodes.filter((b) => !b.tainted).map((b) => b.id)
  return [...bodies.values()].filter((b) => b.kind === 'app' && !b.perNode && b.moons.some((m) => m.nodeId === source.id))
    .map((b) => {
      const here = b.moons.filter((m) => m.nodeId === source.id), sum = (of: (m: Body['moons'][number]) => number | undefined) => here.reduce((n, m) => n + (of(m) ?? 0), 0)
      return { b, bytes: sum((m) => m.memoryBytes), ask: sum((m) => m.requestBytes) }
    })
    .sort((x, y) => Math.max(y.bytes, y.ask) - Math.max(x.bytes, x.ask) || x.b.id.localeCompare(y.b.id))
    .map(({ b, bytes, ask }): Move => {
      const move = { bodyId: b.id, bytes }
      const legal = (b.hosts ?? usual).filter((n) => room.has(n)), allowed = legal.filter((n) => !(b.spread && b.moons.some((m) => m.nodeId === n)))
      if (!allowed.length) return { ...move, why: legal.length ? 'spread' : 'bound' }
      const fits = allowed.filter((n) => room.get(n)!.use >= bytes)
      const to = fits.filter((n) => room.get(n)!.ask >= ask).sort((p, q) => Math.min(room.get(q)!.use, room.get(q)!.ask) - Math.min(room.get(p)!.use, room.get(p)!.ask))[0]
      if (!to) return { ...move, why: fits.length ? 'reserved' : 'full' }
      const r = room.get(to)!
      r.use -= bytes; r.ask -= ask
      return { ...move, to }
    })
}

/** What becomes of each app if the machine it runs on stops, worst case over its machines. */
export function resilience(universe: Universe): Map<string, 'stays' | 'moves' | 'stops'> {
  const bodies = new Map(universe.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const))), out = new Map<string, 'stays' | 'moves' | 'stops'>()
  for (const b of bodies.values()) if (b.kind === 'app' && !b.perNode && new Set(b.moons.flatMap((m) => (m.nodeId && m.status === 'healthy' ? [m.nodeId] : []))).size > 1) out.set(b.id, 'stays')
  // Nothing moves an app away from a machine that is no node of a cluster.
  for (const b of bodies.values()) if (b.kind === 'app' && !out.has(b.id) && b.moons.some((m) => m.nodeId && bodies.get(m.nodeId) && !isNode(bodies.get(m.nodeId)!))) out.set(b.id, 'stops')
  for (const n of bodies.values()) if (isNode(n)) {
    const moves = new Map(relocate(n, bodies).map((m) => [m.bodyId, m]))
    for (const b of bodies.values()) if (b.kind === 'app' && !b.perNode && !out.has(b.id) && b.moons.some((m) => m.nodeId === n.id)) out.set(b.id, moves.get(b.id)?.to ? 'moves' : 'stops')
  }
  return out
}

function notes(universe: Universe, source: Body, bodies: Map<string, Body>, down: (id: string) => boolean, moves: Move[]): string[] {
  const out: string[] = []
  const nodes = [...bodies.values()].filter(isNode)
  const machines = universe.links.filter((l) => l.kind === 'runs-on' && l.to === source.id).flatMap((l) => bodies.get(l.from) ?? []).filter((b) => b.kind !== 'app' && !off(b)).length
  if (machines) out.push(`${plural(machines, 'virtual machine')} would go off with it.`)
  const planes = nodes.filter(isControlPlane)
  const left = planes.filter((n) => !down(n.id) && !off(n)).length
  if (planes.some((n) => down(n.id))) {
    out.push(left > planes.length / 2
      ? `The Kubernetes control plane keeps working with ${left} of ${planes.length} nodes, but cannot lose another.`
      : 'The Kubernetes control plane stops, so nothing can be restarted.')
  }
  // The end of every uplink: behind it are the internet and the other networks.
  const uplinks = universe.links.filter((l) => l.label === 'Uplink')
  if (uplinks.some((l) => l.to === source.id) && !uplinks.some((l) => l.from === source.id)) out.push('Everything goes on running, but other networks and the internet no longer reach them.')
  const homeless = moves.filter((m) => !m.to)
  if (homeless.some((m) => m.why === 'reserved' || m.why === 'full')) {
    const others = nodes.filter((n) => !n.tainted && n.id !== source.id && !off(n)), sum = (of: (b: Body) => number) => bytes(others.reduce((n, b) => n + of(b), 0))
    out.push(others.every((b) => b.reservedBytes !== undefined)
      ? `The other ordinary workers have ${sum(unused)} not in use, but only ${sum(unreserved)} not reserved. Kubernetes goes by what apps reserve.`
      : `The other ordinary workers have ${sum(unused)} free.`)
  }
  const bound = homeless.filter((m) => m.why === 'bound').length
  if (bound) out.push(`${plural(bound, 'app')} ${bound === 1 ? 'is' : 'are'} tied to this node by ${bound === 1 ? 'its' : 'their'} own rules, so room elsewhere would not help.`)
  return out
}
