import { expect, it } from 'vitest'
import type { Body, Universe } from '../universe.ts'
import { arrange } from './arrange.ts'
import { impactOf, resilience } from './impact.ts'

const body = (id: string, kind: Body['kind'], extra: Partial<Body> = {}): Body => ({ id, systemId: 's', kind, name: id, status: 'healthy', restarts: 0, moons: [], volumes: [], schedules: [], facts: [], ...extra })
const on = (nodeId?: string, memoryBytes?: number) => ({ moons: [{ id: 'm', name: 'm', status: 'healthy' as const, restarts: 0, nodeId, memoryBytes }] })
const lab = (bodies: Body[], links: Universe['links'] = []): Universe => ({ title: 't', mode: 'live', generatedAt: '', sources: [], links, systems: [{ id: 's', name: 's', tagline: '', color: '#fff', bodies }] })
const runs = (from: string, to: string) => ({ from, to, kind: 'runs-on' as const })

it('gives every machine that carries apps a place of its own, with or without Kubernetes', () => {
  const u = lab([body('host', 'device'), body('box', 'vm', { memoryBytes: 100 }), body('spare', 'vm'), body('web', 'app', on('box', 30)), body('blog', 'app', on()), body('off', 'app', { status: 'dormant' })], [runs('box', 'host'), runs('spare', 'host')])
  const { boards, host } = arrange(u)
  expect(host?.id).toBe('host')
  expect(boards.map((b) => [b.id, b.kind, b.tiles.map((t) => t.body.id)])).toEqual([['box', 'node', ['web']], ['vms', 'host', ['spare']], ['elsewhere', 'group', ['blog']], ['idle', 'group', ['off']]])
  expect(boards[0]).toMatchObject({ capacity: 100, used: 30, overhead: 0, inside: true })
})
it('keeps a machine apart from its guests when it also carries apps', () => {
  const { boards } = arrange(lab([body('a', 'device'), body('b', 'device'), body('va', 'vm'), body('vb', 'vm'), body('web', 'app', on('a'))], [runs('va', 'a'), runs('vb', 'b')]))
  expect(boards.map((b) => b.id)).toEqual(['a', 'a#vms', 'b'])
})
it('knows that nothing moves away from a machine that is no node', () => {
  const u = lab([body('box', 'vm'), body('web', 'app', on('box'))])
  expect(impactOf(u, 'box')?.apps.stops.map((b) => b.id)).toEqual(['web'])
  expect(resilience(u).get('web')).toBe('stops')
})
