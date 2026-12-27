/** The names of the shoals swim with them, and would cover one another. Pure, so that it can be tested: what is on the page is moved in Names.tsx. */
export interface Name { x: number; y: number; w: number; h: number; /** How far it is moved now. */ now: number }

/** Room between two names, and the furthest that one may be from its shoal, in pixels. */
export const GAP = 2, FAR = 96

/**
 * How far each name goes up or down so that none covers another. The first keep their place, the next give way by as little as they can.
 * One that has given way goes on to the same side while that is about as good, or it would hop to and fro. Where there is no room at all, it stays with its shoal.
 */
export function apart(names: Name[]): number[] {
  const put: { x: number; y: number; w: number; h: number }[] = []
  return names.map(({ x, y, w, h, now }) => {
    const beside = put.filter((p) => x < p.x + p.w + GAP && p.x < x + w + GAP)
    const free = (d: number) => beside.every((p) => y + d >= p.y + p.h + GAP - 0.01 || y + d + h + GAP <= p.y + 0.01)
    const cost = (d: number) => Math.abs(d) + Math.abs(d - now) * 0.5
    // The nearest free place touches something, or is its own.
    const best = [0, ...beside.flatMap((p) => [p.y + p.h + GAP - y, p.y - GAP - h - y])].filter((d) => Math.abs(d) <= FAR && free(d)).sort((a, b) => cost(a) - cost(b))[0] ?? 0
    put.push({ x, y: y + best, w, h })
    return best
  })
}
