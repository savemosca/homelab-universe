import type { Body, Status, Universe } from '../../shared/universe.ts'

export interface Hit { status: Extract<Status, 'down' | 'degraded'>; reason: string }

/** One app that has to leave a node; `to` is missing when no worker has room. */
export interface Move { bodyId: string; bytes: number; to?: string }

export interface Impact {
  source: Body
  moves: Move[]
  hits: Map<string, Hit>
  /** Apps with nothing left running, and apps that move or keep some copies. */
  stopped: Body[]
  reduced: Body[]
  /** What the reader should know beyond the counts, most important first. */
  notes: string[]
}

export const isControlPlane = (b: Body) => b.kind === 'node' && b.facts.some((f) => f.label === 'Roles' && f.value.includes('control-plane'))

/**
 * What would stop if one body stopped, before anything is moved or restarted.
 * It follows three facts: what runs on what, where the data is, declared dependencies.
 */
export function impactOf(universe: Universe, id: string): Impact | undefined {
  const bodies = new Map(universe.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const)))
  const source = bodies.get(id)
  if (!source) return
  const hits = new Map<string, Hit>([[id, { status: 'down', reason: 'Stopped in this simulation.' }]])
  const down = (key: string) => hits.get(key)?.status === 'down'
  const asleep = (b: Body) => b.status === 'dormant'
  for (let grew = true; grew;) {
    grew = false
    const hit = (b: Body, h: Hit) => {
      if (down(b.id) || (hits.has(b.id) && h.status === 'degraded') || asleep(b)) return
      hits.set(b.id, h)
      grew = true
    }
    for (const l of universe.links) {
      const from = bodies.get(l.from), to = bodies.get(l.to)
      if (!from || !to || !down(to.id)) continue
      if (l.kind === 'runs-on' && from.kind !== 'app') hit(from, { status: 'down', reason: `It runs on ${to.name}.` })
      // It calls the other, but nobody said that it cannot do without.
      if (l.found) hit(from, { status: 'degraded', reason: `It calls ${to.name}.` })
      else if (l.kind === 'depends-on') hit(from, { status: 'down', reason: l.label === 'Storage' ? `Its data is on ${to.name}.` : l.label === 'Uplink' ? `It is connected through ${to.name}.` : `It depends on ${to.name}.` })
    }
    for (const b of bodies.values()) {
      const lost = b.moons.filter((m) => m.nodeId && down(m.nodeId))
      if (!lost.length) continue
      const where = bodies.get(lost[0].nodeId!)?.name
      if (lost.length === b.moons.length) hit(b, { status: 'down', reason: lost.length === 1 ? `Its only copy runs on ${where}.` : `All ${lost.length} copies are on machines that stop.` })
      else hit(b, { status: 'degraded', reason: `${b.moons.length - lost.length} of ${b.moons.length} copies are left.` })
    }
  }
  const moves = relocate(source, bodies)
  for (const m of moves) {
    hits.set(m.bodyId, m.to
      ? { status: 'degraded', reason: `Would restart on ${bodies.get(m.to)!.name}.` }
      : bodies.get(m.bodyId)!.moons.some((p) => p.nodeId !== source.id && p.status === 'healthy')
        ? { status: 'degraded', reason: 'Keeps running on another node, but this copy has no room.' }
        : { status: 'down', reason: 'No other worker has enough free memory for it.' })
  }
  const apps = [...hits].flatMap(([key, h]) => { const b = bodies.get(key)!; return key !== id && b.kind === 'app' && !b.perNode ? [{ b, h }] : [] })
  return {
    source, hits, moves, notes: notes(universe, source, bodies, down),
    stopped: apps.filter((a) => a.h.status === 'down').map((a) => a.b),
    reduced: apps.filter((a) => a.h.status === 'degraded').map((a) => a.b),
  }
}

/**
 * Where the apps of a lost worker could go: biggest first, each to the worker with
 * the most free memory. Kubernetes decides on requests, so this is an estimate.
 */
function relocate(source: Body, bodies: Map<string, Body>): Move[] {
  if (source.kind !== 'node' || isControlPlane(source)) return []
  const free = new Map([...bodies.values()]
    .filter((b) => b.kind === 'node' && b.id !== source.id && !b.tainted && b.status !== 'down' && b.memoryCapacityBytes)
    .map((b) => [b.id, b.memoryCapacityBytes! - (b.memoryBytes ?? 0)]))
  return [...bodies.values()]
    .filter((b) => b.kind === 'app' && !b.perNode && b.moons.some((m) => m.nodeId === source.id))
    .map((b) => ({ bodyId: b.id, bytes: b.moons.reduce((n, m) => n + (m.nodeId === source.id ? m.memoryBytes ?? 0 : 0), 0) }))
    .sort((a, b) => b.bytes - a.bytes || a.bodyId.localeCompare(b.bodyId))
    .map((m) => {
      const [to, room] = [...free].sort((a, b) => b[1] - a[1])[0] ?? []
      if (!to || room! < m.bytes) return m
      free.set(to, room! - m.bytes)
      return { ...m, to }
    })
}

const gb = (n: number) => `${(n / 1024 ** 3).toFixed(1)} GB`

function notes(universe: Universe, source: Body, bodies: Map<string, Body>, down: (id: string) => boolean): string[] {
  const out: string[] = []
  const nodes = [...bodies.values()].filter((b) => b.kind === 'node')
  const planes = nodes.filter(isControlPlane)
  const left = planes.filter((n) => !down(n.id)).length
  if (left < planes.length) {
    out.push(left > planes.length / 2
      ? `The Kubernetes control plane keeps working with ${left} of ${planes.length} nodes, but cannot lose another.`
      : 'The Kubernetes control plane stops, so nothing can be restarted.')
  }
  if (source.kind === 'node' && !isControlPlane(source)) {
    const free = nodes.filter((n) => !n.tainted && !down(n.id)).reduce((n, b) => n + Math.max(0, (b.memoryCapacityBytes ?? 0) - (b.memoryBytes ?? 0)), 0)
    const needed = [...bodies.values()].filter((b) => !b.perNode).flatMap((b) => b.moons).reduce((n, m) => n + (m.nodeId === source.id ? m.memoryBytes ?? 0 : 0), 0)
    out.push(`Its apps use ${gb(needed)}; the other workers have ${gb(free)} free.`)
    for (const n of nodes.filter((n) => n.tainted && !isControlPlane(n) && n.id !== source.id && !down(n.id))) {
      out.push(`${n.name} has ${gb((n.memoryCapacityBytes ?? 0) - (n.memoryBytes ?? 0))} free too, but is reserved by a taint.`)
    }
  }
  const machines = universe.links.filter((l) => l.kind === 'runs-on' && l.to === source.id && bodies.get(l.from)?.kind !== 'app').length
  if (machines) out.unshift(`${machines} machines run on it.`)
  return out
}
