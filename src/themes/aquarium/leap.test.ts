import { expect, it } from 'vitest'
import { BACK, DROPS, drop, LASTS, leap, OUT, pause } from './leap.ts'

it('comes out of the water once, and is back in it before it is gone', () => {
  expect(leap(0).up).toBeLessThan(-5)
  expect(leap(OUT).up).toBeCloseTo(0); expect(leap(BACK).up).toBeCloseTo(0)
  expect(leap((OUT + BACK) / 2).up).toBeGreaterThan(2)
  expect(leap(LASTS).up).toBeLessThan(-5); expect(leap(LASTS).size).toBeCloseTo(0)
})
it('points up on its way out and down on its way back', () => { expect(leap(OUT).pitch).toBeGreaterThan(0.3); expect(leap(BACK).pitch).toBeCloseTo(-leap(OUT).pitch) })
it('throws up spray only where it breaks the surface', () => {
  const seen = (t: number) => Array.from({ length: DROPS }, (_, i) => drop(i, t)).filter((d) => d.size > 0.01).length
  expect(seen(OUT - 0.1)).toBe(0); expect(seen(OUT + 0.2)).toBe(DROPS / 2); expect(seen(BACK + 0.2)).toBeGreaterThanOrEqual(DROPS / 2)
})
it('stays rare', () => { expect(pause(0)).toBeGreaterThanOrEqual(120); expect(pause(1)).toBeLessThan(300) })
