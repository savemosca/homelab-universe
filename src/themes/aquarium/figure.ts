import * as THREE from 'three'
import { fbm } from '../../../shared/rules/random.ts'
import { Clay } from './sculpt.ts'
import type { P, Solid } from './solid.ts'

/** What the statues have in common: the body of a man of two metres in clay, as the two bronzes were made. His right is at -x, he looks along +z, and stands on 0. */
export const V = (p: P) => new THREE.Vector3(...p)
export const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], plus = (a: P, x: number, y: number, z: number): P => [a[0] + x, a[1] + y, a[2] + z]

/** Chest over a narrow waist, and what lies on it. `broad`: for a coarse grid, with less that is small and more that is deep. */
export function trunk(body: Clay, broad = false) {
  body.egg([0, 1.33, -0.005], [0.172, 0.2, 0.115]).egg([0, 1.12, 0], [0.138, 0.17, 0.095], 0.06).egg([0, 0.97, -0.005], [0.165, 0.115, 0.112], 0.05).bone([-0.17, 1.475, -0.02], [0.17, 1.495, -0.02], 0.055, 0.055, 0.05).bone([0, 1.5, -0.03], [0, 1.6, -0.012], 0.075, 0.056, 0.05)
  body.eggs([0.082, 1.385, 0.072], [0.092, 0.068, 0.045], 0.018, [0.1, 0.25, 0.12]).eggs([0.128, 1.25, -0.035], [0.05, 0.16, 0.07], 0.03, [0, 0, -0.14]).eggs([0.07, 1.4, -0.085], [0.07, 0.1, 0.035], 0.03).eggs([0.128, 1.045, 0.015], [0.045, 0.055, 0.075], 0.02).eggs([0.082, 0.93, -0.075], [0.085, 0.098, 0.08], 0.02)
  for (let i = 0; i < 3; i++) body.eggs([0.036, 1.085 + i * 0.066, 0.083 + i * 0.006], [0.033, 0.031, 0.022], 0.012)
  if (broad) body.eggs([0.088, 1.395, 0.078], [0.088, 0.062, 0.05], 0.012, [0.1, 0.25, 0.12]).eggs([0.15, 1.33, -0.03], [0.05, 0.15, 0.07], 0.025, [0, 0, -0.2]).eggs([0.084, 1.312, 0.128], [0.075, 0.012, 0.03], 0.012, [0, 0.3, 0.18], true).egg([0, 1.2, 0.125], [0.012, 0.2, 0.034], 0.014, [0, 0, 0], true).eggs([0.076, 1.12, 0.115], [0.012, 0.12, 0.03], 0.016, [0, 0, 0.1], true)
  else for (let i = 0; i < 3; i++) body.eggs([0.122 - i * 0.008, 1.235 - i * 0.045, 0.07 - i * 0.004], [0.03, 0.014, 0.03], 0.012, [0, 0.5, 0.35])
  body.egg([0, 1.25, 0.128], [0.006, 0.17, 0.02], 0.02, [0, 0, 0], true).egg([0, 1.25, -0.128], [0.009, 0.24, 0.03], 0.03, [0, 0, 0], true).egg([0, 1.05, 0.102], [0.009, 0.011, 0.02], 0.01, [0, 0, 0], true)
  body.bone([0.02, 1.512, 0.045], [0.18, 1.515, 0], 0.013, 0.014, 0.02).bone([-0.02, 1.512, 0.045], [-0.18, 1.495, 0], 0.013, 0.014, 0.02)
}
/** `x`: -1 for his right. `turn`: where the toes point. */
export function leg(body: Clay, hip: P, knee: P, foot: P, x: number, turn: number, ground = 0) {
  body.bone(hip, knee, 0.088, 0.053, 0.04).egg(plus(lerp(hip, knee, 0.42), x * 0.032, 0, 0.035), [0.052, 0.17, 0.05], 0.03).egg(plus(lerp(hip, knee, 0.74), -x * 0.03, 0, 0.028), [0.036, 0.075, 0.036], 0.02).egg(plus(lerp(hip, knee, 0.5), 0, 0, -0.045), [0.055, 0.17, 0.045], 0.03)
  body.egg(plus(knee, 0, 0.004, 0.036), [0.034, 0.042, 0.026], 0.018).bone(knee, foot, 0.048, 0.035, 0.03).egg(plus(lerp(knee, foot, 0.3), x * 0.013, 0, -0.034), [0.036, 0.1, 0.036], 0.025).egg(plus(lerp(knee, foot, 0.33), -x * 0.02, 0, -0.03), [0.034, 0.105, 0.036], 0.025).bone(plus(lerp(knee, foot, 0.12), 0, 0, 0.03), plus(foot, 0, 0.03, 0.018), 0.016, 0.012, 0.03)
  const to = (side: number, y: number, far: number): P => [foot[0] + Math.cos(turn) * side + Math.sin(turn) * far, y + ground, foot[2] - Math.sin(turn) * side + Math.cos(turn) * far]
  body.bone(to(0, 0.09, 0), to(0, 0.04, -0.045), 0.034, 0.034, 0.03).bone(to(0, 0.085, 0.02), to(-x * 0.006, 0.036, 0.15), 0.036, 0.03, 0.03).bone(to(x * 0.024, 0.03, 0.03), to(x * 0.03, 0.026, 0.13), 0.026, 0.024, 0.03).egg(to(-0.036, 0.095, -0.002), [0.013, 0.015, 0.015], 0.012).egg(to(0.036, 0.09, -0.002), [0.013, 0.015, 0.015], 0.012)
  for (let i = 0; i < 5; i++) body.bone(to(-x * (0.034 - i * 0.018), 0.03, 0.155 - i * 0.007), to(-x * (0.036 - i * 0.02), 0.018, 0.205 - i * 0.012 - (i === 0 ? 0.005 : 0)), i ? 0.0125 : 0.018, i ? 0.011 : 0.016, 0.008)
}
/** The seat, and the line from the hips to the groin. */
export function hips(body: Clay) {
  body.egg([-0.076, 0.961, -0.065], [0.092, 0.109, 0.072], 0.036)
    .egg([0.076, 0.944, -0.056], [0.092, 0.105, 0.072], 0.036)
    .bone([-0.13, 1.034, 0.045], [0, 0.92, 0.086], 0.026, 0.022, 0.028)
    .bone([0.13, 1.014, 0.05], [0, 0.92, 0.086], 0.026, 0.022, 0.028)
}
export function arm(body: Clay, a: P, b: P, h: P, x: number) {
  body.egg(plus(a, x * 0.008, -0.02, 0), [0.064, 0.088, 0.066], 0.022, [0, 0, x * 0.2]).bone(a, b, 0.05, 0.038, 0.03).egg(plus(lerp(a, b, 0.55), 0, 0, 0.022), [0.036, 0.085, 0.032], 0.015).egg(plus(lerp(a, b, 0.5), x * 0.01, 0, -0.026), [0.036, 0.1, 0.03], 0.018).bone(b, h, 0.041, 0.028, 0.025)
  const q = lerp(b, h, 0.28); body.egg(plus(q, x * 0.012, 0.008, 0), [0.036, 0.036, 0.036], 0.04).bone(plus(b, x * 0.012, 0, 0), plus(q, x * 0.015, 0.012, 0), 0.03, 0.03, 0.03)
}
/** At the end of a forearm from `b` to `h`: half closed round what is no longer there, or open. */
export function hand(f: Clay, b: P, h: P, x: number, open = false) {
  const d = V(h).sub(V(b)).normalize()
  const side = new THREE.Vector3(x, 0, 0).cross(d).normalize(), palm = new THREE.Vector3().crossVectors(d, side).normalize(), on = (far: number, along: number, bent: number): P => V(h).addScaledVector(d, far).addScaledVector(side, along).addScaledVector(palm, -bent).toArray() as P
  f.bone(on(-0.05, 0, 0), on(0.012, 0, 0), 0.0245, 0.024, 0.02).bone(on(0.03, -0.02, 0), on(0.075, -0.024, 0.004), 0.021, 0.018, 0.02).bone(on(0.03, 0.018, 0), on(0.075, 0.024, 0.004), 0.021, 0.018, 0.02)
  if (open) for (let i = 0; i < 4; i++) { const w = -0.036 + i * 0.024, l = [0.9, 1.06, 1, 0.8][i]; f.bone(on(0.085, w, 0.004), on(0.085 + 0.078 * l, w * 1.15, 0.012), 0.0125, 0.0105, 0.006) }
  else for (let i = 0; i < 4; i++) { const w = -0.034 + i * 0.022, l = [0.9, 1.06, 1, 0.8][i]; f.bone(on(0.085, w, 0.004), on(0.085 + 0.034 * l, w, 0.016), 0.0118, 0.011, 0.006).bone(on(0.085 + 0.034 * l, w, 0.016), on(0.085 + 0.032 * l, w, 0.046), 0.011, 0.01, 0.006).bone(on(0.085 + 0.032 * l, w, 0.046), on(0.07, w, 0.058), 0.01, 0.0085, 0.006) }
  f.bone(on(0.02, x * 0.03, 0.006), on(0.062, x * 0.052, 0.03), 0.015, 0.0125, 0.012).bone(on(0.062, x * 0.052, 0.03), on(0.088, x * 0.036, 0.05), 0.012, 0.01, 0.006)
}
/** Neck and head, without hair. */
export function head(h: Clay) {
  h.bone([0, 1.5, -0.03], [0, 1.64, -0.004], 0.066, 0.054, 0.03).bone([0.055, 1.66, -0.02], [0.012, 1.52, 0.04], 0.013, 0.012, 0.018).bone([-0.055, 1.66, -0.02], [-0.012, 1.52, 0.04], 0.013, 0.012, 0.018)
  h.egg([0, 1.768, -0.012], [0.076, 0.088, 0.094]).egg([0, 1.712, 0.034], [0.056, 0.084, 0.056], 0.03).egg([0, 1.655, 0.046], [0.036, 0.026, 0.034], 0.025).eggs([0.041, 1.712, 0.062], [0.021, 0.013, 0.02], 0.015)
  h.eggs([0.0315, 1.736, 0.098], [0.02, 0.0125, 0.017], 0.012, [0, 0, 0], true).eggs([0.0315, 1.735, 0.08], [0.0155, 0.0085, 0.0125], 0.004).bone([0.012, 1.757, 0.092], [0.05, 1.755, 0.072], 0.0075, 0.007, 0.01).bone([-0.012, 1.757, 0.092], [-0.05, 1.755, 0.072], 0.0075, 0.007, 0.01)
  h.bone([0, 1.762, 0.088], [0, 1.708, 0.112], 0.008, 0.0115, 0.01).eggs([0.0105, 1.704, 0.1], [0.0085, 0.007, 0.01], 0.006).bone([-0.015, 1.682, 0.09], [0.015, 1.682, 0.09], 0.0065, 0.0065, 0.004).bone([-0.013, 1.67, 0.089], [0.013, 1.67, 0.089], 0.0075, 0.0075, 0.004).eggs([0.077, 1.722, -0.006], [0.009, 0.027, 0.016], 0.008, [0, 0.3, 0])
}
/** What a face needs to be seen from afar: a strong brow, deep sockets, cheekbones, nose, lips and chin, all larger than life. `shut`: with closed lids. */
export function features(h: Clay, shut = false) {
  h.bone([0, 1.764, 0.09], [0.054, 1.762, 0.066], 0.013, 0.011, 0.01).bone([0, 1.764, 0.09], [-0.054, 1.762, 0.066], 0.013, 0.011, 0.01).eggs([0.052, 1.708, 0.058], [0.022, 0.02, 0.026], 0.015)
  h.eggs([0.034, 1.737, 0.106], [0.026, 0.0165, 0.026], 0.006, [0, 0.35, 0], true).eggs([0.033, 1.736, 0.078], shut ? [0.02, 0.013, 0.016] : [0.016, 0.01, 0.014], 0.004)
  h.bone([0, 1.758, 0.092], [0, 1.708, 0.122], 0.0095, 0.0145, 0.008).eggs([0.014, 1.703, 0.105], [0.01, 0.009, 0.013], 0.006).bone([-0.019, 1.684, 0.088], [0.019, 1.684, 0.088], 0.009, 0.009, 0.006).bone([-0.015, 1.667, 0.087], [0.015, 1.667, 0.087], 0.01, 0.01, 0.006)
  h.egg([0, 1.643, 0.066], [0.03, 0.022, 0.028], 0.015).eggs([0.04, 1.675, 0.03], [0.034, 0.036, 0.046], 0.02).eggs([0.081, 1.722, -0.008], [0.012, 0.032, 0.02], 0.006, [0, 0.3, 0])
}
/** The colours of a face: those of the stone, with eyes and mouth in shade. */
export const drawn = (hue: Parameters<typeof cast>[5], dark: string): Parameters<typeof cast>[5] => (at, n, open) => at.z > 0.05 && (Math.hypot((Math.abs(at.x) - 0.034) / 0.019, (at.y - 1.737) / 0.01) < 1 || Math.hypot(at.x / 0.024, (at.y - 1.676) / 0.005) < 1) ? dark : hue(at, n, open)
/** Turns a head on its neck, as part of `placed`. */
export const turned = (to: THREE.Matrix4, side: number, down = 0) => { const at = V([0, 1.6, -0.01]); return to.clone().multiply(new THREE.Matrix4().makeTranslation(at)).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(down, side, 0, 'YXZ'))).multiply(new THREE.Matrix4().makeTranslation(at.negate())) }
/** Somebody's hair, lock by lock. */
export const locks = (h: Clay, r: () => number) => (from: P, to: P, w: number) => { const mid = lerp(from, to, 0.5), bend = (r() - 0.5) * 0.018; h.bone(from, plus(mid, bend, 0, 0.004), w, w * 0.95, 0.005).bone(plus(mid, bend, 0, 0.004), to, w * 0.95, w * 0.45, 0.005) }
export function beard(lock: ReturnType<typeof locks>) {
  for (let row = 0; row < 3; row++) for (let i = 0; i < 11 - row; i++) { const a = (i / (10 - row) - 0.5) * (2.7 - row * 0.5), y = 1.68 - row * 0.02 - Math.cos(a) * 0.016, w = 0.066 - row * 0.006; lock([Math.sin(a) * w, y, Math.cos(a) * w * 0.8 + 0.035], [Math.sin(a) * (w * 0.92), y - 0.036 - Math.cos(a) * 0.032, Math.cos(a) * w * 0.86 + 0.042], 0.0125) }
}
/**
 * Puts the skin of some clay into a solid, in flat faces. `hue` says the colour of each from its middle, its direction, and how open it lies: 0 deep in a fold,
 * 1 where nothing is near. All of them are those of the clay, before `to` moves it into place.
 */
