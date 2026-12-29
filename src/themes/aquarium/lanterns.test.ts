import { expect, it } from 'vitest'
import { demo } from '../../../server/demo.ts'
import { arrange } from '../../../shared/rules/arrange.ts'
import { bottom, layoutBay } from './bay.ts'
import { lanterns, lanternsBehind } from './lanterns.ts'
import { graves, grounds } from './solids.ts'
import { LAMPS } from './water.ts'

const view = arrange(demo())
it('puts every lantern on the sand, where nothing else stands', () => {
  for (const [boards, host, aspect] of [[view.boards, true, 0.5], [view.boards, true, 1.4], [view.boards, true, 3], [[], false, 1.4]] as const) {
    const bay = layoutBay([...boards], host, aspect), at = lanterns(bay), behind = lanternsBehind(bay)
    expect(behind.length).toBeGreaterThan(3); expect(behind.length).toBeLessThanOrEqual(LAMPS)
    expect(at).toHaveLength(LAMPS)
    for (const p of [...at, ...behind]) {
      expect(p.y).toBe(bottom(p.x, p.z, bay.wreck))
      expect(Math.abs(p.x)).toBeLessThan(bay.tank.x)
      expect(p.z).toBeLessThan(bay.tank.front)
      for (const q of [...grounds(bay), ...graves(bay).map((g) => ({ ...g, r: 0.8 }))]) expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeGreaterThan(q.r + 0.9)
    }
  }
})
