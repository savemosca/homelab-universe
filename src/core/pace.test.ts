import { expect, it } from 'vitest'
import { due, tooSlow, USUAL } from './pace.ts'

/** Pictures in ten seconds, by the second, on a browser that gives so many turns a second. */
const drawn = (hertz: number, late = (_: number) => 0) => {
  let last = 0, count = 0
  for (let i = 1; i <= hertz * 10; i++) { const now = (i * 1000) / hertz + late(i); if (due(now - last)) { last = now; count++ } }
  return count / 10
}

it('draws 30 pictures a second, however many turns the browser gives', () => {
  for (const hertz of [30, 60, 120]) expect(drawn(hertz)).toBe(30)
})

it('does not lose pictures to turns that come a little early or late', () => {
  for (const hertz of [30, 60]) expect(drawn(hertz, (i) => (i % 2 ? 1.5 : -1.5))).toBe(30)
})

it('blames the drawing only for what the browser does not do by itself', () => {
  expect(tooSlow(1000 / 45, USUAL)).toBe(false)
  expect(tooSlow(1000 / 30, USUAL)).toBe(true)
  // A browser that saves power gives 30 turns a second.
  expect(tooSlow(1000 / 30, 1000 / 30)).toBe(false)
  expect(tooSlow(1000 / 15, 1000 / 30)).toBe(true)
})
