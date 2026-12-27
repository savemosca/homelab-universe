import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fbm, seeded } from '../../../shared/rules/random.ts'
import { Clay } from './sculpt.ts'
import { still, Solid, type P } from './solid.ts'
import { TEMPLE } from './solids.ts'

/** Two warriors of bronze, lying in the sand as two were found off Riace in 1972, and what is left of a temple. Our own shapes, after the pose of the old ones. */
const one = (make: () => THREE.BufferGeometry) => { let kept: THREE.BufferGeometry | undefined; return () => (kept ??= make()) }
const V = (p: P) => new THREE.Vector3(...p), mix = new THREE.Color(), n = new THREE.Vector3(), e = new THREE.Vector3()
const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], plus = (a: P, x: number, y: number, z: number): P => [a[0] + x, a[1] + y, a[2] + z]

/** Metal that has lain in the sea: bare where sand rubs it, black in the folds, green wherever something could settle. */
function patina(clay: Clay, g: THREE.BufferGeometry, up: THREE.Vector3, spots: [at: P, r: number, hex: string][] = []) {
  // Flat faces of one colour each, as everything else in the tank.
  const f = g.toNonIndexed(), p = f.getAttribute('position'), color = new Float32Array(p.count * 3), green = new THREE.Color('#4c9c86'), black = new THREE.Color('#1d1a12'), bare = new THREE.Color('#c08a48'), at = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); g.dispose()
  for (let i = 0; i < p.count; i += 3) {
    at.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); n.copy(b).sub(at).cross(e.copy(c).sub(at)).normalize(); const { x, y, z } = at.add(b).add(c).divideScalar(3)
    const open = THREE.MathUtils.clamp(clay.at(x + n.x * 0.04, y + n.y * 0.04, z + n.z * 0.04) / 0.04, 0, 1), old = fbm(x * 3.4 + 4, y * 3.4, z * 3.4, 5)
    mix.set('#7d5228').lerp(bare, THREE.MathUtils.smoothstep(open, 0.85, 1) * 0.3).lerp(green, THREE.MathUtils.clamp((old - 0.44) * 4.5 + Math.max(0, n.dot(up)) * 0.22, 0, 0.9)).lerp(black, (1 - open) * 0.7)
    for (const [spot, r, hex] of spots) if (Math.hypot(x - spot[0], y - spot[1], z - spot[2]) < r) mix.set(hex)
    for (let k = 0; k < 3; k++) mix.toArray(color, (i + k) * 3)
  }
  f.computeVertexNormals(); f.setAttribute('color', new THREE.BufferAttribute(color, 3)); return f
}

