import { expect, it } from 'vitest'
import type { Body, Universe } from '../../shared/universe.ts'
import type { Arrangement } from './arrange.ts'
import { stopsOf, tours } from './tour.ts'

const body = (id: string, status: Body['status'] = 'healthy') => ({ id, name: id, status, moons: [] }) as unknown as Body
const make = (sick = false) => {
  const board = (id: string, used: number, ids: string[]) => ({ id, name: id, capacity: 10, used, tiles: ids.map((b, i) => ({ key: b, body: body(b, sick && b === 'd' ? 'down' : 'healthy'), bytes: 9 - i })) })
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
  expect(go('watch')).toBe('* n2 n1')
  expect(go('watch', true, ['a'])).toBe('* d a')
})
it('has somewhere to go in an empty homelab', () => {
  for (const { id } of tours) expect(stopsOf(id, { boards: [], homes: new Map(), purposes: [] } as unknown as Arrangement, { links: [] } as unknown as Universe, () => false).length).toBeGreaterThanOrEqual(id === 'apps' ? 0 : 1)
})
