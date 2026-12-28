import { expect, it } from 'vitest'
import type { Body, Universe } from '../universe.ts'
import type { Arrangement } from './arrange.ts'
import { stopsOf, toursOf } from './tour.ts'

const extra: Record<string, Partial<Body>> = {
  a: { cpuCores: 0.2, createdAt: '2026-01-02T00:00:00Z', url: 'https://a.example/x' },
  c: { cpuCores: 2, createdAt: '2026-03-02T00:00:00Z', volumes: [{ name: 'v', capacityBytes: 5 * 1024 ** 3 }] },
  e: { schedules: [{ name: 'j', cron: '* * * * *', lastSuccess: new Date(Date.now() - 6e5).toISOString() }], volumes: [{ name: 'v', capacityBytes: 9 * 1024 ** 3 }] },
} as unknown as Record<string, Partial<Body>>
const body = (id: string, status: Body['status'] = 'healthy') => ({ id, systemId: id < 'c' ? 'early' : 'late', kind: 'app', name: id, status, moons: [], volumes: [], schedules: [], ...extra[id] }) as unknown as Body
const make = (sick = false) => {
  const board = (id: string, used: number, ids: string[]) => ({ id, name: id, kind: 'node', capacity: 10, used, tiles: ids.map((b, i) => ({ key: b, body: body(b, sick && b === 'd' ? 'down' : 'healthy'), bytes: 9 - i })) })
  const boards = [board('n1', 2, ['a', 'b', 'c', 'x']), board('n2', 8, ['d', 'e'])]
  return { boards, host: body('h'), homes: new Map(boards.flatMap((b) => b.tiles.map((t) => [t.body.id, [b.id]] as const))), purposes: [] } as unknown as Arrangement
}
const links = [['a', 'd'], ['d', 'e'], ['b', 'c'], ['a', 'n1', 'runs-on']].map(([from, to, kind = 'depends-on']) => ({ from, to, kind }))
const go = (mode: Parameters<typeof stopsOf>[0], sick = false, restarted: string[] = []) =>
  stopsOf(mode, make(sick), { links } as unknown as Universe, (id) => restarted.includes(id)).map((s) => s.bodyId ?? s.boardId ?? '*').join(' ')

it('visits what each tour promises', () => {
  expect(go('grand')).toBe('* h n1 a n2 d *')
  expect(go('worlds')).toBe('* h n1 n2')
  expect(go('apps')).toBe('a b c d e')
  expect(go('links')).toBe('d a e b c')
  expect(go('wall')).toBe('* h n1 a b c x * n2 d e')
  expect(go('wall', true)).toBe('* h n1 a b c x d * n2 d e')
  expect(go('watch')).toBe('* n2 n1')
  expect(go('watch', true, ['a'])).toBe('* d a')
})
it('gives every theme as many turns, each with other machines', () => {
  expect(go('themes')).toBe(Array(4).fill('* n1 a n2 d').join(' '))
  const stops = stopsOf('themes', make(true), { links: [] } as unknown as Universe, () => false)
  expect([...new Set(stops.map((s) => s.part))]).toEqual([0, 1, 2, 3])
  // What needs attention comes first, in every one.
  expect(stops.slice(0, 2).map((s) => s.bodyId)).toEqual([undefined, 'd'])
})
it('survives an empty homelab', () => {
  for (const { id } of toursOf([])) expect(stopsOf(id, { boards: [], homes: new Map(), purposes: [] } as unknown as Arrangement, { links: [] } as unknown as Universe, () => false).length).toBeGreaterThanOrEqual(0)
})

it('makes tours of the cluster and of every purpose, with the reason for each stop', () => {
  expect(go('nodes')).toBe('n2 n1')
  expect(go('doors')).toBe('a')
  expect(go('data')).toBe('e c')
  expect(go('jobs')).toBe('e')
  expect(go('busy')).toBe('c a')
  expect(go('new')).toBe('c a')
  expect(go('purpose:early')).toBe('a b')
  const notes = (m: Parameters<typeof stopsOf>[0]) => stopsOf(m, make(), { links } as unknown as Universe, () => false).map((s) => s.note)
  expect([notes('nodes')[0], notes('doors')[0], notes('jobs')[0]]).toEqual(['Worker, 80% full', 'a.example', 'Ran 10 min ago'])
})
