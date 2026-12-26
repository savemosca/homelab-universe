import { expect, it } from 'vitest'
import type { Tile } from '../../core/arrange.ts'
import type { Body } from '../../../shared/universe.ts'
import { landmarksOf } from './landmarks.ts'

const now = Date.parse('2026-06-10T00:00:00Z')
const kinds = (extra: Partial<Body>) => landmarksOf({ key: 'k', group: 's', bytes: 1, color: '#fff', pods: [], body: { id: 'n/app', name: 'App', systemId: 's', kind: 'app', status: 'healthy', restarts: 0, moons: [], volumes: [], schedules: [], facts: [], ...extra } } as Tile, now).map((s) => s.kind)

it('builds what the app is', () => {
  expect(kinds({})).toEqual([])
  expect(kinds({ url: 'https://a.example', volumes: [{ name: 'v', shared: false }] })).toEqual(['lighthouse', 'silo'])
  expect(kinds({ id: 'n/shop-postgres' })).toEqual(['database'])
  expect(kinds({ schedules: [{ name: 'j', cron: '0 1 * * *', suspended: true }] })).toEqual([])
  expect(kinds({ createdAt: '2026-06-08T00:00:00Z' })).toEqual(['crane'])
  expect(kinds({ createdAt: '2026-01-08T00:00:00Z', status: 'dormant', url: 'https://a.example' })).toEqual([])
})
