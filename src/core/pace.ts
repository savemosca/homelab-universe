/** The calmest pace: 30 pictures a second. */
const EVEN = 1000 / 30
/** Half a turn of an ordinary screen: of two turns, the one closer to the hour is taken. */
const EARLY = 1000 / 120

/**
 * Says at which turns of the browser to draw, for 30 pictures a second. It keeps to a timetable, and does not count from
 * the last picture: where a picture takes 25 milliseconds, the turn after it would always be a little too early, and to
 * wait for the next one would make 20 of what could be 30. Safari may also give only 30 turns a second by itself, as when
 * it saves power, and then each of them is needed.
 */
export function timetable(start: number) {
  let next = start + EVEN
  return (now: number) => {
    if (now < next - EARLY) return false
    // Whoever is late by more than one picture does not hurry to catch up.
    next = now > next + EVEN ? now + EVEN : next + EVEN
    return true
  }
}

/** Milliseconds between two turns of an ordinary browser. */
export const USUAL = 1000 / 60

/** Whether pictures that take so long are too slow, for a browser that gives a turn every `turn` milliseconds when nothing is drawn. */
export const tooSlow = (took: number, turn: number) => took > turn * 1.5
