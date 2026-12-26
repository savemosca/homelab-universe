import { describe, expect, it } from 'vitest'
import type { Body, Link, Moon, Universe } from '../../shared/universe.ts'
import { arrange } from './arrange.ts'
import { impactOf } from './impact.ts'
import { layoutUniverse } from './layout.ts'

const GB = 1024 ** 3
const body = (id: string, kind: Body['kind'], extra: Partial<Body> = {}): Body => ({
  id, systemId: 's', kind, name: id, status: 'healthy', restarts: 0, moons: [], volumes: [], schedules: [], facts: [], ...extra,
})
const on = (...nodes: string[]): Moon[] => nodes.map((n, i) => ({ id: `${n}${i}`, name: n, status: 'healthy', nodeId: n, restarts: 0, memoryBytes: 2 * GB }))
const worker = (id: string, used: number) => body(id, 'node', { memoryBytes: used * GB, memoryCapacityBytes: 8 * GB, memoryRatio: used / 8 })
const links: Link[] = [
  ...['w1', 'w2', 'files'].map((from) => ({ from, to: 'host', kind: 'runs-on' as const })),
  { from: 'films', to: 'files', kind: 'depends-on', label: 'Storage' },
  { from: 'single', to: 'w1', kind: 'runs-on' },
]
const make = (freeOnW2: number): Universe => ({
  title: '', mode: 'demo', generatedAt: '', sources: [], links,
  systems: [{ id: 's', name: '', tagline: '', color: '#fff', bodies: [
    worker('w1', 6), worker('w2', 8 - freeOnW2), body('host', 'device'), body('files', 'vm'), body('nas', 'device'),
    body('single', 'app', { moons: on('w1') }), body('pair', 'app', { moons: on('w1', 'w2') }), body('films', 'app', { moons: on('w2') }),
    body('agent', 'app', { perNode: true, moons: on('w1', 'w2') }), body('off', 'app', { status: 'dormant' }),
  ] }],
})
const names = (list: Body[]) => list.map((b) => b.id).sort()

describe('impactOf', () => {
  it('separates apps that stop from apps that keep a copy', () => {
    const i = impactOf(make(6), 'w1')!
    expect(names(i.stopped)).toEqual(['single'])
    expect(names(i.reduced)).toEqual(['pair'])
  })
  it('says whether the other workers have room', () => {
    expect(impactOf(make(6), 'w1')!.notes.join()).toMatch(/can restart them elsewhere.*6\.0 GB free/)
    expect(impactOf(make(1), 'w1')!.notes.join()).toMatch(/would not fit.*1\.0 GB free/)
  })
  it('follows storage', () => {
    const i = impactOf(make(6), 'files')!
    expect(names(i.stopped)).toEqual(['films'])
    expect(i.hits.get('films')!.reason).toBe('Its data is on files.')
  })
  it('takes everything inside the host down, and nothing outside it', () => {
    const i = impactOf(make(6), 'host')!
    expect(names(i.stopped)).toEqual(['films', 'pair', 'single'])
    expect(i.hits.has('nas')).toBe(false)
    expect(i.hits.has('off')).toBe(false)
  })
})

describe('arrange by machine', () => {
  const view = arrange(make(6), 'where')
  it('shows an app at every node it runs on, and agents at none', () => {
    expect(view.homes.get('pair')).toEqual(['w1', 'w2'])
    expect(view.homes.has('agent')).toBe(false)
  })
  it('places every other body', () => {
    for (const b of make(6).systems[0].bodies) if (!b.perNode) expect(view.homes.has(b.id), b.id).toBe(true)
  })
  it('draws the host around its machines only', () => {
    expect(view.host?.id).toBe('host')
    const { boundary, systems } = layoutUniverse(view.groups)
    for (const g of view.groups) {
      const s = systems.get(g.id)!
      const d = Math.hypot(s.position[0] - boundary!.position[0], s.position[2] - boundary!.position[2])
      if (g.inside) expect(d + s.radius).toBeLessThanOrEqual(boundary!.radius)
      else expect(d).toBeGreaterThan(boundary!.radius + s.radius)
    }
  })
})