/** One of them, two metres tall, standing, with his right at -x. The weight is on the right leg, the left is let go. */
export function warrior(second: boolean, up: THREE.Vector3) {
  const body = new Clay(), r = seeded(second ? 5 : 9), out: THREE.BufferGeometry[] = [], cell = 0.044, fine = 0.0195
  const skin = (clay: Clay, low: P, high: P, size: number, spots?: [P, number, string][]) => { out.push(patina(clay, clay.skin(low, high, size), up, spots)) }
  // Trunk: chest over a narrow waist, and what lies on it.
  body.egg([0, 1.33, -0.005], [0.172, 0.2, 0.115]).egg([0, 1.12, 0], [0.138, 0.17, 0.095], 0.06).egg([0, 0.97, -0.005], [0.165, 0.115, 0.112], 0.05).bone([-0.17, 1.475, -0.02], [0.17, 1.495, -0.02], 0.055, 0.055, 0.05).bone([0, 1.5, -0.03], [0, 1.6, -0.012], 0.075, 0.056, 0.05)
  body.eggs([0.082, 1.385, 0.072], [0.092, 0.068, 0.045], 0.018, [0.1, 0.25, 0.12]).eggs([0.128, 1.25, -0.035], [0.05, 0.16, 0.07], 0.03, [0, 0, -0.14]).eggs([0.07, 1.4, -0.085], [0.07, 0.1, 0.035], 0.03).eggs([0.128, 1.045, 0.015], [0.045, 0.055, 0.075], 0.02).eggs([0.082, 0.93, -0.075], [0.085, 0.098, 0.08], 0.02)
  for (let i = 0; i < 3; i++) body.eggs([0.036, 1.085 + i * 0.066, 0.083 + i * 0.006], [0.033, 0.031, 0.022], 0.012)
  for (let i = 0; i < 3; i++) body.eggs([0.122 - i * 0.008, 1.235 - i * 0.045, 0.07 - i * 0.004], [0.03, 0.014, 0.03], 0.012, [0, 0.5, 0.35])
  body.egg([0, 1.25, 0.128], [0.006, 0.17, 0.02], 0.02, [0, 0, 0], true).egg([0, 1.25, -0.128], [0.009, 0.24, 0.03], 0.03, [0, 0, 0], true).egg([0, 1.05, 0.102], [0.009, 0.011, 0.02], 0.01, [0, 0, 0], true)
  body.bone([0.02, 1.512, 0.045], [0.18, 1.515, 0], 0.013, 0.014, 0.02).bone([-0.02, 1.512, 0.045], [-0.18, 1.495, 0], 0.013, 0.014, 0.02)
  // Legs.
  for (const [hip, knee, foot, x] of [[[-0.09, 0.95, 0], [-0.115, 0.53, 0.025], [-0.12, 0.1, -0.025], -1], [[0.092, 0.94, 0.005], [0.18, 0.525, 0.14], [0.225, 0.11, 0.045], 1]] as [P, P, P, number][]) {
    body.bone(hip, knee, 0.088, 0.053, 0.04).egg(plus(lerp(hip, knee, 0.42), x * 0.032, 0, 0.035), [0.052, 0.17, 0.05], 0.03).egg(plus(lerp(hip, knee, 0.74), -x * 0.03, 0, 0.028), [0.036, 0.075, 0.036], 0.02).egg(plus(lerp(hip, knee, 0.5), 0, 0, -0.045), [0.055, 0.17, 0.045], 0.03)
    body.egg(plus(knee, 0, 0.004, 0.036), [0.034, 0.042, 0.026], 0.018).bone(knee, foot, 0.048, 0.031, 0.03).egg(plus(lerp(knee, foot, 0.3), x * 0.013, 0, -0.034), [0.036, 0.1, 0.036], 0.025).egg(plus(lerp(knee, foot, 0.33), -x * 0.02, 0, -0.03), [0.034, 0.105, 0.036], 0.025).bone(plus(lerp(knee, foot, 0.12), 0, 0, 0.03), plus(foot, 0, 0.03, 0.018), 0.016, 0.012, 0.03)
    const turn = x < 0 ? -0.18 : 0.42, to = (side: number, y: number, far: number): P => [foot[0] + Math.cos(turn) * side + Math.sin(turn) * far, y, foot[2] - Math.sin(turn) * side + Math.cos(turn) * far]
    body.bone(to(0, 0.09, 0), to(0, 0.04, -0.045), 0.034, 0.034, 0.03).bone(to(0, 0.085, 0.02), to(-x * 0.006, 0.036, 0.15), 0.036, 0.03, 0.03).bone(to(x * 0.024, 0.03, 0.03), to(x * 0.03, 0.026, 0.13), 0.026, 0.024, 0.03).egg(to(-0.036, 0.095, -0.002), [0.013, 0.015, 0.015], 0.012).egg(to(0.036, 0.09, -0.002), [0.013, 0.015, 0.015], 0.012)
    for (let i = 0; i < 5; i++) body.bone(to(-x * (0.034 - i * 0.018), 0.03, 0.155 - i * 0.007), to(-x * (0.036 - i * 0.02), 0.018, 0.205 - i * 0.012 - (i === 0 ? 0.005 : 0)), i ? 0.0125 : 0.018, i ? 0.011 : 0.016, 0.008)
  }
  // Arms: the left one held a shield, the right one a spear.
  const arms: [P, P, P, number][] = [[[0.222, 1.462, -0.01], [0.305, 1.17, -0.06], [0.325, 1.235, 0.19], 1], [[-0.215, 1.44, -0.01], [-0.29, 1.125, -0.055], second ? [-0.325, 0.935, 0.12] : [-0.3, 0.87, 0.02], -1]]
  for (const [a, b, h, x] of arms) {
    body.egg(plus(a, x * 0.008, -0.02, 0), [0.064, 0.088, 0.066], 0.022, [0, 0, x * 0.2]).bone(a, b, 0.05, 0.038, 0.03).egg(plus(lerp(a, b, 0.55), 0, 0, 0.022), [0.036, 0.085, 0.032], 0.015).egg(plus(lerp(a, b, 0.5), x * 0.01, 0, -0.026), [0.036, 0.1, 0.03], 0.018).bone(b, h, 0.041, 0.024, 0.025)
    const d = V(h).sub(V(b)).normalize(), q = lerp(b, h, 0.28); body.egg(plus(q, x * 0.012, 0.008, 0), [0.036, 0.036, 0.036], 0.04).bone(plus(b, x * 0.012, 0, 0), plus(q, x * 0.015, 0.012, 0), 0.03, 0.03, 0.03)
    // Hands, half closed round what is no longer there.
    const f = new Clay(), side = new THREE.Vector3(x, 0, 0).cross(d).normalize(), palm = new THREE.Vector3().crossVectors(d, side).normalize(), on = (far: number, along: number, bent: number): P => V(h).addScaledVector(d, far).addScaledVector(side, along).addScaledVector(palm, -bent).toArray() as P
    f.bone(on(-0.05, 0, 0), on(0.012, 0, 0), 0.0245, 0.024, 0.02).bone(on(0.03, -0.02, 0), on(0.075, -0.024, 0.004), 0.021, 0.018, 0.02).bone(on(0.03, 0.018, 0), on(0.075, 0.024, 0.004), 0.021, 0.018, 0.02)
    for (let i = 0; i < 4; i++) { const w = -0.034 + i * 0.022, l = [0.9, 1.06, 1, 0.8][i]; f.bone(on(0.085, w, 0.004), on(0.085 + 0.034 * l, w, 0.016), 0.0118, 0.011, 0.006).bone(on(0.085 + 0.034 * l, w, 0.016), on(0.085 + 0.032 * l, w, 0.046), 0.011, 0.01, 0.006).bone(on(0.085 + 0.032 * l, w, 0.046), on(0.07, w, 0.058), 0.01, 0.0085, 0.006) }
    f.bone(on(0.02, x * 0.03, 0.006), on(0.062, x * 0.052, 0.03), 0.015, 0.0125, 0.012).bone(on(0.062, x * 0.052, 0.03), on(0.088, x * 0.036, 0.05), 0.012, 0.01, 0.006)
    skin(f, plus(h, -0.17, -0.17, -0.17), plus(h, 0.17, 0.17, 0.17), fine)
  }
  // A cloth round the hips, in folds.
  const cloth = new Clay(); cloth.egg([0, 0.965, -0.005], [0.186, 0.075, 0.134], 0.03).egg([0.005, 0.87, 0.008], [0.2, 0.12, 0.145], 0.05)
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2 + r() * 0.12, w = 0.186 + r() * 0.012, deep = 0.133 + r() * 0.012; cloth.bone([Math.sin(a) * w * 0.94, 0.985 + r() * 0.02, Math.cos(a) * deep * 0.92], [Math.sin(a + 0.1) * (w + 0.016), 0.775 - r() * 0.035, Math.cos(a + 0.1) * (deep + 0.016)], 0.009, 0.015, 0.016) }
  cloth.bone([-0.15, 1.02, 0.07], [0.05, 0.99, 0.135], 0.016, 0.02, 0.012).bone([0.05, 0.99, 0.135], [0.17, 1.015, 0.05], 0.02, 0.016, 0.012).bone([0.05, 0.98, 0.145], [0.075, 0.8, 0.165], 0.018, 0.026, 0.015)
  skin(cloth, [-0.27, 0.7, -0.22], [0.27, 1.07, 0.24], cell); skin(body, [-0.42, -0.02, -0.2], [0.42, 1.62, 0.36], cell)
  // Head.
  const h = new Clay(); h.bone([0, 1.5, -0.03], [0, 1.64, -0.004], 0.066, 0.054, 0.03).bone([0.055, 1.66, -0.02], [0.012, 1.52, 0.04], 0.013, 0.012, 0.018).bone([-0.055, 1.66, -0.02], [-0.012, 1.52, 0.04], 0.013, 0.012, 0.018)
  h.egg([0, 1.768, -0.012], [0.076, 0.088, 0.094]).egg([0, 1.712, 0.034], [0.056, 0.084, 0.056], 0.03).egg([0, 1.655, 0.046], [0.036, 0.026, 0.034], 0.025).eggs([0.041, 1.712, 0.062], [0.021, 0.013, 0.02], 0.015)
  h.eggs([0.0315, 1.736, 0.098], [0.02, 0.0125, 0.017], 0.012, [0, 0, 0], true).eggs([0.0315, 1.735, 0.08], [0.0155, 0.0085, 0.0125], 0.004).bone([0.012, 1.757, 0.092], [0.05, 1.755, 0.072], 0.0075, 0.007, 0.01).bone([-0.012, 1.757, 0.092], [-0.05, 1.755, 0.072], 0.0075, 0.007, 0.01)
  h.bone([0, 1.762, 0.088], [0, 1.708, 0.112], 0.008, 0.0115, 0.01).eggs([0.0105, 1.704, 0.1], [0.0085, 0.007, 0.01], 0.006).bone([-0.015, 1.682, 0.09], [0.015, 1.682, 0.09], 0.0065, 0.0065, 0.004).bone([-0.013, 1.67, 0.089], [0.013, 1.67, 0.089], 0.0075, 0.0075, 0.004).eggs([0.077, 1.722, -0.006], [0.009, 0.027, 0.016], 0.008, [0, 0.3, 0])
  // The beard and the hair are locks, each a curl of its own.
  const lock = (from: P, to: P, w: number) => { const mid = lerp(from, to, 0.5), bend = (r() - 0.5) * 0.018; h.bone(from, plus(mid, bend, 0, 0.004), w, w * 0.95, 0.005).bone(plus(mid, bend, 0, 0.004), to, w * 0.95, w * 0.45, 0.005) }
  for (let row = 0; row < 3; row++) for (let i = 0; i < 11 - row; i++) { const a = (i / (10 - row) - 0.5) * (2.7 - row * 0.5), y = 1.68 - row * 0.02 - Math.cos(a) * 0.016, w = 0.066 - row * 0.006; lock([Math.sin(a) * w, y, Math.cos(a) * w * 0.8 + 0.035], [Math.sin(a) * (w * 0.92), y - 0.036 - Math.cos(a) * 0.032, Math.cos(a) * w * 0.86 + 0.042], 0.0125) }
  lock([-0.004, 1.692, 0.1], [-0.036, 1.675, 0.084], 0.0068); lock([0.004, 1.692, 0.1], [0.036, 1.675, 0.084], 0.0068)
  for (let row = 0; row < (second ? 2 : 6); row++) for (let i = 0; i < 15 - row; i++) { const span = row < 2 ? 3.9 : 5.6, a = Math.PI + (i / (14 - row) - 0.5) * span, t = row * 0.27 - 0.28, w = Math.cos(t), p = (k: number, dy: number): P => [Math.sin(a) * 0.079 * w * k, 1.772 + Math.sin(t) * 0.09 * k + dy, Math.cos(a) * 0.096 * w * k - 0.012]; lock(p(1, 0.012), row < 2 ? p(1.14, -0.05) : p(1.08, -0.026), 0.0125) }
  if (second) {
    // The helmet is pushed back on his head.
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, 0, 0)), from = h.lumps.length; h.egg([0, 1.805, -0.022], [0.1, 0.122, 0.128], 0.004).bone([0, 1.79, 0.112], [0, 1.87, 0.09], 0.0075, 0.006, 0.01).egg([0, 1.72, -0.115], [0.075, 0.035, 0.05], 0.03)
    h.spin(from, q, [0, 1.79, -0.02])
  } else for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, at = (b: number): P => [Math.sin(b) * 0.085, 1.79 + Math.cos(b) * 0.012, Math.cos(b) * 0.102 - 0.012]; h.bone(at(a), at(a + 0.25), 0.0068, 0.0068, 0.004) }
  const nod = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), second ? -0.22 : -0.5), about: P = [0, 1.6, -0.01], face = (p: P) => V(p).sub(V(about)).applyQuaternion(nod).add(V(about)).toArray() as P
  h.spin(3, nod, about)
  // Theirs had eyes of white stone and lips of copper, and still have.
  skin(h, [-0.17, 1.55, -0.2], [0.17, 2, 0.2], fine, [...[-1, 1].flatMap((x): [P, number, string][] => [[face([x * 0.0315, 1.735, 0.092]), 0.017, '#77704f']]), [face([0, 1.676, 0.099]), 0.013, '#b0623c']])
  const all = mergeGeometries(out)!; for (const g of out) g.dispose(); return all
}

