import { expect, it } from 'vitest'
import type { Body, Link, Universe } from '../../shared/universe.ts'
import { faultsOf } from './cause.ts'
import { impactOf } from './impact.ts'
import { planFor } from './plan.ts'
import { spareReserve, todosOf } from './todo.ts'

const GB = 1024 ** 3
const body = (id: string, extra: Partial<Body> = {}): Body => ({ id, name: id, systemId: 's', kind: 'app', status: 'healthy', restarts: 0, moons: [], volumes: [], schedules: [], facts: [], ...extra })
const on = (node: string, requestBytes = 0, status: Body['status'] = 'healthy') => ({ id: node + requestBytes, name: 'p', nodeId: node, status, restarts: 0, requestBytes, memoryBytes: requestBytes })
const make = (bodies: Body[], links: Link[] = [], extra: Partial<Universe> = {}): Universe => ({ title: 't', generatedAt: '', mode: 'live', links, sources: [], systems: [{ id: 's', name: 's', tagline: '', color: '#fff', bodies }], ...extra })
const needs = (from: string, to: string): Link => ({ from, to, kind: 'depends-on' })
const told = (u: Universe) => faultsOf(u).map((f) => [f.root.id, f.because.map((b) => b.id)])

it('finds where a fault began', () => {
  const sick = { status: 'down' as const }
  expect(told(make([body('db', sick), body('api', sick), body('web', sick), body('other', sick), body('fine')], [needs('web', 'api'), needs('api', 'db'), needs('other', 'fine')]))).toEqual([['db', ['api', 'web']], ['other', []]])
  // Two that need each other, and one that needs them.
  expect(told(make([body('a', sick), body('b', sick), body('c', sick)], [needs('a', 'b'), needs('b', 'a'), needs('c', 'b')]))[0][1]).toHaveLength(2)
  // A bad node explains an app through the copy that is on it, not through a healthy one.
  const nodes = [body('n1', { kind: 'node', ...sick }), body('n2', { kind: 'node' })]
  expect(told(make([...nodes, body('x', { status: 'degraded', moons: [on('n1', 0, 'degraded'), on('n2')] }), body('y', { status: 'degraded', moons: [on('n1'), on('n2', 0, 'degraded')] })]))).toEqual([['n1', ['x']], ['y', []]])
})
it('counts what is reserved and not used, once a few days are known', () => {
  const b = body('a', { createdAt: '2020-01-01T00:00:00Z', peakBytes: 0.4 * GB, moons: [on('n1', GB), on('n2', GB)] })
  expect(spareReserve(b)).toBeCloseTo(GB)
  expect(spareReserve({ ...b, createdAt: new Date().toISOString() })).toBe(0)
  expect(spareReserve({ ...b, peakBytes: undefined })).toBe(0)
})
it('lists what to do, worst first, and nothing for a healthy homelab', () => {
  expect(todosOf(make([body('a')]))).toEqual([])
  const share = { shared: true, source: '//nas.lan/films', capacityBytes: 100, usedBytes: 75, fullInDays: 20 }
  const list = todosOf(make([
    body('gate', { moons: [on('n1'), on('n1')] }), body('web', { via: 'gate', reach: 'internet', risk: { exploited: 1, critical: 0, holes: [{ id: 'CVE-1', pkg: 'p', installed: '1', severity: 'high', exploited: true }] } }),
    body('m1', { kind: 'vm', backup: { at: '2020-01-01T00:00:00Z', failed: false, good: false } }), body('m2', { kind: 'vm' }),
    body('p1', { volumes: [{ name: 'films', ...share }, { name: 'data', shared: false, unsaved: true }] }), body('p2', { volumes: [{ name: 'shows', ...share }] }), body('n1', { kind: 'node' }),
  ], [], { stores: [{ name: 'd', capacityBytes: 100, freeBytes: 2 }, { name: 'e', capacityBytes: 100, freeBytes: 50 }] }))
  expect(list.map((t) => [t.grade, t.id])).toEqual([['now', 'attacked open'], ['now', 'backups'], ['now', 'store d'], ['soon', 'volumes'], ['soon', 'disk nas.lan 100'], ['soon', 'huddle gate'], ['later', 'never saved']])
  expect(list[0].how).toContain('no fix yet')
  expect(list.find((t) => t.id.startsWith('disk'))!.ids).toEqual(['p1', 'p2'])
})
it('plans how to empty a node', () => {
  const node = (id: string, reservedBytes: number) => body(id, { kind: 'node', memoryCapacityBytes: 8 * GB, memoryBytes: GB, reservedBytes })
  const u = make([node('node/n1', 4 * GB), node('node/n2', 7.5 * GB), body('gate', { moons: [on('node/n1'), on('node/n1')] }), body('web', { via: 'gate', moons: [on('node/n2')] }), body('big', { moons: [on('node/n1', 3 * GB)] }), body('tied', { hosts: ['node/n1'], moons: [on('node/n1', 1)] })])
  const steps = planFor(u, impactOf(u, 'node/n1')!)
  expect(steps.map((s) => s.text.split(' ').slice(0, 3).join(' '))).toEqual(['Bring a copy', 'Make room for', 'Accept that tied', 'Empty the node.', 'Switch it off,', 'Open it to'])
  expect(steps[1].text).toContain('3.0 GB')
  expect(steps[3].command).toBe('kubectl drain n1 --ignore-daemonsets --delete-emptydir-data')
})
