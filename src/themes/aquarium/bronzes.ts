import * as THREE from 'three'
import { fbm, seeded } from '../../../shared/rules/random.ts'
import { still, Solid, type P } from './solid.ts'
import { TEMPLE } from './solids.ts'

const one = (make: () => THREE.BufferGeometry) => { let kept: THREE.BufferGeometry | undefined; return () => (kept ??= make()) }
/** Two warriors of bronze, as two were found off Riace in 1972, and what is left of a temple. Our own shapes, after the pose of the old ones. */

const V = (p: P) => new THREE.Vector3(...p), UP = new THREE.Vector3(0, 1, 0), mix = new THREE.Color(), n = new THREE.Vector3(), e = new THREE.Vector3()
/** Metal that has lain in the sea: brown where it was rubbed, green in every hollow and wherever something could settle. */
function cast(s: Solid, g: THREE.BufferGeometry, base = '#85602f', green = 0.8) {
  const f = g.index ? g.toNonIndexed() : g, p = f.getAttribute('position'), at = (i: number): P => [p.getX(i), p.getY(i), p.getZ(i)]
  for (let i = 0; i < p.count; i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2); n.copy(V(b)).sub(e.copy(V(a))).cross(V(c).sub(e)).normalize()
    const rust = THREE.MathUtils.clamp((fbm(a[0] * 1.9 + 4, a[1] * 1.3, a[2] * 1.9, 5) - 0.36) * 3 + Math.max(0, n.y) * 0.45, 0, 1) * green
    s.tri(a, b, c, [`#${mix.set(base).lerp(new THREE.Color('#5fae94'), rust).getHexString()}`, 0], still)
  }
  g.dispose(); f.dispose()
}
/** A limb from one joint to the next, thick in the middle where the muscle is. */
const limb = (a: P, b: P, ra: number, rb: number, belly = 1.12) => {
  const d = V(b).sub(V(a)), l = d.length(), pts = [[0, 0.001], [0, ra * 0.8], [0.06, ra], [0.32, Math.max(ra, rb) * belly], [0.7, (ra + rb) * 0.5], [0.95, rb], [1, rb * 0.75], [1, 0.001]].map(([y, r]) => new THREE.Vector2(r, y * l))
  return new THREE.LatheGeometry(pts, 9).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())).translate(...a)
}
const ball = (at: P, r: number, by: P = [1, 1, 1], detail = 1) => new THREE.IcosahedronGeometry(r, detail).scale(...by).translate(...at)
/** Skin over ovals one above the other. */
const trunk = (rings: [x: number, y: number, z: number, wide: number, deep: number, turn: number][]) => {
  const N = 14, pos: number[] = [], at = rings.map(([x, y, z, w, d, turn]) => Array.from({ length: N }, (_, i): P => { const a = (i / N) * Math.PI * 2, u = Math.cos(a) * w, v = Math.sin(a) * d; return [x + u * Math.cos(turn) + v * Math.sin(turn), y, z - u * Math.sin(turn) + v * Math.cos(turn)] }))
  for (let r = 0; r + 1 < at.length; r++) for (let i = 0; i < N; i++) { const j = (i + 1) % N; pos.push(...at[r][i], ...at[r + 1][i], ...at[r + 1][j], ...at[r][i], ...at[r + 1][j], ...at[r][j]) }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
}

