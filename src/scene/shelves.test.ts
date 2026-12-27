import { expect, it } from 'vitest'
import { shelves } from './shelves.ts'

const over = ([a, b, c, d]: number[], [e, f, g, h]: number[]) => a < e + g && e < a + c && b < f + h && f < b + d

it('keeps pictures off one another and on the sheet, however many there are', () => {
  for (const n of [0, 1, 40, 250, 900]) {
    const sizes = Array.from({ length: n }, (_, i) => [48 + ((i * 37) % 260), 48 + ((i * 53) % 180)] as const), { width, height, places } = shelves(sizes)
    expect(places).toHaveLength(n)
    for (const [x, y, w, h] of places) expect(x >= 0 && y >= 0 && x + w <= width && y + h <= height).toBe(true)
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (over(places[i], places[j])) throw new Error(`${i} lies on ${j}`)
  }
})

it('leaves them as large as they are while there is room', () => {
  expect(shelves([[300, 200], [80, 60]]).places.map(([, , w, h]) => [w, h])).toEqual([[300, 200], [80, 60]])
})
