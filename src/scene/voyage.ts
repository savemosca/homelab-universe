import * as THREE from 'three'

/** Where the camera looks, from which side, and from how far. */
export interface View { target: THREE.Vector3; dir: THREE.Vector3; d: number }

/** Progress of the flight under way, 0 to 1. Whether there is one is `moving` in the store. */
export const voyage = { p: 1 }

const RHO = 1.3
/**
 * The way from one view to another that seems shortest to the eye: back, across and in again, as one movement
 * (van Wijk and Nuij, "Smooth and efficient zooming and panning"). Half way it also rises, to see over what lies between.
 */
export function plan(a: View, b: View) {
  const D = a.target.distanceTo(b.target), r2 = RHO * RHO, flat = D < 0.01
  const bend = (w: number, sign: number) => { const x = (b.d ** 2 - a.d ** 2 + sign * r2 * r2 * D * D) / (2 * w * r2 * D); return Math.asinh(-x) }
  const r0 = flat ? 0 : bend(a.d, 1), length = flat ? Math.abs(Math.log(b.d / a.d)) / RHO : (bend(b.d, -1) - r0) / RHO
  const rise = 0.42 * Math.min(1, D / 25)
  return {
    /** How long the way feels. */
    length: length + a.dir.angleTo(b.dir) * 0.8,
    at(p: number, out: View) {
      const k = THREE.MathUtils.smootherstep(p, 0, 1), s = k * length
      const u = flat ? k : (a.d / (r2 * D)) * (Math.cosh(r0) * Math.tanh(RHO * s + r0) - Math.sinh(r0))
      out.target.lerpVectors(a.target, b.target, p >= 1 ? 1 : u)
      out.d = p >= 1 ? b.d : flat ? a.d * (b.d / a.d) ** k : (a.d * Math.cosh(r0)) / Math.cosh(RHO * s + r0)
      out.dir.lerpVectors(a.dir, b.dir, k)
      out.dir.y += rise * Math.sin(k * Math.PI) ** 2
      out.dir.normalize()
      return out
    },
  }
}

/** Seconds for a way of that length. A tour takes its time. */
export const lasting = (length: number, calm: boolean) => (calm ? THREE.MathUtils.clamp(0.8 + length * 0.95, 1.8, 5) : THREE.MathUtils.clamp(0.35 + length * 0.42, 0.8, 2.2))

/** A spring without bounce: keeps its speed when the goal changes, so nothing jerks. Returns place and speed. */
export function settle(x: number, v: number, goal: number, quick: number, dt: number): [number, number] {
  const o = x - goal, c = v + quick * o, e = Math.exp(-quick * dt)
  return [goal + (o + c * dt) * e, (v - quick * c * dt) * e]
}
