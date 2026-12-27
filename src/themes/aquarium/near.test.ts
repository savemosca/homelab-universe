import { expect, it } from 'vitest'
import { seeded } from '../../../shared/rules/random.ts'
import { Near, REACH, type Ball } from './near.ts'

it('finds everybody within reach, as asking all of them would', () => {
  const r = seeded(7), all = new Map<string, Ball>(Array.from({ length: 300 }, (_, i) => [`${i}`, { r: 1, at: { x: r() * 120 - 60, y: r() * 30 - 6, z: r() * 80 - 40 } }])), near = new Near<Ball>()
  near.sort(all, 1)
  for (const { at: p } of all.values()) {
    const found = new Set<string>()
    near.each(p, (name) => { expect(found.has(name)).toBe(false); found.add(name) })
    for (const [name, { at: q }] of all) if (Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < REACH) expect(found.has(name)).toBe(true)
  }
})
