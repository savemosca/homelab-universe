import { expect, it } from 'vitest'
import type { Body, Universe } from '../../shared/universe.ts'
import { beats, working } from './pulse.ts'

const app = (extra: Partial<Body>): Body => ({ id: 'a', name: 'a', systemId: 's', kind: 'app', status: 'healthy', restarts: 0, moons: [], volumes: [], schedules: [], facts: [], ...extra })
const make = (b: Body): Universe => ({ title: 't', generatedAt: '', mode: 'live', links: [], sources: [], systems: [{ id: 's', name: 's', tagline: '', color: '#fff', bodies: [b] }] })
const job = (lastSuccess: string) => ({ schedules: [{ name: 'j', cron: '5 * * * *', suspended: false, lastSuccess }] })

it('tells work that happened from readings that waver', () => {
  const kinds = (a: Partial<Body>, b: Partial<Body>) => beats(make(app(a)), make(app(b))).map((x) => x.kind)
  expect(kinds(job('2026-01-01T05:00:00Z'), job('2026-01-01T06:00:00Z'))).toEqual(['job'])
  expect(kinds(job('2026-01-01T05:00:00Z'), job('2026-01-01T05:00:00Z'))).toEqual([])
  expect(kinds({ cpuCores: 0.1 }, { cpuCores: 0.6 })).toEqual(['burst'])
  expect(kinds({ cpuCores: 0.001 }, { cpuCores: 0.02 })).toEqual([])
  expect(kinds({ cpuCores: 0.5 }, { cpuCores: 0.7 })).toEqual([])
})
it('knows a windmill that has just been at work', () => {
  const now = Date.parse('2026-01-01T06:05:00Z')
  expect(working(app(job('2026-01-01T06:00:00Z')), now)).toBe(true)
  expect(working(app(job('2026-01-01T05:00:00Z')), now)).toBe(false)
})
