import { z } from 'zod'
import { mergeMachines, type Machine } from '../machines.ts'
import { credentials, getJson, id, makeBody, ONE, oneOf, secure, source } from '../source.ts'
import type { Body } from '../../../shared/universe.ts'

/** Only what is used of /cluster/resources, which tells of everything in one answer. */
export interface Resource {
  type: string; node?: string; status?: string; name?: string; vmid?: number; template?: number; tags?: string
  cpu?: number; maxcpu?: number; mem?: number; maxmem?: number; disk?: number; maxdisk?: number; storage?: string; shared?: number
}

const nodeId = (name: string) => `pve/${name}`

export function read(all: Resource[], system: string) {
  const online = new Set(all.flatMap((r) => (r.type === 'node' && r.status === 'online' ? [r.node] : [])))
  const hosts = all.filter((r) => r.type === 'node' && r.node).map((r): Body => {
    const on = r.status === 'online'
    return makeBody({
      id: nodeId(r.node!), systemId: system, kind: 'device', name: r.node!, description: 'Proxmox VE host.', status: on ? 'healthy' : 'down', statusReason: on ? undefined : 'Proxmox has lost contact with it.',
      memoryCapacityBytes: r.maxmem, ...on && { memoryBytes: r.mem, cpuRatio: r.cpu, memoryRatio: r.mem !== undefined && r.maxmem ? r.mem / r.maxmem : undefined },
      facts: r.maxcpu ? [{ label: 'CPU threads', value: String(r.maxcpu) }] : [],
    })
  })
  const machines = all.filter((r) => (r.type === 'qemu' || r.type === 'lxc') && r.vmid && !r.template).map((r): Machine => ({
    id: `vm/${r.vmid}`, name: r.name || String(r.vmid), on: r.status === 'running' && online.has(r.node), cores: r.maxcpu, memoryBytes: r.maxmem, runsOn: r.node && nodeId(r.node),
    facts: { Type: r.type === 'lxc' ? 'Linux container' : undefined, 'VM ID': String(r.vmid), Tags: r.tags?.split(/[;,]/).filter(Boolean).join(', ') },
  }))
  // A shared store is told of once by every host.
  const stores = new Map(all.filter((r) => r.type === 'storage' && r.maxdisk && r.disk !== undefined).map((r) => [r.shared ? r.storage! : `${r.storage} on ${r.node}`, { name: r.shared ? r.storage! : `${r.storage} on ${r.node}`, capacityBytes: r.maxdisk!, freeBytes: Math.max(0, r.maxdisk! - r.disk!) }]))
  return { hosts, machines, stores: [...stores.values()] }
}

export default source({
  id: 'proxmox', name: 'Proxmox', order: 20,
  schema: z.strictObject({
    url: secure, system: id.optional(),
    /** `token`, as user@realm!name=secret. */
    ...credentials,
  }).refine(oneOf, ONE),
  systems: ({ system }) => ({ system }),
  open: (settings, lab) => ({
    async read(signal) {
      const { data: { token } } = await lab.secrets(settings, 'token')
      const { data } = await getJson<{ data: Resource[] }>('Proxmox', new URL('/api2/json/cluster/resources', settings.url), { headers: { authorization: `PVEAPIToken=${token}` }, signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]) })
      const system = settings.system ?? lab.config.systems[0].id, { hosts, machines, stores } = read(data, system)
      return (draft) => {
        draft.add(hosts)
        const { bodies, links } = mergeMachines(draft.bodies, machines, { system, of: 'Proxmox' })
        draft.add(bodies)
        draft.link(links)
        if (stores.length) draft.whole.stores = [...draft.whole.stores ?? [], ...stores]
        return hosts.length ? undefined : 'The token sees no host. It needs the role PVEAuditor on /.'
      }
    },
  }),
})
