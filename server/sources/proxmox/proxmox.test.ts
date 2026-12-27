import { expect, it } from 'vitest'
import { mergeMachines } from '../machines.ts'
import { backupOf, gather, outcomes } from './backups.ts'
import { backupReader, read, seesCopies } from './index.ts'

it('reads hosts, machines, containers and disks from one answer', () => {
  const { hosts, machines, stores } = read([
    { type: 'node', node: 'one', status: 'online', cpu: 0.2, maxcpu: 8, mem: 50, maxmem: 100 }, { type: 'node', node: 'two', status: 'offline', maxmem: 100 },
    { type: 'qemu', vmid: 101, name: 'files', node: 'one', status: 'running', maxcpu: 2, maxmem: 40, tags: 'nas;prod' }, { type: 'lxc', vmid: 102, name: 'dns', node: 'one', status: 'stopped' },
    { type: 'qemu', vmid: 103, name: 'lost', node: 'two', status: 'running' }, { type: 'qemu', vmid: 900, name: 'template', node: 'one', template: 1 },
    { type: 'storage', storage: 'nfs', node: 'one', shared: 1, disk: 10, maxdisk: 100 }, { type: 'storage', storage: 'nfs', node: 'two', shared: 1, disk: 10, maxdisk: 100 }, { type: 'storage', storage: 'local', node: 'one', disk: 1, maxdisk: 10 },
  ], 's')
  expect(hosts.map((h) => [h.id, h.status, h.memoryRatio])).toEqual([['pve/one', 'healthy', 0.5], ['pve/two', 'down', undefined]])
  const { bodies, links } = mergeMachines(hosts, machines, { system: 's', of: 'Proxmox' })
  expect(bodies.map((b) => [b.id, b.name, b.status])).toEqual([['vm/101', 'files', 'healthy'], ['vm/102', 'dns', 'dormant'], ['vm/103', 'lost', 'dormant']])
  expect(bodies[1].facts).toContainEqual({ label: 'Type', value: 'Linux container' })
  expect(links.map((l) => `${l.from} ${l.to}`)).toEqual(['vm/101 pve/one', 'vm/102 pve/one', 'vm/103 pve/two'])
  expect(stores.map((s) => [s.name, s.freeBytes])).toEqual([['nfs', 90], ['local on one', 9]])
})

const log = ['INFO: starting new backup job: vzdump 101 102 103', 'INFO: Starting Backup of VM 101 (qemu)', 'INFO: Finished Backup of VM 101 (00:01:10)', 'INFO: Starting Backup of VM 102 (lxc)', "ERROR: Backup of VM 102 failed - command 'x' failed", 'INFO: Starting Backup of VM 103 (qemu)']
it('takes from a log how each machine came through', () => {
  expect([...outcomes(log)]).toEqual([[101, true], [102, false], [103, false]])
})
it('trusts a copy that is there more than a log, and a broken one not at all', () => {
  const hour = 3600, run = (at: number, result: [number, boolean][]) => ({ task: { upid: `${at}`, node: 'one', starttime: at, endtime: at }, result: new Map(result) })
  const all = gather([run(10 * hour, [[1, true], [2, true], [3, true]]), run(20 * hour, [[1, true], [2, false], [3, true]])], [{ vmid: 3, ctime: 5 * hour }, { vmid: 4, ctime: 20 * hour, verification: { state: 'failed' } }])
  const of = (id: number, planned = true, sure = false) => { const b = backupOf(all.get(id), planned, 12, sure, 21 * hour * 1000); return b && [b.at?.slice(11, 13), b.failed, b.good] }
  expect([1, 2, 3, 4, 5].map((id) => of(id))).toEqual([['20', false, true], ['10', true, false], ['05', false, false], [undefined, false, false], [undefined, false, false]])
  expect(of(5, false)).toBeUndefined()
  // Its only copy was deleted.
  expect(of(1, true, true)).toEqual([undefined, false, false])
})
it('reads each log once, and does without the list of copies', async () => {
  const asked: string[] = [], get = async (path: string) => {
    asked.push(path)
    if (path.includes('/content')) throw new Error('refused')
    return path.includes('/log') ? log.map((t, n) => ({ n, t })) : path.includes('/tasks') ? [{ upid: 'UPID:a', node: 'one', starttime: 1, endtime: 2 }, { upid: 'UPID:b', node: 'one', starttime: 3 }] : [{ vmid: 104 }]
  }
  const reader = backupReader(get as Parameters<typeof backupReader>[0]), all = [{ type: 'node', node: 'one', status: 'online' }, { type: 'storage', node: 'one', storage: 'pbs', status: 'available', content: 'backup' }]
  const { records, loose } = await reader(all, 1e12)
  expect([records.get(101)?.run?.ok, records.get(102)?.run?.ok, loose.has(104)]).toEqual([true, false, true])
  await reader(all, 1e12 + 1000)
  await reader(all, 1e12 + 7e5)
  expect(asked.filter((p) => p.includes('/log'))).toHaveLength(1)
})
it('knows whether a token may see every copy', () => {
  const all = { 'VM.Backup': 1, 'Datastore.AllocateSpace': 1 }
  expect([seesCopies({ '/': { 'VM.Audit': 1 } }, 's'), seesCopies({ '/': all }, 's'), seesCopies({ '/': all, '/storage/s': { 'Datastore.Audit': 1 } }, 's'), seesCopies({ '/': all, '/vms/7': {} }, 's'), seesCopies({}, 's')]).toEqual([false, true, false, false, false])
})
