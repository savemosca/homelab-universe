/** The time shown: that of the reading on screen while looking back, otherwise the present. */
export const clock = { past: 0 }
export const time = () => clock.past || Date.now()
