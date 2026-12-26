import { describe, expect, it } from 'vitest'
import { grid, settle } from './territory.ts'
import { worldsFor } from './worlds.ts'

const claims = [['system', 0.2], ['a', 0.1], ['a', 0.05], ['b', 0.15], ['b', 0.02], ['c', 0.08], ['c', 0.004]].map(([group, share], i) => ({ key: `k${i}`, group: group as string, share: share as number }))
const areas = (owner: Int16Array, n: number) => { const out = new Array(n).fill(0); owner.forEach((o, f) => { if (o >= 0) out[o] += grid().size[f] }); return out }

describe('territory', () => {
  it('gives everybody the area they need', () => {
    for (let seed = 0; seed < 6; seed++) areas(settle(claims, [], seed), claims.length).forEach((a, i) => expect(Math.abs(a - claims[i].share)).toBeLessThan(0.004))
  })
  it('lets late ones in without moving anybody', () => {
    const late = [{ key: 'z', group: 'z', share: 0.2 }], before = settle(claims, [], 3), after = settle(claims, late, 3)
    before.forEach((o, f) => { if (o >= 0) expect(after[f]).toBe(o) })
    expect(areas(after, claims.length + 1)[claims.length]).toBeCloseTo(0.2, 1)
  })
  it('settles poles on some planets and leaves them empty on others', () => {
    const polar = Array.from({ length: 12 }, (_, seed) => { const owner = settle(claims, [], seed); return grid().middle.filter((d, f) => d.y > 0.9 && owner[f] >= 0).length })
    expect(Math.max(...polar)).toBeGreaterThan(200)
    expect(Math.min(...polar)).toBeLessThan(300)
  })
  it('makes no two machines alike', () => {
    const boards = Array.from({ length: 7 }, (_, i) => ({ id: `n${i}`, kind: 'node', capacity: 1 }))
    expect(new Set(worldsFor(boards).values()).size).toBe(7)
  })
})