const SIZE = 2.7
/** How each lies: turned on the sand, rolled about his own length, his feet lower than his head, and how high the middle of his body is over the sand. */
const LIE = [{ yaw: 1.3, roll: -0.22, tip: 0.1, high: 0.17 }, { yaw: 2.35, roll: -0.8, tip: 0.1, high: -0.04 }]
/** Both of them where the sea left them, half in the sand, from the middle of the place. */
export const bronzes = one(() => {
  const both = LIE.map(({ yaw, roll, tip, high }, i) => {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tip - Math.PI / 2, 0, 0))).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), roll))
    const g = warrior(i === 1, new THREE.Vector3(0, 1, 0).applyQuaternion(q.clone().invert())).translate(0, -1, 0); g.scale(SIZE, SIZE, SIZE); g.applyQuaternion(q); return g.translate(TEMPLE[i][0], high, TEMPLE[i][1])
  })
  const all = mergeGeometries(both)!; for (const g of both) g.dispose(); return all
})

/** Stone that has lain there for as long. */
function weathered(s: Solid, g: THREE.BufferGeometry, base: string) {
  const f = g.index ? g.toNonIndexed() : g, p = f.getAttribute('position'), at = (i: number): P => [p.getX(i), p.getY(i), p.getZ(i)]
  for (let i = 0; i < p.count; i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2); n.copy(V(b)).sub(e.copy(V(a))).cross(V(c).sub(e)).normalize()
    const moss = THREE.MathUtils.clamp((fbm(a[0] * 1.9 + 4, a[1] * 1.3, a[2] * 1.9, 5) - 0.36) * 3 + Math.max(0, n.y) * 0.45, 0, 1) * 0.7
    s.tri(a, b, c, [`#${mix.set(base).lerp(new THREE.Color('#5fae94'), moss).getHexString()}`, 0], still)
  }
  g.dispose(); f.dispose()
}
/** What is left of the temple and of the ship that carried them. Its foot is at 0. */
export const temple = one(() => {
  const s = new Solid(), r = seeded(1972), stone = (g: THREE.BufferGeometry, hex = '#8f9a8c') => weathered(s, g, hex)
  // Doric: no foot, sharp flutes, a cushion under a slab. A stump leans where it stood, and the rest lies in the line in which it fell.
  const N = 40, TAU = Math.PI * 2, drum = (low: number, high: number, r0: number, r1: number, broken = 0) => {
    const pos: number[] = [], at = (i: number, k: number): P => { const a = (i / N) * TAU, q = (r0 + (r1 - r0) * k) * (i % 2 ? 0.9 : 1), y = low + (high - low) * k + (k === 1 ? broken * (Math.sin(a + 1) * 0.5 + (fbm(Math.cos(a) * 2 + 7, 1, Math.sin(a) * 2, 5) - 0.5) * 1.6) : 0); return [Math.cos(a) * q, y, Math.sin(a) * q] }
    for (let i = 0; i < N; i++) { const [a, b, c, d] = [at(i, 0), at(i, 1), at(i + 1, 1), at(i + 1, 0)]; pos.push(...a, ...b, ...c, ...a, ...c, ...d, ...b, 0, high - broken * 0.25, 0, ...c, ...a, ...d, 0, low, 0) }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  }
  const [cx, cz] = TEMPLE[2], lean = (g: THREE.BufferGeometry) => stone(g.rotateZ(-0.36).rotateX(0.2).translate(cx, -0.5, cz))
  lean(new THREE.BoxGeometry(2.8, 0.7, 2.8, 3, 1, 3).rotateY(0.3)); lean(drum(0.35, 2.3, 0.9, 0.86)); lean(drum(2.34, 3.7, 0.855, 0.82, 0.8))
  for (const [x, z, l, turn, deep] of [[0.7, -3.1, 1.9, 0.12, 0.42], [-1.55, -2.75, 1.7, 0.32, 0.3], [-3.6, -2.1, 1.3, 0.75, 0.1]]) stone(drum(-l / 2, l / 2, 0.8, 0.77, 0.12).rotateY(r() * 6).rotateZ(Math.PI / 2 + (r() - 0.5) * 0.14).rotateY(turn).translate(x, deep, z))
  const fallen = (g: THREE.BufferGeometry) => stone(g.rotateZ(1.15).rotateY(0.9).translate(-3.3, 0.2, 3.2))
  fallen(new THREE.LatheGeometry([[0.001, -0.3], [0.74, -0.3], [0.78, -0.1], [1.05, 0.2], [1.05, 0.3], [0.001, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 18)); fallen(new THREE.BoxGeometry(2.1, 0.38, 2.1, 3, 1, 3).translate(0, 0.49, 0))
  // Jars of the cargo, up to their shoulders in the sand.
  for (const [x, z, a, b] of [[4.5, 1.3, 1.2, 0.5], [3.8, 2.5, 0.5, 2.3], [4.4, 2.6, 1.45, 4]]) { const jar = (g: THREE.BufferGeometry) => stone(g.rotateZ(a).rotateY(b).translate(x, 0.12, z), '#b0785a'); jar(new THREE.LatheGeometry([[0.02, -0.75], [0.16, -0.5], [0.34, 0], [0.36, 0.3], [0.16, 0.58], [0.11, 0.9], [0.16, 0.95], [0.1, 0.94]].map(([x, y]) => new THREE.Vector2(x, y)), 12)); for (const q of [-1, 1]) jar(new THREE.TorusGeometry(0.17, 0.035, 4, 8, Math.PI).rotateZ(-q * Math.PI / 2).translate(q * 0.12, 0.62, 0)) }
  // Sand has drifted against all of it.
  for (const [x, z, w, d, turn] of [[-3, 0.75, 1.5, 0.5, 0.25], [1, 2.9, 1.3, 0.45, 0.8], [3.3, -1, 1.4, 0.8, 0.2], [-1.2, -2.1, 2, 0.6, 0.2]]) { const g = new THREE.SphereGeometry(1, 12, 6).scale(w, 0.2 + r() * 0.1, d).rotateY(turn).translate(x, -0.02, z); s.add(g, ['#58737c', 0]) }
  return s.build()
})
