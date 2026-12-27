import type { Body, Moon, Universe } from '../universe.ts'
import { plural } from './format.ts'
import { isControlPlane, type Impact } from './impact.ts'
import { group as sort, type LensId } from './lens.ts'
import { carriers } from './machines.ts'

/** One app on one machine: an app with copies on two nodes is two tiles. */
export interface Tile {
  /** Stays the same when the app moves, so the block travels instead of being replaced. */
  key: string
  body: Body
  /** Memory used on this machine. */
  bytes: number
  /** Size next to its neighbours where memory says nothing: networks and their devices, by clients. */
  weight?: number
  /** Its group in the chosen lens, and the colour of that. */
  group: string
  color: string
  pods: Moon[]
  /** Moved here by the simulation: goes in the free space, and nothing else shifts. */
  guest?: boolean
}

export interface Board {
  id: string
  name: string
  kind: 'node' | 'host' | 'group' | 'stranded'
  tagline: string
  machine?: Body
  /** Physically inside the host. */
  inside: boolean
  /** Memory, for boards where empty space means free memory. */
  capacity?: number
  used?: number
  /** Memory the simulation brings here. */
  incoming?: number
  /** Memory used by the system and the node agents, drawn as one block. */
  overhead?: number
  agents: Body[]
  tiles: Tile[]
}

export interface Purpose { id: string; name: string; color: string; count: number; bytes: number }

export interface Arrangement {
  boards: Board[]
  host?: Body
  purposes: Purpose[]
  /** The groups of the chosen lens, and body id to group. */
  groups: Purpose[]
  groupOf: Map<string, string>
  /** Body id to the boards that show it. */
  homes: Map<string, string[]>
}

const bytesOf = (pods: Moon[]) => pods.reduce((n, m) => n + (m.memoryBytes ?? 0), 0)

