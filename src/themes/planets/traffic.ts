import * as THREE from 'three'

/** Half as long again as a cart: what two of them need between their middles to stay clear of each other. */
export const CLEAR = 0.045
/** Carts drive out of a town and into the next: over this way they grow from nothing, and shrink again. */
const GATE = 0.05
/** On a shorter road a cart would be gone before one sees where it goes. The road alone says that the two belong together. */
export const SHORT = 0.3

export interface Cart { /** Which road it is on. */ road: number; place: THREE.Vector3; ahead: THREE.Vector3; /** From 0, not there, to 1. */ size: number }

/**
 * The carts of a planet. On one road all go the same way, one behind the other, so none has to turn back or to pass
 * another. Where two roads meet, the cart of the later road is out of sight for as long as another is in its place.
 */
export function traffic(roads: { points: THREE.Vector3[] }[]) {
  const far = roads.map(({ points }) => points.reduce<number[]>((all, p, i) => [...all, i ? all[i - 1] + p.distanceTo(points[i - 1]) : 0], []))
  const carts: (Cart & { from: number })[] = roads.flatMap((_, road) => {
    const long = far[road].at(-1) ?? 0, count = long < SHORT ? 0 : 2
    return Array.from({ length: count }, (_, k) => ({ road, from: (road * 0.37 + k / count) * long, place: new THREE.Vector3(), ahead: new THREE.Vector3(), size: 0 }))
  })
  return {
    carts: carts as Cart[],
    /** Puts every cart where it is once those of its road have driven `gone[road]`. */
    drive(gone: number[]) {
      carts.forEach((c, i) => {
        const { points } = roads[c.road], at = far[c.road], long = at.at(-1)!, d = (c.from + (gone[c.road] ?? 0)) % long
        let k = 1
        while (k < at.length - 1 && at[k] < d) k++
        c.place.lerpVectors(points[k - 1], points[k], (d - at[k - 1]) / (at[k] - at[k - 1] || 1))
        c.ahead.subVectors(points[k], points[k - 1])
        c.size = Math.min(1, d / GATE, (long - d) / GATE)
        for (let j = 0; j < i; j++) if (carts[j].road !== c.road && carts[j].size > 0) c.size = Math.min(c.size, THREE.MathUtils.clamp((carts[j].place.distanceTo(c.place) - CLEAR) / GATE, 0, 1))
      })
    },
  }
}