/** One of them, two metres tall and life size. The weight is on the right leg, the left is let go, and hip and shoulders lean against one another. */
function warrior(s: Solid, second: boolean) {
  const m = (g: THREE.BufferGeometry, base?: string, green?: number) => cast(s, g, base, green), r = seeded(second ? 5 : 9)
  // Their right is at -x. Legs.
  m(limb([-0.11, 0.99, 0], [-0.13, 0.53, 0.02], 0.105, 0.066)); m(limb([-0.13, 0.53, 0.02], [-0.12, 0.1, -0.03], 0.064, 0.042, 1.18))
  m(limb([0.12, 0.96, 0.01], [0.2, 0.52, 0.14], 0.103, 0.064)); m(limb([0.2, 0.52, 0.14], [0.24, 0.1, 0.06], 0.062, 0.041, 1.18))
  for (const [x, z, turn] of [[-0.12, 0.03, -0.15], [0.25, 0.13, 0.4]] as const) { m(new THREE.BoxGeometry(0.095, 0.07, 0.27, 2, 1, 3).rotateY(turn).translate(x, 0.05, z)); m(ball([x - Math.sin(turn) * 0.09, 0.07, z - Math.cos(turn) * 0.09], 0.055)) }
  m(ball([-0.13, 0.53, 0.05], 0.044)); m(ball([0.2, 0.53, 0.17], 0.044))
  // A cloth round the hips.
  m(trunk([[0.005, 0.8, 0.02, 0.2, 0.15, 0.1], [0, 0.9, 0.01, 0.208, 0.15, 0.08], [-0.01, 1, 0, 0.2, 0.142, 0.06], [-0.012, 1.02, 0, 0.17, 0.12, 0.05]]), '#6d5a35', 1)
  // Trunk: narrow at the waist, broad in the chest. Smooth where one does not look.
  m(trunk([[0, 0.9, 0, 0.12, 0.1, 0.06], [-0.01, 0.97, 0, 0.195, 0.135, 0.06], [-0.012, 1.06, -0.005, 0.18, 0.125, 0.04], [-0.01, 1.16, 0.005, 0.158, 0.11, 0], [0, 1.28, 0.01, 0.188, 0.128, -0.05], [0.01, 1.4, 0.005, 0.215, 0.14, -0.08], [0.012, 1.49, -0.01, 0.205, 0.12, -0.08], [0.01, 1.55, -0.015, 0.12, 0.08, -0.06], [0.01, 1.57, -0.015, 0.05, 0.05, 0]]))
  for (const x of [-0.095, 0.112]) m(ball([x, 1.41, 0.095], 0.09, [1.1, 0.74, 0.42], 2))
  for (let i = 0; i < 3; i++) for (const x of [-0.042, 0.04]) m(ball([x - 0.004, 1.07 + i * 0.072, 0.1 + i * 0.004], 0.043, [1, 0.9, 0.36], 1))
  for (const x of [-0.085, 0.08]) m(ball([x, 0.95, -0.085], 0.098, [0.95, 1, 0.75]))
  // Arms: the left one held a shield, the right one a spear.
  const L: P = [0.262, 1.475, 0], Le: P = [0.36, 1.17, -0.05], Lh: P = [0.37, 1.23, 0.23], R: P = [-0.238, 1.445, 0], Re: P = [-0.325, 1.12, -0.05], Rh: P = second ? [-0.35, 0.93, 0.15] : [-0.31, 0.86, 0.04]
  for (const [a, b, h] of [[L, Le, Lh], [R, Re, Rh]]) { m(ball(a, 0.072, [0.95, 1.1, 1], 2)); m(limb(a, b, 0.066, 0.048)); m(limb(b, h, 0.05, 0.034, 1.2)); m(ball(h, 0.05, [0.85, 1.1, 1])) }
  m(new THREE.TorusGeometry(0.075, 0.014, 4, 10).rotateY(Math.PI / 2).translate(0.365, 1.2, 0.06), '#5d4326')
  // Head, turned a little to the right.
  const turn = second ? -0.22 : -0.5, put = (g: THREE.BufferGeometry) => g.rotateY(turn).translate(0.01, 1.72, 0)
  m(limb([0.01, 1.52, -0.01], [0.01, 1.66, 0.01], 0.066, 0.058, 1))
  m(put(ball([0, 0.02, 0.005], 0.105, [0.86, 1.16, 1]))); m(put(new THREE.ConeGeometry(0.02, 0.055, 4).rotateX(-0.35).translate(0, 0.012, 0.108)))
  for (const x of [-0.037, 0.037]) { s.add(put(ball([x, 0.034, 0.09], 0.016, [1.25, 0.8, 0.7])), ['#efe9d6', 0]); s.add(put(ball([x, 0.034, 0.1], 0.0075, [1, 1, 0.7], 0)), ['#1c120a', 0]) }
  s.add(put(ball([0, -0.032, 0.099], 0.018, [1.5, 0.5, 0.6], 0)), ['#b5673f', 0])
  // Hair and beard in locks.
  const lock = (x: number, y: number, z: number, size: number) => m(put(ball([x, y, z], size, [1, 1.35, 1], 0)), '#5c4022', 0.8)
  for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 2.5, low = -0.075 - Math.cos(a) * 0.045; lock(Math.sin(a) * 0.078, low, Math.cos(a) * 0.076 + 0.012, 0.03 + r() * 0.008); if (!second && i % 2) lock(Math.sin(a) * 0.06, low - 0.045, Math.cos(a) * 0.07 + 0.012, 0.027) }
  if (second) {
    // The helmet is pushed back on his head.
    m(put(new THREE.SphereGeometry(0.125, 12, 7, 0, Math.PI * 2, 0, 1.75).scale(0.92, 1.25, 1.12).rotateX(-0.5).translate(0, 0.075, -0.025)), '#8a6536', 0.75)
    m(put(new THREE.CylinderGeometry(0.004, 0.02, 0.09, 4).rotateX(-0.95).translate(0, 0.135, 0.105)), '#8a6536', 0.75)
  } else {
    for (let k = 0; k < 4; k++) for (let i = 0; i < 11 - k * 2; i++) { const a = Math.PI + (i / (10 - k * 2 || 1) - 0.5) * (4.3 - k * 0.25), q = 0.1 - k * 0.019; lock(Math.sin(a) * q, -0.045 + k * 0.05, Math.cos(a) * q * 1.08 - 0.008, 0.031 + r() * 0.01) }
    m(put(ball([0, 0.115, -0.005], 0.082, [1, 0.62, 1.1])), '#5c4022', 0.8)
    m(put(new THREE.TorusGeometry(0.107, 0.011, 4, 16).rotateX(Math.PI / 2 - 0.12).scale(0.92, 1, 1.1).translate(0, 0.085, 0)), '#a97b42', 0.3)
  }
}

