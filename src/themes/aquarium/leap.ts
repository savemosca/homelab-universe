/** A leap out of the water, in units and seconds. The surface is at height 0. */
const DEEP = 6, UP = 13, FALL = 9, AHEAD = 7
/** When it is back as deep as it began. */
export const LASTS = (UP + Math.sqrt(UP * UP)) / FALL + 0.1
const root = Math.sqrt(UP * UP - 2 * FALL * DEEP)
/** When it breaks the surface, on its way out and on its way back. */
export const OUT = (UP - root) / FALL, BACK = (UP + root) / FALL
export function leap(t: number) {
  const rise = UP - FALL * t
  // It comes out of the depth and is lost in it again.
  return { along: AHEAD * (t - LASTS / 2), up: UP * t - (FALL / 2) * t * t - DEEP, pitch: Math.atan2(rise, AHEAD), size: Math.min(1, t / 0.4, Math.max(0, LASTS - t) / 0.4) }
}
/** How long until the next one, for a `chance` from 0 to 1: minutes, so that it stays a surprise. */
export const pause = (chance: number) => 120 + chance * 150

export const DROPS = 22
/** One drop of the spray: the first half flies when it leaves the water, the second when it is back. */
export function drop(i: number, t: number) {
  const second = i >= DROPS / 2, from = second ? BACK : OUT, q = t - from, a = i * 2.4, wide = 1.4 + (i % 3) * 0.9, high = (second ? 5.5 : 4) + (i % 4) * 1.1, up = high * q - (FALL / 2) * q * q
  const seen = q > 0 && up > -0.1
  return { along: AHEAD * (from - LASTS / 2) + Math.cos(a) * wide * Math.max(0, q), off: Math.sin(a) * wide * Math.max(0, q), up: seen ? up : -DEEP, size: seen ? 0.12 + (i % 3) * 0.05 : 0.0001 }
}
