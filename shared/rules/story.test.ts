import { expect, it } from 'vitest'
import type { Mark } from '../changes.ts'
import { barsOf, storyOf } from './story.ts'

const mark = (at: number, ...changes: string[]): Mark => ({ at, down: 0, ...(changes.length && { changes }) })
it('tells the best of a month, in order, and each app once', () => {
  const marks = [mark(1), mark(2, 'Forge is new'), mark(3, 'Wiki: 1.2 to 1.3', 'Wiki: 1.3 to 2.0'), mark(4, 'Pulse went down'), mark(5, 'Pulse came back'), mark(6, 'Old is gone'), mark(7, 'Forge moved to Elm', 'and 4 more'), mark(8)]
  expect(storyOf(marks).map((m) => [m.at, m.kind, m.name, m.text])).toEqual([
    [1, 'start', undefined, 'How it began'], [2, 'new', 'Forge', 'Joined the homelab'], [3, 'version', 'Wiki', 'Updated from 1.3 to 2.0'],
    [5, 'back', 'Pulse', 'Back on its feet'], [5, 'gone', 'Old', 'Seen here for the last time'], [8, 'end', undefined, 'And here we are'],
  ])
})
it('is no list of updates, and no story without news', () => {
  const marks = [mark(0), ...Array.from({ length: 40 }, (_, i) => mark(i + 1, `App ${i}: 1.0 to 1.1`)), mark(50, 'A is new'), mark(51, 'B moved to Elm')]
  const told = storyOf(marks, 5).map((m) => m.kind)
  expect(told).toHaveLength(7)
  expect(told).toContain('new'); expect(told).toContain('moved')
  expect(storyOf([mark(1), mark(2)])).toEqual([])
  expect(storyOf([])).toEqual([])
})
it('gathers changes in bars', () => {
  expect(barsOf([mark(0, 'a'), { ...mark(4, 'b', 'c'), bad: true }, mark(5), mark(10, 'd')], 0, 10, 5)).toEqual([{ n: 1, bad: false }, { n: 0, bad: false }, { n: 2, bad: true }, { n: 0, bad: false }, { n: 1, bad: false }])
})
