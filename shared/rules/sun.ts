import { dayAt, minuteOf } from './daylight.ts'

const { sin, cos, asin, atan2, PI } = Math, RAD = PI / 180
const smooth = (x: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t) }

/** How high the sun stands, in degrees, good to a tenth. It rises and sets at -0.83, as the air bends its light. */
export function sunAt(ms: number, [lat, lon]: [number, number]) {
  const d = (ms - 946728000000) / 86400000, g = (357.529 + 0.98560028 * d) * RAD, l = (280.459 + 0.98564736 * d + 1.915 * sin(g) + 0.02 * sin(2 * g)) * RAD, tilt = 23.439 * RAD
  const up = asin(sin(tilt) * sin(l)), across = atan2(cos(tilt) * sin(l), cos(l)), turn = (280.46062 + 360.98564737 * d + lon) * RAD - across
  return asin(sin(lat * RAD) * sin(up) + cos(lat * RAD) * cos(up) * cos(turn)) / RAD
}
/** `night` is 1 when it is dark, `glow` is the red of sunrise and sunset. Both 0 by day. Where the place is not known the hours of the other themes hold. */
export function hourAt(ms: number, place?: [number, number]) {
  const high = place ? sunAt(ms, place) : dayAt(minuteOf(ms)) * 24 - 12
  return { night: 1 - smooth(high, -7, 2), glow: smooth(high, -7, -0.5) * (1 - smooth(high, 1, 11)) }
}
