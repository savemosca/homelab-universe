import { z } from 'zod'
import { backupOf, gather, outcomes, type Copy, type Task } from './backups.ts'
import { mergeMachines, type Machine } from '../machines.ts'
import { credentials, getJson, id, makeBody, ONE, oneOf, secure, source } from '../source.ts'
import type { Body } from '../../../shared/universe.ts'

/** Only what is used of /cluster/resources, which tells of everything in one answer. */
export interface Resource {
  type: string; node?: string; status?: string; name?: string; vmid?: number; template?: number; tags?: string
  cpu?: number; maxcpu?: number; mem?: number; maxmem?: number; disk?: number; maxdisk?: number; storage?: string; shared?: number; content?: string
}

const nodeId = (name: string) => `pve/${name}`

type Get = <T>(path: string) => Promise<T>
const EVERY = 10 * 60000, KEEP = 40 * 86400, PAGE = 500

type Rights = Record<string, Record<string, unknown>>
/** What is set on a path counts, or else what is set above it. */
export function seesCopies(rights: Rights, storage: string) {
  const may = (path: string, right: string) => right in (rights[path] ?? rights[path.replace(/\/[^/]+$/, '')] ?? rights['/'] ?? {})
  return may(`/storage/${storage}`, 'Datastore.Allocate') || (may(`/storage/${storage}`, 'Datastore.AllocateSpace') && may('/vms', 'VM.Backup') && Object.entries(rights).every(([path, r]) => !path.startsWith('/vms/') || 'VM.Backup' in r))
}

/**
 * What vzdump did, from its own logs, which the role PVEAuditor may read. The copies themselves are only shown to
 * whoever may also start a backup: a token without that right gets an empty list, and the logs have to do.
 */
export function backupReader(get: Get) {
  const known = new Map<string, Map<number, boolean>>()
  let last: { at: number; records: ReturnType<typeof gather>; loose: Set<number>; sure: boolean } | undefined
  return async (all: Resource[], now = Date.now()) => {
    if (last && now - last.at < EVERY) return last
    const nodes = all.flatMap((r) => (r.type === 'node' && r.status === 'online' && r.node ? [r.node] : []))
    const since = Math.floor(now / 1000) - KEEP, on = (n: string) => `/nodes/${encodeURIComponent(n)}`
    const runs = async (n: string) => {
      const all: Task[] = []
      for (let page = 0; page < 20; page++) { const some = await get<Task[]>(`${on(n)}/tasks?typefilter=vzdump&start=${page * PAGE}&limit=${PAGE}&since=${since}`); all.push(...some); if (some.length < PAGE) break }
      return all
    }
    const tasks = (await Promise.all(nodes.map(runs))).flat().filter((t) => t.endtime)
    const there = new Set(tasks.map((t) => t.upid)), left = tasks.filter((t) => !known.has(t.upid))
    for (const upid of known.keys()) if (!there.has(upid)) known.delete(upid)
    // A finished run does not change: each log is read once, and a few at a time.
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let t; (t = left.pop());) { const log = await get<{ t: string }[]>(`${on(t.node)}/tasks/${encodeURIComponent(t.upid)}/log?limit=100000`).catch(() => undefined); if (log) known.set(t.upid, outcomes(log.map((l) => l.t))) }
    }))
    const places = new Map(all.flatMap((r) => (r.type === 'storage' && r.node && r.storage && r.content?.split(',').includes('backup') ? [[r.shared ? r.storage : `${r.node} ${r.storage}`, r] as const] : [])))
    const lists = await Promise.all([...places.values()].map((r) => (r.status === 'available' ? get<Copy[]>(`${on(r.node!)}/storage/${encodeURIComponent(r.storage!)}/content?content=backup`).catch(() => undefined) : undefined)))
    // Proxmox leaves out what a token may not see, without a word. Only if it may see all, no copy means no copy.
    const rights = await get<Rights>('/access/permissions').catch((): Rights => ({}))
    const sure = lists.length > 0 && lists.every((l) => l) && [...places.values()].every((r) => seesCopies(rights, r.storage!)), copies = lists.flatMap((l) => l ?? [])
    const loose = new Set((await get<{ vmid: number }[]>('/cluster/backup-info/not-backed-up')).map((g) => g.vmid))
    return (last = { at: now, loose, sure, records: gather(tasks.flatMap((task) => { const result = known.get(task.upid); return result ? [{ task, result }] : [] }), copies) })
  }
}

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
    /** The backups of Proxmox itself, to a disk or to Proxmox Backup Server. `false` if something else makes them. */
    backups: z.union([z.literal(false), z.strictObject({ maxAgeHours: z.number().positive().default(48) })]).default({ maxAgeHours: 48 }),
    /** `token`, as user@realm!name=secret. */
    ...credentials,
  }).refine(oneOf, ONE),
  systems: ({ system }) => ({ system }),
  open(settings, lab) {
    let signal: AbortSignal
    const system = settings.system ?? lab.place()
    const get: Get = async <T>(path: string) => {
      const { data: { token } } = await lab.secrets(settings, 'token')
      return (await getJson<{ data: T }>('Proxmox', new URL(`/api2/json${path}`, settings.url), { headers: { authorization: `PVEAPIToken=${token}` }, signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) })).data
    }
    const { backups } = settings, saved = backups && backupReader(get)
    return {
      async read(now) {
        signal = now
        const all = await get<Resource[]>('/cluster/resources'), { hosts, machines, stores } = read(all, system)
        // The map is right without them, so a refusal is only a remark.
        const known = saved ? await saved(all).catch(() => undefined) : undefined
        return (draft) => {
          const idOf = (m: Machine) => Number(m.id.slice(3))
          draft.add(hosts)
          const { bodies, links } = mergeMachines(draft.bodies, known && backups ? machines.map((m) => ({ ...m, backup: backupOf(known.records.get(idOf(m)), !known.loose.has(idOf(m)), backups.maxAgeHours, known.sure) })) : machines, { system, of: 'Proxmox' })
          draft.add(bodies)
          draft.link(links)
          if (stores.length) draft.whole.stores = [...draft.whole.stores ?? [], ...stores]
          return !hosts.length ? 'The token sees no host. It needs the role PVEAuditor on /.' : saved && !known ? 'The backups could not be read. The token needs the role PVEAuditor on /.' : undefined
        }
      },
    }
  },
})
