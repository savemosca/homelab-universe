/** Since when nobody has touched anything, and whether somebody has moved the view of the overview away from where it was. */
export const hands = { touched: 0, moved: false }
export const hand = () => { hands.touched = performance.now(); hands.moved = true }
/** Seconds until the eye goes on by itself. Whoever has looked for a place of their own is left there for longer. */
export const IDLE = 9, LONG = 90
export const idle = (now = performance.now()) => (now - hands.touched) / 1000 > (hands.moved ? LONG : IDLE)