const SIZE = 2.55
/** Both of them on their plinths, and the column with what has fallen off it, from the middle of the place. Its foot is at 0. */
export const temple = one(() => {
  const s = new Solid(), r = seeded(1972), stone = (g: THREE.BufferGeometry, hex = '#c3c7b2') => cast(s, g, hex, 0.42)
  TEMPLE.slice(0, 2).forEach(([x, z], i) => {
    stone(new THREE.BoxGeometry(1.75, 1, 1.6, 3, 2, 3).rotateY(i ? -0.25 : 0.2).translate(x, 0, z), '#a7ad9c')
    const one = new Solid(); warrior(one, i === 1); const g = one.build()
    s.take(g, new THREE.Matrix4().makeRotationY(i ? -0.35 : 0.28).scale(new THREE.Vector3(SIZE, SIZE, SIZE)).setPosition(x, 0.48, z)); g.dispose()
  })
  // Doric: no foot, sharp flutes, a cushion under a slab. This one ends where it broke.
  const N = 40, TAU = Math.PI * 2, drum = (low: number, high: number, r0: number, r1: number, broken = 0) => {
    const pos: number[] = [], at = (i: number, k: number): P => { const a = (i / N) * TAU, q = (r0 + (r1 - r0) * k) * (i % 2 ? 0.9 : 1), y = low + (high - low) * k + (k === 1 ? broken * (Math.sin(a + 1) * 0.5 + (fbm(Math.cos(a) * 2 + 7, 1, Math.sin(a) * 2, 5) - 0.5) * 1.6) : 0); return [Math.cos(a) * q, y, Math.sin(a) * q] }
    for (let i = 0; i < N; i++) { const [a, b, c, d] = [at(i, 0), at(i, 1), at(i + 1, 1), at(i + 1, 0)]; pos.push(...a, ...b, ...c, ...a, ...c, ...d, ...b, 0, high - broken * 0.25, 0, ...c, ...a, ...d, 0, low, 0) }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  }
  const [cx, cz] = TEMPLE[2]
  stone(new THREE.BoxGeometry(3, 0.8, 3, 3, 1, 3).rotateY(0.3).translate(cx, 0.05, cz), '#a7ad9c'); stone(new THREE.BoxGeometry(2.4, 0.35, 2.4, 3, 1, 3).rotateY(0.3).translate(cx, 0.6, cz))
  for (const [low, high, a, b, cut] of [[0.77, 2.9, 0.9, 0.86, 0], [2.94, 5, 0.855, 0.81, 0], [5.04, 7, 0.805, 0.76, 0.8]]) stone(drum(low, high, a, b, cut).rotateY(low).translate(cx + (r() - 0.5) * 0.07, 0, cz + (r() - 0.5) * 0.07))
  // Its capital and a drum lie where they fell.
  stone(drum(0, 1.7, 0.76, 0.74, 0.2).rotateZ(Math.PI / 2).rotateY(0.7).translate(-0.4, 0.55, -2.3))
  const fallen = (g: THREE.BufferGeometry) => stone(g.rotateZ(0.5).rotateY(0.8).translate(3.4, 0.75, 1.9))
  fallen(new THREE.LatheGeometry([[0.001, -0.3], [0.74, -0.3], [0.78, -0.1], [1.05, 0.2], [1.05, 0.3], [0.001, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 18)); fallen(new THREE.BoxGeometry(2.2, 0.38, 2.2, 3, 1, 3).translate(0, 0.49, 0))
  return s.build()
})
