import { expect, it } from 'vitest'
import type { Tile } from './arrange.ts'
import type { Body } from '../universe.ts'
import { elders, landmarksOf } from './landmarks.ts'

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
it('gives monuments to the oldest apps, not to young ones or those that are switched off', () => {
  const tile = (id: string, createdAt?: string, status = 'healthy') => ({ key: id, pods: [], body: { id, kind: 'app', status, createdAt } }) as unknown as Tile
  const names = (list: Tile[]) => elders(list, now).map((t) => t.key).join('')
  expect(names([tile('a', '2026-03-01T00:00:00Z'), tile('b', '2026-01-01T00:00:00Z'), tile('c', '2025-01-01T00:00:00Z', 'dormant'), tile('d')])).toBe('b')
  expect(names([tile('b', '2026-01-01T00:00:00Z'), tile('a', '2026-01-01T00:00:00Z')])).toBe('a')
  expect(names([tile('a', '2026-06-01T00:00:00Z')])).toBe('')
  const many = (n: number) => names(Array.from({ length: n }, (_, i) => tile(String.fromCharCode(97 + i), `2026-01-${10 + (i % 18)}T00:00:00Z`)))
  expect([many(7).length, many(8), many(26).length]).toEqual([1, 'ab', 4])
})
