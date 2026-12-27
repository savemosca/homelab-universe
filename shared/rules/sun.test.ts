import { expect, it } from 'vitest'
import { placeOf } from './places.ts'
import { hourAt, sunAt } from './sun.ts'

const rome = placeOf('Europe/Rome')!, at = (iso: string) => Date.parse(iso)
/** The minute of the day, in UTC, at which the sun rises and sets. */
function edges(day: string, place: [number, number]) {
  const up = (m: number) => sunAt(at(`${day}T00:00:00Z`) + m * 60000, place) > -0.833, all = Array.from({ length: 1440 }, (_, m) => m)
  return [all.find((m) => m && up(m) && !up(m - 1)), all.find((m) => m && !up(m) && up(m - 1))]
}

it('knows where time zones are, under old names too', () => {
  expect(rome).toEqual([41.9, 12.5])
  expect(placeOf('Asia/Calcutta')).toEqual(placeOf('Asia/Kolkata'))
  expect(placeOf('America/Argentina/Buenos_Aires')![0]).toBeLessThan(0)
  expect(placeOf('UTC')).toBeUndefined()
})
it('lets the sun rise and set when it does', () => {
  // Rome at the solstices: 05:35 to 20:49 in summer time, 07:34 to 16:42 in winter time.
  for (const [day, rise, set] of [['2026-06-21', 215, 1129], ['2026-12-21', 394, 942]] as const) {
    const [a, b] = edges(day, rome)
    expect(Math.abs(a! - rise)).toBeLessThan(4)
    expect(Math.abs(b! - set)).toBeLessThan(4)
  }
})
it('has nights without end in the north, and days', () => {
  const tromso: [number, number] = [69.6, 18.9]
  expect(edges('2026-12-21', tromso)).toEqual([undefined, undefined])
  expect(edges('2026-06-21', tromso)).toEqual([undefined, undefined])
  expect(hourAt(at('2026-06-21T23:00:00Z'), tromso).night).toBeLessThan(0.1)
})
it('changes without a jump, and is as it was drawn at noon', () => {
  expect(hourAt(at('2026-12-21T11:00:00Z'), rome)).toEqual({ night: 0, glow: 0 })
  expect(hourAt(at('2026-12-21T23:00:00Z'), rome)).toEqual({ night: 1, glow: 0 })
  for (const place of [rome, undefined]) for (let m = 0; m < 1440; m += 2) {
    const [a, b] = [m, m + 2].map((n) => hourAt(at('2026-03-20T00:00:00Z') + n * 60000, place))
    expect(Math.abs(a.night - b.night)).toBeLessThan(0.15)
    expect(Math.abs(a.glow - b.glow)).toBeLessThan(0.15)
  }
})
