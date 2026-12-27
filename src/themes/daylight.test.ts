import { expect, it } from 'vitest'
import { airAt, dayAt, leanAt, minuteOf, usualAir, usualMinute, type Hours } from '../../shared/rules/daylight.ts'
import { lampsAround } from '../scene/world.ts'
import { themes } from './index.ts'

const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
/** Planets use starlight. The aquarium follows the real sun, see `sun.ts`, and the state of its host. */
const lit = themes.flatMap((t) => (t.look?.hours ? [{ t, h: t.look.hours as Hours }] : []))

it('knows night from day, and changes without a jump', () => {
  expect([0, 5, 13, 21].map((h) => dayAt(h * 60))).toEqual([0, 0, 1, 0])
  expect(minuteOf(new Date(2026, 0, 1, 7, 31).getTime())).toBe(450)
  for (let m = 0; m < 1440; m += 2) expect(Math.abs(dayAt(m) - dayAt((m + 2) % 1440))).toBeLessThan(0.03)
})
it('leaves a theme as it was drawn for those who switch it off', () => {
  for (const { t, h } of lit) if (t.look) expect(airAt(h, usualMinute(h)).background).toBe(t.look.background)
})
it('keeps every name and sign as easy to read, at any hour', () => {
  expect(themes.filter((t) => !t.look?.hours).map((t) => t.id).sort()).toEqual(['aquarium', 'planets'])
  for (const { t, h } of lit) {
    const drawn = airAt(h, usualMinute(h)), signs = (['--ink', '--dim', '--accent', '--healthy', '--degraded', '--down'] as const).map((v) => [v, t.vars[v]] as const)
    for (let m = 0; m < 1440; m += 10) {
      const air = airAt(h, m)
      for (const [name, color] of signs) [air.background, ...air.sea ?? []].forEach((ground, i) => {
        const before = contrast(color, [drawn.background, ...drawn.sea ?? []][i]), now = contrast(color, ground)
        expect(now, `${t.id} ${name} ${color} on ${ground} at ${m / 60}`).toBeGreaterThanOrEqual(Math.min(4.5, before * 0.9))
      })
    }
  }
})
it('lights the lamps at night only, and never for those who switch it off', () => {
  for (const { h } of lit) {
    expect([0, 13, 22].map((x) => airAt(h, x * 60).night)).toEqual([1, 0, 1])
    expect(usualAir(h)).toMatchObject({ night: 0, lean: -1 })
  }
})
it('moves the sun without a jump', () => {
  for (let m = 0; m < 1440; m += 2) expect(Math.abs(leanAt(m) - leanAt((m + 2) % 1440))).toBeLessThan(0.03)
})
it('puts no lamp in front of a machine, where its name stands', () => {
  for (const [w, d] of [[4, 3], [9, 6], [14, 5]]) expect(Math.max(...lampsAround(w, d).map(([, z]) => z))).toBeLessThan(d / 2 - 0.5)
})