export function arrange(u: Universe, impact?: Impact, lens: LensId = 'purpose'): Arrangement {
  const all = u.systems.flatMap((s) => s.bodies)
  const byId = new Map(all.map((b) => [b.id, b]))
  const sorted = sort(u, lens), mine = new Map(all.map((b) => [b.id, sorted.of(b)]))
  const look = (b: Body) => ({ group: mine.get(b.id)!.id, color: mine.get(b.id)!.color })
  const parent = new Map<string, string>()
  for (const l of u.links) if (l.kind === 'runs-on' && byId.get(l.from)?.kind !== 'app' && byId.has(l.to)) parent.set(l.from, l.to)
  const hosts = [...new Set(parent.values())].map((id) => byId.get(id)!)
  // Only one box can be drawn around the rest.
  const host = hosts.length === 1 ? hosts[0] : undefined
  const whole = (b: Body): Tile => ({ key: `${b.id}#0`, body: b, bytes: b.memoryBytes ?? 0, weight: b.traffic && Math.min(6, 1 + b.traffic.clients / 4), ...look(b), pods: b.moons })

  const nodes = carriers(all)
    .sort((a, b) => Number(isControlPlane(a)) - Number(isControlPlane(b)) || a.id.localeCompare(b.id))
  const isBoard = new Set(nodes.map((n) => n.id))
  const boards: Board[] = nodes.map((n) => {
    const here = all.filter((b) => b.kind === 'app' && b.moons.some((m) => m.nodeId === n.id))
    const tiles = here.filter((b) => !b.perNode).map((b): Tile => {
      const pods = b.moons.filter((m) => m.nodeId === n.id)
      const places = [...new Set(b.moons.map((m) => m.nodeId))].sort()
      return { key: `${b.id}#${places.indexOf(n.id)}`, body: b, bytes: bytesOf(pods), ...look(b), pods }
    })
    const agents = here.filter((b) => b.perNode), sum = tiles.reduce((s, t) => s + t.bytes, 0)
    // Of a virtual machine it is known what it was given, not what it uses: then its apps tell.
    const lent = n.memoryCapacityBytes === undefined || (n.kind !== 'node' && n.memoryRatio === undefined)
    const capacity = n.memoryCapacityBytes ?? n.memoryBytes, used = lent ? Math.min(sum, capacity ?? sum) : n.memoryBytes
    return {
      id: n.id, name: n.name, kind: 'node', machine: n, inside: !!host && parent.get(n.id) === host.id,
      capacity, used, overhead: Math.max(0, (used ?? 0) - sum),
      agents, tiles, tagline: `${plural(tiles.length, 'app')}${agents.length ? ` and ${plural(agents.length, 'node agent')}` : ''}.`,
    }
  })
  for (const h of hosts) {
    const guests = all.filter((b) => parent.get(b.id) === h.id && !isBoard.has(b.id))
    // The host is the star, or the island: its virtual machines are a place on it, not the host itself.
    if ((h === host || isBoard.has(h.id)) && !guests.length) continue
    boards.push({ id: h === host ? 'vms' : isBoard.has(h.id) ? `${h.id}#vms` : h.id, name: host ? 'Virtual machines' : h.name, kind: 'host', machine: h, inside: h === host, agents: [], tiles: guests.map(whole), tagline: `${plural(guests.length, 'virtual machine')} that carr${guests.length === 1 ? 'ies' : 'y'} no apps of the map.` })
  }
  const placed = new Set([...hosts, ...nodes, ...boards.flatMap((b) => [...b.agents, ...b.tiles.map((t) => t.body)])].map((b) => b.id))
  const rest = all.filter((b) => !placed.has(b.id))
  const group = (id: string, name: string, tagline: string, bodies: Body[]) => {
    if (bodies.length) boards.push({ id, name, tagline, kind: 'group', inside: false, agents: [], tiles: bodies.map(whole) })
  }
  group('separate', 'Hardware', host ? `Stays up when ${host.name} stops.` : 'Machines of their own.', rest.filter((b) => b.kind !== 'app' && b.kind !== 'network'))
  group('networks', 'Networks', 'The VLANs everything is plugged into.', rest.filter((b) => b.kind === 'network'))
  group('elsewhere', 'Somewhere', 'They run, or wait for a place, and nobody said where.', rest.filter((b) => b.kind === 'app' && b.moons.length > 0))
  group('idle', 'Not running', 'Scaled to zero, or jobs waiting for their schedule.', rest.filter((b) => b.kind === 'app' && !b.moons.length))

  if (impact?.moves.length) {
    const from = boards.find((b) => b.id === impact.source.id)!
    const stranded: Board = { id: 'stranded', name: 'No room', kind: 'stranded', inside: false, agents: [], tiles: [], tagline: `Apps from ${from.name} that would find no place on the other nodes.` }
    for (const m of impact.moves) {
      const tile = from.tiles.find((t) => t.body.id === m.bodyId)!
      const to = boards.find((b) => b.id === m.to) ?? stranded
      to.tiles.push({ ...tile, guest: true })
      to.incoming = (to.incoming ?? 0) + m.bytes
    }
    const gone = new Set(impact.moves.map((m) => m.bodyId))
    from.tiles = from.tiles.filter((t) => !gone.has(t.body.id))
    if (stranded.tiles.length) boards.push(stranded)
  }

  const homes = new Map<string, string[]>()
  const home = (id: string, board: string) => { const list = homes.get(id); if (!list) homes.set(id, [board]); else if (!list.includes(board)) list.push(board) }
  for (const b of boards) {
    if (b.machine && b.machine !== host) home(b.machine.id, b.id)
    for (const x of [...b.tiles.map((t) => t.body), ...b.agents]) home(x.id, b.id)
  }
  if (host) home(host.id, host.id)
  const tally = (id: string, name: string, color: string, bodies: Body[]): Purpose => ({ id, name, color, count: bodies.filter((b) => b.kind !== 'node').length, bytes: bodies.reduce((n, b) => n + (b.kind === 'app' ? b.memoryBytes ?? 0 : 0), 0) })
  const purposes = u.systems.map((s) => tally(s.id, s.name, s.color, s.bodies)).filter((p) => p.count)
  const groups = lens === 'purpose' ? purposes : sorted.groups.map((g) => tally(g.id, g.name, g.color, all.filter((b) => mine.get(b.id)!.id === g.id))).filter((g) => g.count)
  return { boards, host, purposes, groups, groupOf: new Map([...mine].map(([id, g]) => [id, g.id])), homes }
}