export function cast(s: Solid, clay: Clay, low: P, high: P, cell: number, hue: (at: THREE.Vector3, n: THREE.Vector3, open: number) => string, to = new THREE.Matrix4()) {
  // The middle of the body lies on a line of the grid, so that both halves come out alike.
  const g = clay.skin([Math.floor(low[0] / cell) * cell, low[1], low[2]], high, cell), p = g.getAttribute('position'), index = g.index!, q = [0, 1, 2, 3].map(() => new THREE.Vector3()), at = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3()
  for (let i = 0; i < index.count; i += 6) {
    const id = (k: number) => index.getX(i + k), ring = id(2) === id(4) ? [id(0), id(1), id(2), id(5)] : [id(0), id(4), id(1), id(2)]
    q.forEach((v, k) => v.fromBufferAttribute(p, ring[k]))
    // Every patch of the skin has four corners, and is folded along its shorter diagonal.
    for (const three of q[0].distanceToSquared(q[2]) <= q[1].distanceToSquared(q[3]) + 1e-7 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]]) {
      const v = three.map((k) => q[k]); n.copy(v[1]).sub(v[0]).cross(e.copy(v[2]).sub(v[0])); if (n.lengthSq() < 1e-14) continue; n.normalize(); at.copy(v[0]).add(v[1]).add(v[2]).divideScalar(3)
      const hex = hue(at, n, THREE.MathUtils.clamp(clay.at(at.x + n.x * 0.04, at.y + n.y * 0.04, at.z + n.z * 0.04) / 0.04, 0, 1))
      const [a, b, c] = v.map((w): P => { e.copy(w).applyMatrix4(to); return [e.x, e.y, e.z] }); s.tri(a, b, c, [hex, 0])
    }
  }
  g.dispose(); return s
}
/** A roll of cloth, a belt or a wreath: a ring round the body, higher on his left by `tilt`. */
export function ring(clay: Clay, [x, y, z]: P, wide: number, deep: number, r: number, soft = 0.012, tilt = 0, n = 14) {
  const at = (i: number): P => { const a = (i / n) * Math.PI * 2; return [x + Math.sin(a) * wide, y + Math.sin(a) * tilt, z + Math.cos(a) * deep] }
  for (let i = 0; i < n; i++) clay.bone(at(i), at(i + 1), r, r, soft)
}
/** A boot with a turned cuff, from below the knee. `turn`: where it points. */
export function boot(clay: Clay, knee: P, foot: P, turn: number, ground = 0) {
  const to = (y: number, far: number): P => [foot[0] + Math.sin(turn) * far, y + ground, foot[2] + Math.cos(turn) * far], top = lerp(knee, foot, 0.16)
  clay.bone(top, foot, 0.066, 0.05, 0.03).egg(plus(lerp(knee, foot, 0.36), 0, 0, -0.024), [0.056, 0.11, 0.05], 0.03).bone(lerp(knee, foot, 0.1), lerp(knee, foot, 0.24), 0.082, 0.076, 0.008)
  clay.bone(to(0.085, 0), to(0.046, 0.15), 0.054, 0.044, 0.03).bone(to(0.05, 0), to(0.038, -0.05), 0.046, 0.038, 0.02).bone(to(0.014, -0.05), to(0.014, 0.17), 0.05, 0.05, 0.006)
}
const mixed = new THREE.Color()
/** Stone that has stood in the water: dark in the folds, pale where it is worn, and green on what looks up. */
export function worn(stone: string, deep: string, pale: string, moss?: string) {
  const [a, b, c, d] = [stone, deep, pale, moss ?? stone].map((hex) => new THREE.Color(hex))
  return (at: THREE.Vector3, n: THREE.Vector3, open: number) => {
    const old = fbm(at.x * 3.2 + 7, at.y * 3.2, at.z * 3.2, 5)
    mixed.copy(a).lerp(c, THREE.MathUtils.clamp((old - 0.35) * 1.6, 0, 0.8)).lerp(b, (1 - open) * 0.75)
    if (moss) mixed.lerp(d, THREE.MathUtils.clamp((old - 0.5) * 3 + Math.max(0, n.y) * 0.3 - 0.1, 0, 0.6))
    return `#${mixed.getHexString()}`
  }
}
/** From the measures of the clay to a place: how large, and where his feet stand. */
export const placed = (size: number, x: number, y: number, z: number, turn = 0) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeScale(size, size, size))
/** Both hands, each on its own fine grid. */
export function hands(s: Solid, arms: [a: P, b: P, h: P, x: number][], hue: Parameters<typeof cast>[5], to: THREE.Matrix4, open = false, cell = 0.025) {
  for (const [, b, h, x] of arms) { const f = new Clay(); hand(f, b, h, x, open); cast(s, f, plus(h, -0.18, -0.18, -0.18), plus(h, 0.18, 0.18, 0.18), cell, hue, to) }
}
