import { describe, expect, it } from 'vitest'
import type { Board } from './arrange.ts'
import { layoutSpace, TILT, whereAt } from './space.ts'

const GB = 1024 ** 3
const node = (id: string, gb: number, core = false) => ({ id, name: id, kind: 'node', inside: true, capacity: gb * GB, tiles: [], machine: { id, name: id, kind: 'node', facts: core ? [{ label: 'Roles', value: 'control-plane' }] : [] } }) as unknown as Board

describe('orbits', () => {
  const boards = [node('c1', 8, true), node('c2', 8, true), node('c3', 8, true), node('a', 8), node('b', 8), node('c', 8), node('d', 8), node('gpu', 16)]
  for (const aspect of [0.6, 1.4, 2]) {
    it(`never brings two planets together, at ${aspect}`, () => {
      const list = [...layoutSpace({ boards }, aspect).planets.values()]
      expect(new Set(list.map((p) => p.orbit!.rate)).size).toBe(2)
      let least = Infinity
      for (let t = 0; t < 2000; t += 3) {
        const at = list.map((p) => ({ ...whereAt(p, t), r: p.r }))
        at.forEach((p, i) => at.slice(i + 1).forEach((q) => { least = Math.min(least, Math.hypot(p.x - q.x, (p.z - q.z) * Math.sin(TILT)) - (p.r + q.r) * 1.25) }))
      }
      expect(least).toBeGreaterThan(0.4)
    })
  }
  it('starts where the layout puts them, and moves without jumps', () => {
    for (const p of layoutSpace({ boards }).planets.values()) {
      const s = whereAt(p, 0)
      expect(Math.hypot(s.x - p.x, s.z - p.z)).toBeLessThan(0.3)
      for (let t = 0; t < 900; t++) { const a = whereAt(p, t), b = whereAt(p, t + 1); expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1) }
    }
  })
})
