import { expect, it } from 'vitest'
import { timetable, tooSlow, USUAL } from './pace.ts'

/** Pictures a second, on a screen that turns so often, where a drawn picture keeps the browser for so long. */
const drawn = (hertz: number, takes = 0, late = (_: number) => 0) => {
  const due = timetable(0), turn = 1000 / hertz
  let now = 0, count = 0
  for (let i = 1; now < 10000; i++) { const did = due(now + late(i)); if (did) count++; now += did ? Math.max(turn, takes) : turn }
  return count / 10
}

it('draws 30 pictures a second, however many turns the browser gives', () => {
  for (const hertz of [30, 60, 120]) expect(drawn(hertz)).toBeCloseTo(30, 0)
})

it('does not lose pictures to turns that come a little early or late', () => {
  for (const hertz of [30, 60]) expect(drawn(hertz, 0, (i) => (i % 2 ? 1.5 : -1.5))).toBeCloseTo(30, 0)
})

it('makes 30 of whatever is fast enough for it, and not 20', () => {
  for (const takes of [18, 22, 25, 28, 32]) expect(drawn(60, takes)).toBeGreaterThan(28.5)
})

it('does not hurry after a stop', () => {
  const due = timetable(0)
  due(33)
  expect([1000, 1016, 1033].map(due)).toEqual([true, false, true])
})

it('blames the drawing only for what the browser does not do by itself', () => {
  expect(tooSlow(1000 / 45, USUAL)).toBe(false)
  expect(tooSlow(1000 / 30, USUAL)).toBe(true)
  // A browser that saves power gives 30 turns a second.
  expect(tooSlow(1000 / 30, 1000 / 30)).toBe(false)
  expect(tooSlow(1000 / 15, 1000 / 30)).toBe(true)
})
