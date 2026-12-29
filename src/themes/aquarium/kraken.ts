import * as THREE from 'three'
import { Solid, type P } from './solid.ts'

/** The other one that lives in the grotto. Measured as the serpent is: from the middle of the grotto to the side, up, and towards its mouth. */
export const ARMS = 8, LINKS = 17
const MOUTH = 11.5, LONG = 15, smooth = THREE.MathUtils.smoothstep
/** Where its head is, at a share `p` of its visit: its arms feel their way out first, and it follows them. */
export const head = (p: number): P => { const out = smooth(p, 0.2, 0.48) * (1 - smooth(p, 0.78, 0.99)), z = -7 + 25 * out, free = smooth(z, 12, 18); return [0.6 * free, -0.6 + 5 * free, z] }
/** How far it has spread its arms, from 0 in the grotto to 1. */
export const spread = (p: number) => smooth(head(p)[2], MOUTH, 18)
/** A place on arm `i`, at a share `s` of its length. */
export function arm(i: number, s: number, p: number, t: number): P {
  const [x, y, z] = head(p), open = spread(p), ring = ((i + 0.5) / ARMS) * Math.PI * 2, a = ring + (Math.PI * (0.92 + ((i + 0.5) / ARMS) * 1.16) - ring) * open, long = LONG * smooth(p, 0.01, 0.17) * (1 - 0.6 * smooth(p, 0.9, 1)) * (0.82 + 0.18 * Math.sin(i * 2.4))
  const lean = open * (1.05 + 0.3 * Math.sin(t * 0.7 + i * 1.9)), ahead = z + 1 + long * s * Math.cos(lean), free = Math.max(0, ahead - MOUTH), w = 1 - Math.exp(-free / 4)
  const off = (0.95 + 0.75 * open) * (1 - s * 0.6) + long * s * Math.sin(lean), wave = Math.sin(s * 5.5 - t * 1.5 + i * 1.3) * 1.7 * s * w, curl = Math.max(0, s - 0.55) ** 2 * 14 * open * (i % 2 ? 1 : -1)
  // All around its mouth in the grotto; out of it they go to the sides and down, and leave the eyes free. It lies on the sand rather than in it.
  return [x + Math.cos(a) * off - Math.sin(a) * (wave + curl), Math.max(-3.7 + (1 - s) * 0.6, y - open * 0.9 + Math.sin(a) * off * (1 - 0.35 * open) + Math.cos(a) * wave), ahead + Math.cos(s * 4 + t + i) * 0.7 * s * w]
}
export const thick = (s: number) => 0.92 * (1 - s) ** 0.8 + 0.07

const one = (make: () => THREE.BufferGeometry) => { let kept: THREE.BufferGeometry | undefined; return () => (kept ??= make()) }
const red = '#8a3245', dark = '#5b2038', pale = '#e0a58e'
/** One link of an arm, of radius one, with its suckers below. */
export const link = one(() => {
  const s = new Solid(), n = 7, at = (i: number, z: number, r: number): P => { const a = ((i + 0.5) / n) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r * 0.95, z] }
  for (let i = 0; i < n; i++) { const a = i / n; s.fan([at(i, 0.6, 0.9), at(i, -0.6, 1), at(i + 1, -0.6, 1), at(i + 1, 0.6, 0.9)], [a > 0.6 && a < 0.9 ? pale : a < 0.5 ? red : dark, 0]) }
  // Nobody sees the ends of a link, and a sucker is a low pyramid.
  for (const x of [-0.42, 0.42]) for (let i = 0; i < 4; i++) { const rim = (j: number): P => [x + Math.cos((j * Math.PI) / 2) * 0.32, -0.8, Math.sin((j * Math.PI) / 2) * 0.32]; s.tri(rim(i), rim(i + 1), [x, -1.08, 0], ['#f3cdb6', 0]) }
  return s.build()
})
/** Head and mantle. The arms grow out of its front, and what swims behind it is the bag of its body. */
export const mantle = one(() => {
  const s = new Solid().loft([[1.5, 1.05, 0.85, -0.2], [0.8, 1.75, 1.45, 0], [-0.4, 1.85, 1.65, 0.2], [-1.5, 1.55, 1.45, 0.3], [-2.8, 2.2, 2.1, 0.6], [-4.6, 2.6, 2.45, 0.9], [-6.4, 2.45, 2.25, 0.95], [-7.9, 1.6, 1.45, 0.8], [-8.6, 0.6, 0.5, 0.7]], (r, a) => [a > 0.62 && a < 0.88 ? pale : a > 0.12 && a < 0.38 ? dark : r % 2 ? red : '#7f2d3f', 0], undefined, 10)
  for (const x of [-1, 1]) {
    s.add(new THREE.IcosahedronGeometry(0.92, 1).scale(0.8, 0.95, 0.95).translate(x * 1.5, 0.75, 0.35), [dark, 0])
    // Heavy lids, or it would look surprised.
    s.fan([[x * 1.05, 1.75, 1.2], [x * 2.45, 1.25, 1.05], [x * 2.2, 1.95, -0.2], [x * 1.1, 2.05, 0]], [red, 0]).fan([[x * 1.1, 2.05, 0], [x * 2.2, 1.95, -0.2], [x * 2.45, 1.25, 1.05], [x * 1.05, 1.75, 1.2]], [red, 0])
  }
  for (const [x, y, z, r] of [[0.8, 2.7, -3.2, 0.34], [-0.9, 3.05, -4.6, 0.42], [0.4, 3.25, -5.6, 0.3], [-0.4, 1.85, -1.2, 0.26]]) s.add(new THREE.IcosahedronGeometry(r).translate(x, y, z), [pale, 0])
  return s.build()
})
/** Where its eyes are in the measures of `mantle`. */
export const GAZE: P = [1.78, 0.8, 0.85]
