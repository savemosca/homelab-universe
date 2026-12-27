import type { Body, Link } from '../../shared/universe.ts'
import { makeBody } from './source.ts'

/** A virtual machine or container as a hypervisor knows it. */
export interface Machine { id: string; name: string; on: boolean; cores?: number; memoryBytes?: number; /** Body ID of the machine under it. */ runsOn?: string; facts?: Record<string, string | undefined>; backup?: Body['backup'] }

/**
 * Adds the machines of a hypervisor to the ones written in the config. A machine already on the map (its `VM` fact,
 * name or ID) is completed; a Kubernetes node is left to Kubernetes, and only told what it runs on.
 */
export function mergeMachines(bodies: Body[], machines: Machine[], { system, of }: { system: string; of: string }): { bodies: Body[]; links: Link[] } {
  const added: Body[] = [], links: Link[] = [], known = new Map<string, Body>()
  for (const b of bodies) if (b.kind === 'vm' || b.kind === 'node') for (const key of [b.facts.find((f) => f.label === 'VM')?.value, b.name, b.id.replace(/^node\//, '')]) if (key) known.set(key.toLowerCase(), b)
  for (const m of machines) {
    const facts = Object.entries(m.facts ?? {}).flatMap(([label, value]) => (value ? [{ label, value }] : [])), off = `Powered off in ${of}.`
    const old = known.get(m.name.toLowerCase()), id = old?.id ?? m.id
    if (m.runsOn && m.runsOn !== id) links.push({ from: id, to: m.runsOn, kind: 'runs-on' })
    if (!old) added.push(makeBody({ id, systemId: system, kind: 'vm', name: m.name, status: m.on ? 'healthy' : 'dormant', statusReason: m.on ? undefined : off, memoryBytes: m.memoryBytes, cpuCores: m.cores, facts, backup: m.backup }))
    if (!old || old.kind === 'node') continue
    old.memoryBytes = m.memoryBytes ?? old.memoryBytes
    old.cpuCores = m.cores ?? old.cpuCores
    old.backup = m.backup ?? old.backup
    for (const f of facts) if (!old.facts.some((o) => o.label === f.label)) old.facts.push(f)
    if (!m.on) { old.status = 'dormant'; old.statusReason = off } else if (old.status === 'unknown') old.status = 'healthy'
  }
  return { bodies: added, links }
}
