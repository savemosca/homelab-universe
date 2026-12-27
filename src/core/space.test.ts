import { describe, expect, it } from 'vitest'
import type { Board } from '../../shared/rules/arrange.ts'
import { detail } from './detail.ts'
import { spaceRoom } from './layout.ts'
import { layoutSpace, TILT, whereAt } from './space.ts'

const GB = 1024 ** 3
const node = (id: string, gb: number, core = false) => ({ id, name: id, kind: 'node', inside: true, capacity: gb * GB, tiles: [], machine: { id, name: id, kind: 'node', facts: core ? [{ label: 'Roles', value: 'control-plane' }] : [] } }) as unknown as Board

describe('orbits', () => {
  const boards = [node('c1', 8, true), node('c2', 8, true), node('c3', 8, true), node('a', 8), node('b', 8), node('c', 8), node('d', 8), node('gpu', 16)]
  for (const aspect of [0.6, 1.4, 2, 3]) {
    it(`never brings two planets together, at ${aspect}`, () => {
      const list = [...layoutSpace({ boards }, aspect).planets.values()]
      expect(new Set(list.map((p) => p.orbit!.rate)).size).toBe(3)
      let least = Infinity
      for (let t = 0; t < 6000; t += 3) {
        const at = list.map((p) => ({ ...whereAt(p, t), r: p.r }))
        at.forEach((p, i) => at.slice(i + 1).forEach((q) => { least = Math.min(least, Math.hypot(p.x - q.x, (p.z - q.z) * Math.sin(TILT)) - (p.r + q.r) * 1.25) }))
      }
      expect(least).toBeGreaterThan(0.4)
    })
  }
  it('spreads the orbits over an ultrawide screen', () => {
    const shape = (aspect: number) => { const { border } = layoutSpace({ boards }, aspect); return border!.a / border!.b }
    expect(shape(3)).toBeGreaterThan(shape(2) * 1.2)
  })
  it('uses fewer orbits on a phone', () => {
    expect(layoutSpace({ boards }, 1, { w: 390, h: 400 }).orbits).toHaveLength(2)
  })
  it('gives every planet a speed of its own, always forwards', () => {
    const list = [...layoutSpace({ boards }).planets.values()]
    const speed = (p: (typeof list)[number], t: number) => { const a = whereAt(p, t), b = whereAt(p, t + 0.5); return Math.hypot(a.x - b.x, a.z - b.z) }
    expect(new Set(list.map((p) => speed(p, 0).toFixed(3))).size).toBe(list.length)
    for (const p of list) for (let t = 0; t < 900; t += 5) expect(speed(p, t)).toBeGreaterThan(0.01)
  })
  it('starts where the layout puts them, and moves without jumps', () => {
    for (const p of layoutSpace({ boards }).planets.values()) {
      const s = whereAt(p, 0)
      expect(Math.hypot(s.x - p.x, s.z - p.z)).toBeLessThan(0.3)
      for (let t = 0; t < 900; t++) { const a = whereAt(p, t), b = whereAt(p, t + 1); expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(2.5) }
    }
  })
})
it('never stretches the orbits upright, and keeps them when the panel of a phone folds', () => {
  const boards = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => node(id, 8))
  for (const aspect of [0.5, 0.6, 1]) for (const o of layoutSpace({ boards }, aspect, { w: 390, h: 600 }).orbits) expect(o.b * Math.sin(TILT) / o.a).toBeLessThan(1.001)
  detail.folded = true
  const down = spaceRoom(390, 780)
  detail.folded = false
  expect(spaceRoom(390, 780)).toEqual(down)
})
