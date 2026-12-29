import { expect, it } from 'vitest'
import { hoursOf, isNight, repeats, startsAtDesk } from './opening.ts'
import { paceOf, stay } from './tour.ts'

it('is dark between its hours, past midnight too', () => {
  expect([hoursOf('22-7'), hoursOf('7-7'), hoursOf('22-25'), hoursOf('x'), hoursOf(null)]).toEqual([[22, 7], undefined, undefined, undefined, undefined])
  expect([21, 22, 3, 6, 7].map((h) => isNight([22, 7], h))).toEqual([false, true, true, true, false])
  expect([0, 1, 5, 6].map((h) => isNight([1, 6], h))).toEqual([false, true, true, false])
})
it('begins at the desk before a tour only when asked to', () => {
  expect(['', 'intro=off', 'tour=wall&clean', 'intro=on&tour=wall&clean', 'intro=on', 'intro=off&tour=wall', 'awake', 'intro=on&awake'].map((q) => startsAtDesk(new URLSearchParams(q)))).toEqual([true, false, false, true, true, false, false, true])
})
it('repeats a tour unless told otherwise, the address first', () => {
  const q = (t: string) => new URLSearchParams(t)
  expect([repeats(q('')), repeats(q(''), 'off'), repeats(q('repeat=on'), 'off'), repeats(q('repeat=off'), 'on')]).toEqual([true, false, true, false])
})
it('knows three paces', () => { expect(['slow', 'fast', 'odd', null].map((t) => stay({ bodyId: 'a' }, paceOf(t)))).toEqual([20, 6, 10, 10]) })
