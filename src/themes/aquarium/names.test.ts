import { expect, it } from 'vitest'
import { apart, FAR, GAP, type Name } from './names.ts'

const name = (x: number, y: number, now = 0): Name => ({ x, y, w: 80, h: 30, now })
const covered = (names: Name[], by: number[]) => names.some((a, i) => names.some((b, j) => j < i && a.x < b.x + b.w && b.x < a.x + a.w && a.y + by[i] < b.y + b.h + by[j] && b.y + by[j] < a.y + a.h + by[i]))

it('leaves names alone that do not touch', () => expect(apart([name(0, 0), name(100, 0), name(0, 40)])).toEqual([0, 0, 0]))
it('moves the later name, by as little as it takes', () => {
  expect(apart([name(0, 0), name(20, 25)])).toEqual([0, 5 + GAP])
  expect(apart([name(0, 25), name(20, 0)])).toEqual([0, -5 - GAP])
})
it('does not push one name onto a third', () => {
  const names = [name(0, 0), name(10, 36), name(20, 20), name(30, 10), name(40, 30)], by = apart(names)
  expect(covered(names, by)).toBe(false)
})
it('stays on its side when the other becomes a little nearer', () => {
  expect(apart([name(0, 0), name(0, 1)])[1]).toBeGreaterThan(0)
  expect(apart([name(0, 0), name(0, 1, -32)])[1]).toBeLessThan(0)
})
it('keeps a name with its shoal where there is no room', () => {
  const wall = Array.from({ length: 12 }, (_, i) => name(0, (i - 6) * 32)), by = apart([...wall, name(0, 5)])
  expect(by.at(-1)).toBe(0); expect(by.every((d) => Math.abs(d) <= FAR)).toBe(true)
})
