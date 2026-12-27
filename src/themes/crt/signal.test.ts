import { afterEach, expect, it } from 'vitest'
import { bend, glass, sideOf, unbend } from './signal.ts'

afterEach(() => { glass.on = false; glass.side = 1 })

it('finds under the pointer what the glass shows there, in windows of every shape', () => {
  glass.on = true
  for (const [w, h] of [[390, 844], [1920, 1080], [3440, 1440], [5120, 1440]]) {
    glass.side = sideOf(w, h)
    for (const [x, y] of [[0, 0], [0.9, 0.2], [-0.7, 0.9], [0.95, -0.95]]) {
      const [u, v] = unbend(...bend(x, y))
      expect(u).toBeCloseTo(x, 3)
      expect(v).toBeCloseTo(y, 3)
    }
  }
})

it('curves the sides of an ultrawide screen by as many pixels as those of 16:9', () => {
  expect(sideOf(1920, 1080)).toBe(1)
  expect(sideOf(5120, 1440) * 5120).toBeCloseTo(2560)
})
