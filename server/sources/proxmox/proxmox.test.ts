import { expect, it } from 'vitest'
import { mergeMachines } from '../machines.ts'
import { read } from './index.ts'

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
