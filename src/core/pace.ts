/** The calmest pace: 30 pictures a second. */
const EVEN = 1000 / 30
/** Screens do not keep time to the millisecond. */
const SLACK = 4

/**
 * Whether the next picture is due, `since` milliseconds after the last. It goes by time and not by every other turn of
 * the browser: Safari may give only 30 turns a second by itself, as when it saves power, and half of those would be 15.
 */
export const due = (since: number) => since >= EVEN - SLACK

/** Milliseconds between two turns of an ordinary browser. */
export const USUAL = 1000 / 60

/** Whether pictures that take so long are too slow, for a browser that gives a turn every `turn` milliseconds when nothing is drawn. */
export const tooSlow = (took: number, turn: number) => took > turn * 1.5
