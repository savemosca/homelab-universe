/** The light of the hour. It is scenery: it tints the sky, the sea and the light, and nothing that says something. */

/** What an hour looks like. */
export interface Air {
  background: string
  /** Deep and shallow facets of the water. */
  sea?: [string, string]
  /** Light from the sky and back from the ground. */
  above?: string
  below?: string
  /** The sun, or the moon at night, and how strong. */
  sun?: string
  power?: number
  /** Lamps are lit: 0 by day, 1 at night. Set by the hour, and 0 for those who switch this off. */
  night?: number
  /** Where the light stands, from -1 on the left to 1. */
  lean?: number
}
export interface Hours {
  night: Air
  /** Sunrise and sunset. */
  glow: Air
  day: Air
  /** The hour of those who switch this off: the theme as it was drawn. */
  usual: 'night' | 'day'
}

/** Night until 6 and from 20; day from 8 until 18, on the clock of whoever looks. No place is asked for, so the seasons are left out. */
const RISE = [6, 8], SET = [18, 20], step = (x: number, [from, to]: number[]) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t) }
/** The minute of the day, in steps too small to be seen. */
export const minuteOf = (at: number) => { const d = new Date(at); return Math.floor((d.getHours() * 60 + d.getMinutes()) / 2) * 2 }
export const usualMinute = (h: Hours) => (h.usual === 'day' ? 720 : 0)
export const dayAt = (minute: number) => step(minute / 60, RISE) * (1 - step(minute / 60, SET))

const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const mix = (a: string, b: string, t: number) => { const x = parts(a), y = parts(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}` }
const blend = (a: Air, b: Air, t: number): Air => {
  const both = (x?: string, y?: string) => (x && y ? mix(x, y, t) : x)
  return {
    background: mix(a.background, b.background, t), above: both(a.above, b.above), below: both(a.below, b.below), sun: both(a.sun, b.sun),
    sea: a.sea && b.sea ? [mix(a.sea[0], b.sea[0], t), mix(a.sea[1], b.sea[1], t)] : a.sea,
    power: a.power === undefined || b.power === undefined ? a.power : a.power + (b.power - a.power) * t,
  }
}
/** The sun crosses from right to left while it is day. The moon stands where the themes were drawn with it. */
export function leanAt(minute: number) {
  const hour = minute / 60
  return hour < 8 ? -1 + 1.8 * step(hour, [4, 8]) : 0.8 - 1.8 * Math.min(1, (hour - 8) / 12)
}
export function airAt(h: Hours, minute: number): Air {
  const day = dayAt(minute)
  return { ...(day < 0.5 ? blend(h.night, h.glow, day * 2) : blend(h.glow, h.day, day * 2 - 1)), night: Math.max(0, 1 - day * 2), lean: leanAt(minute) }
}
/** As the theme was drawn: no lamps, and the light where it always was. */
export const usualAir = (h: Hours): Air => ({ ...airAt(h, usualMinute(h)), night: 0, lean: -1 })
