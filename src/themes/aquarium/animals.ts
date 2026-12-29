import * as THREE from 'three'
import type { Species } from './bay.ts'
import { coat, Solid, still, type Coat, type P, type Sway } from './solid.ts'

/** Every animal is about one long and looks towards +z. */
const wag = (k = 0.12): Sway => ([, , z]) => [0.012 + k * Math.max(0, 0.45 - z) ** 1.6, 0, 0]
const beat = (k = 0.1): Sway => ([, , z]) => [0, k * Math.max(0, 0.3 - z) ** 1.5, 0]
const FIN: Coat = ['#8f8f8f', 1], PALE: Coat = ['#fff4e0', 0.05], INK: Coat = ['#141b2c', 0.1]

const clown = () => { const w = wag()
  return new Solid().loft([[0.46, 0.02, 0.03], [0.4, 0.09, 0.12], [0.3, 0.13, 0.19], [0.256, 0.139, 0.205], [0.24, 0.142, 0.21], [0.12, 0.15, 0.235], [0.104, 0.15, 0.235], [0, 0.145, 0.235], [-0.054, 0.138, 0.223], [-0.07, 0.135, 0.22], [-0.2, 0.09, 0.15], [-0.216, 0.085, 0.14], [-0.26, 0.07, 0.11], [-0.33, 0.035, 0.08]], coat((r) => (r === 4 || r === 9 || r === 12 ? PALE : r === 3 || r === 5 || r === 8 || r === 10 ? INK : undefined)), w)
    .pair([[0.004, 0.17, -0.44], [0.004, 0.12, -0.55], [0.004, 0, -0.52], [0.004, 0, -0.495], [0.004, 0.105, -0.52], [0.004, 0.145, -0.44]], INK, w).pair([[0.004, -0.17, -0.44], [0.004, -0.12, -0.55], [0.004, 0, -0.52], [0.004, 0, -0.495], [0.004, -0.105, -0.52], [0.004, -0.145, -0.44]], INK, w)
    .pair([[0.004, 0.32, 0.12], [0.004, 0.27, 0], [0.004, 0.31, -0.1], [0.004, 0.22, -0.2], [0.004, 0.2, -0.18], [0.004, 0.28, -0.095], [0.004, 0.24, 0], [0.004, 0.29, 0.12]], INK, w)
    .fan([[0, 0.08, -0.32], [0, 0.17, -0.44], [0, 0.12, -0.55], [0, 0, -0.52], [0, -0.12, -0.55], [0, -0.17, -0.44], [0, -0.08, -0.32]], FIN, w)
    .fan([[0, 0.19, 0.2], [0, 0.32, 0.12], [0, 0.27, 0], [0, 0.31, -0.1], [0, 0.22, -0.2], [0, 0.12, -0.2]], FIN, w).fan([[0, -0.2, 0], [0, -0.32, -0.08], [0, -0.22, -0.2], [0, -0.12, -0.2]], FIN, w)
    .pair([[0.13, 0, 0.16], [0.27, 0.05, 0.05], [0.29, -0.05, 0], [0.24, -0.11, 0.03], [0.13, -0.06, 0.1]], FIN, w).eyes(0.105, 0.06, 0.345, 0.036, w).build() }
const angel = () => { const w = wag(0.09)
  return new Solid().loft([[0.42, 0.015, 0.02], [0.35, 0.05, 0.1], [0.25, 0.075, 0.22], [0.14, 0.085, 0.31], [0.05, 0.085, 0.34], [-0.06, 0.08, 0.33], [-0.14, 0.07, 0.27], [-0.24, 0.045, 0.14], [-0.3, 0.03, 0.08]], coat((r) => (r === 1 || r === 3 || r === 6 ? INK : r === 2 ? PALE : undefined)), w)
    .pair([[0.02, -0.26, 0.2], [0.035, -0.52, 0.09], [0.045, -0.8, -0.1], [0.03, -0.52, 0.06], [0.02, -0.28, 0.15]], PALE, w)
    .fan([[0, 0.3, 0.12], [0, 0.5, -0.12], [0, 0.72, -0.42], [0, 0.42, -0.26], [0, 0.18, -0.24]], FIN, w).fan([[0, -0.3, 0.12], [0, -0.5, -0.12], [0, -0.7, -0.4], [0, -0.4, -0.26], [0, -0.18, -0.24]], FIN, w)
    .fan([[0, 0.07, -0.29], [0, 0.18, -0.5], [0, 0, -0.44], [0, -0.18, -0.5], [0, -0.07, -0.29]], FIN, w).pair([[0.07, -0.04, 0.2], [0.2, -0.02, 0.06], [0.14, -0.12, 0.06]], FIN, w).eyes(0.055, 0.06, 0.29, 0.034, w).build() }
const sword = () => { const w = wag(0.13)
  return new Solid().loft([[0.72, 0.004, 0.004, 0.01], [0.42, 0.018, 0.02, 0.01], [0.36, 0.055, 0.07], [0.24, 0.09, 0.115], [0.08, 0.1, 0.13], [-0.08, 0.09, 0.115], [-0.24, 0.055, 0.07], [-0.38, 0.018, 0.022]], coat((r, a) => (r < 2 ? ['#cfd8dc', 0.2] : a > 0.05 && a < 0.45 && r % 2 ? ['#6a6a6a', 1] : undefined)), w)
    .fan([[0, 0.1, 0.24], [0, 0.23, 0.17], [0, 0.35, 0.05], [0, 0.22, 0.08], [0, 0.14, 0.02], [0, 0.11, -0.08]], FIN, w).fan([[0, 0.05, -0.25], [0, 0.09, -0.32], [0, 0.03, -0.31]], FIN, w).fan([[0, 0, -0.36], [0, 0.13, -0.45], [0, 0.29, -0.6], [0, 0.1, -0.49], [0, 0, -0.45], [0, -0.1, -0.49], [0, -0.29, -0.6], [0, -0.13, -0.45]], FIN, w).fan([[0, -0.09, -0.04], [0, -0.22, -0.16], [0, -0.07, -0.18]], FIN, w)
    .pair([[0.08, -0.04, 0.2], [0.27, -0.12, 0.02], [0.08, -0.06, 0.1]], FIN, w).eyes(0.052, 0.025, 0.33, 0.026, w).build() }
/** Never an app: it only comes as an attack. */
export const shark = () => { const w = wag(0.13)
  const s = new Solid().loft([[0.5, 0.015, 0.015, 0.02], [0.43, 0.06, 0.045, 0.015], [0.3, 0.1, 0.09], [0.14, 0.125, 0.125], [-0.02, 0.115, 0.12], [-0.18, 0.075, 0.08], [-0.32, 0.035, 0.042], [-0.4, 0.02, 0.03]], coat((_, a) => (a > 0.52 && a < 0.98 ? ['#f6f6f2', 0.06] : ['#b5b5b5', 1])), w)
    .fan([[0, 0.11, 0.1], [0, 0.32, -0.07], [0, 0.28, -0.11], [0, 0.1, -0.08]], FIN, w).fan([[0, 0.02, -0.38], [0, 0.28, -0.6], [0, 0.05, -0.47], [0, -0.14, -0.53]], FIN, w)
    .pair([[0.1, -0.04, 0.17], [0.36, -0.13, -0.05], [0.34, -0.13, -0.09], [0.1, -0.06, 0.02]], FIN, w).fan([[0, 0.05, -0.24], [0, 0.11, -0.32], [0, 0.03, -0.31]], FIN, w).eyes(0.066, 0.03, 0.37, 0.02, w)
  // Gills, and a grin.
  for (const z of [0.2, 0.17, 0.14]) s.pair([[0.121, 0.03, z], [0.123, -0.05, z - 0.01], [0.124, -0.05, z + 0.006]], INK, w)
  return s.pair([[0.0, -0.045, 0.42], [0.075, -0.035, 0.34], [0.02, -0.066, 0.38]], ['#ffffff', 0], w).build() }
const manta = () => { const flap: Sway = ([x]) => [0, 0.3 * x * x, 0], s = new Solid()
  s.loft([[0.3, 0.09, 0.02], [0.2, 0.14, 0.055], [0, 0.15, 0.07], [-0.2, 0.09, 0.045], [-0.34, 0.02, 0.015]], coat(), flap, 8)
  // Wings in strips, so that they bend.
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
    const x = (k: number) => side * (0.12 + k * 0.105), front = (k: number) => 0.24 - k * 0.012 - k * k * 0.0145, back = (k: number) => [-0.24, -0.15, -0.115, -0.115, -0.15, -0.215][k], c: Coat = i > 3 ? ['#8f8f8f', 1] : ['#b2b2b2', 1]
    s.tri([x(i), 0, front(i)], [x(i + 1), 0, front(i + 1)], [x(i), 0, back(i)], c, flap).tri([x(i + 1), 0, front(i + 1)], [x(i + 1), 0, back(i + 1)], [x(i), 0, back(i)], c, flap)
    s.tri([x(i), -0.02, front(i)], [x(i + 1), -0.004, front(i + 1)], [x(i), -0.02, back(i)], PALE, flap).tri([x(i + 1), -0.004, front(i + 1)], [x(i + 1), -0.004, back(i + 1)], [x(i), -0.02, back(i)], PALE, flap)
  }
  return s.pair([[0.07, 0, 0.28], [0.1, 0.01, 0.42], [0.13, 0, 0.27]], FIN, flap).fan([[0.012, 0, -0.32], [0, 0, -0.9], [-0.012, 0, -0.32]], FIN, ([, , z]) => [0.12 * Math.max(0, -z - 0.3), 0, 0]).pair([[0.05, 0.062, 0.02], [0.1, 0.06, -0.03], [0.05, 0.06, -0.08]], PALE, flap).eyes(0.115, 0.03, 0.25, 0.022, flap).build() }
const seahorse = () => { const s = new Solid(), w: Sway = ([, y]) => [0.06 * Math.max(0, 0.1 - y), 0, 0], bone: P[] = [[0, 0.3, 0.02], [0, 0.18, -0.03], [0, 0.04, -0.01], [0, -0.1, 0.05], [0, -0.24, 0.03], [0, -0.36, -0.03], [0, -0.45, 0.055], [0, -0.42, 0.15], [0, -0.34, 0.15], [0, -0.33, 0.095]], wide = [0.05, 0.085, 0.115, 0.105, 0.065, 0.045, 0.034, 0.026, 0.018, 0.009]
  // Keep the cross sections perpendicular to the spine through the curl.
  const rings = bone.map(([, y, z], i) => {
    const prev = bone[Math.max(0, i-1)], next = bone[Math.min(bone.length-1, i+1)]
    const dy = next[1]-prev[1], dz = next[2]-prev[2], length = Math.hypot(dy, dz)
    return Array.from({ length: 7 }, (_, j): P => {
      const angle = j * 2 * Math.PI / 7, depth = Math.sin(angle) * wide[i] * 1.15 / length
      return [Math.cos(angle)*wide[i], y - dz*depth, z + dy*depth]
    })
  })
  for (let i = 0; i + 1 < rings.length; i++) {
    const c: Coat = i % 2 ? ['#ffffff', 1] : ['#b9b9b9', 1]
    for (let k = 0; k < 7; k++) {
      const n = (k+1)%7
      s.fan([rings[i][k], rings[i+1][k], rings[i+1][n], rings[i][n]], c, w)
    }
  }
  s.fan(rings[rings.length-1], ['#ffffff', 1], w)
  return s.add(new THREE.IcosahedronGeometry(0.095, 1).scale(0.8, 0.95, 1.15).translate(0, 0.37, 0.05), ['#eeeeee', 1], w).add(new THREE.CylinderGeometry(0.022, 0.04, 0.17, 6).rotateX(Math.PI / 2 + 0.25).translate(0, 0.34, 0.2), ['#dddddd', 1], w)
    .fan([[0, 0.45, 0.02], [0.03, 0.54, 0.0], [0, 0.5, -0.02], [-0.03, 0.54, -0.04], [0, 0.42, -0.05]], PALE, w).fan([[0, 0.12, -0.085], [0, 0.1, -0.27], [0, -0.02, -0.25], [0, -0.05, -0.058]], ['#fff0c0', 0.4], ([, y, z]) => [w([0,y,z])[0] + 0.1 * Math.max(0, -z - 0.1), 0, 0]).eyes(0.07, 0.39, 0.09, 0.025, w).build() }
/** A coelacanth, which was dead for sixty million years until somebody caught one. */
const lungfish = () => { const w = wag(0.1), s = new Solid().loft([[0.45, 0.03, 0.04, -0.02], [0.37, 0.09, 0.1], [0.24, 0.12, 0.15], [0.06, 0.125, 0.165], [-0.12, 0.1, 0.14], [-0.28, 0.06, 0.1], [-0.4, 0.03, 0.09]], coat((r, a) => ((r * 5 + Math.floor(a * 10) * 3) % 7 === 0 ? ['#f2f2e6', 0.35] : undefined)), w)
  for (const [y, z, k] of [[0.15, 0.1, 1], [0.12, -0.14, 0.9], [-0.13, -0.12, -0.9]]) s.fan([[0, y, z], [0, y + 0.1 * k, z - 0.02], [0, y + 0.19 * k, z - 0.12], [0, y + 0.08 * k, z - 0.16]], FIN, w)
  return s.pair([[0.1, -0.06, 0.18], [0.24, -0.15, 0.1], [0.27, -0.2, 0], [0.16, -0.13, 0.05]], FIN, w).fan([[0, 0.09, -0.38], [0, 0.19, -0.48], [0, 0.07, -0.55], [0, 0, -0.62], [0, -0.07, -0.55], [0, -0.19, -0.48], [0, -0.09, -0.38]], FIN, w).eyes(0.09, 0.035, 0.36, 0.034, w).build() }
const whale = (horn: boolean) => { const b = beat(0.13), s = new Solid()
  s.loft([...(horn ? [[0.47, 0.05, 0.05, -0.01], [0.42, 0.12, 0.12], [0.3, 0.165, 0.165]] : [[0.5, 0.035, 0.03, -0.055], [0.45, 0.075, 0.05, -0.05], [0.425, 0.105, 0.115, 0.015], [0.36, 0.135, 0.155, 0.02], [0.27, 0.14, 0.14, 0]]) as [number, number, number, number?][], [0.12, 0.175, 0.175], [-0.06, 0.15, 0.145, 0.005], [-0.24, 0.085, 0.085, 0.015], [-0.38, 0.035, 0.035, 0.02], [-0.44, 0.02, 0.018, 0.02]], coat((r, a) => (a > 0.52 && a < 0.98 && r < (horn ? 4 : 6) ? (Math.floor(a * 20) % 2 ? ['#ffffff', 0.05] : ['#dfe6ea', 0.12]) : horn && (r * 7 + Math.floor(a * 10) * 5) % 6 === 0 ? ['#e8eef0', 0.3] : undefined)), b, 12)
    .pair([[0, 0.02, -0.41], [0.13, 0.02, -0.5], [0.27, 0.02, -0.6], [0.13, 0.02, -0.57], [0, 0.02, -0.51]], FIN, b).pair([[0.15, -0.07, 0.24], [0.3, -0.16, 0.12], [0.36, -0.2, 0], [0.25, -0.15, 0.04], [0.15, -0.09, 0.12]], FIN, b).fan([[0, 0.15, 0], [0, 0.17, -0.08], [0, 0.145, -0.16], [0, 0.1, -0.24], [0, 0.07, -0.24], [0, 0.1, -0.1]], FIN, b).eyes(horn ? 0.142 : 0.132, -0.015, horn ? 0.35 : 0.34, 0.021, b)
  if (horn) s.add(new THREE.ConeGeometry(0.018, 0.46, 5, 6).rotateX(Math.PI / 2).translate(0, 0.02, 0.69), ['#fff3d2', 0], b)
  return s.build() }
/** An ocean sunfish: a disc with two tall fins, which looks as if somebody forgot its tail. */
const sunfish = () => { const w: Sway = ([, y, z]) => [0.16 * Math.max(0, Math.abs(y) - 0.18) ** 1.3 + 0.03 * Math.max(0, -z), 0, 0]
  return new Solid().loft([[0.46, 0.035, 0.06, 0], [0.425, 0.066, 0.135, 0.01], [0.33, 0.096, 0.225, 0.01], [0.15, 0.12, 0.305], [-0.04, 0.105, 0.325], [-0.2, 0.07, 0.295], [-0.31, 0.035, 0.25], [-0.36, 0.012, 0.225]], coat((r, a) => (r < 6 && (r * 3 + Math.floor(a * 12) * 5) % 8 === 0 ? ['#f4f6f2', 0.25] : undefined)), w, 12)
    .fan([[0, 0.24, -0.08], [0, 0.46, -0.2], [0, 0.66, -0.33], [0, 0.62, -0.38], [0, 0.4, -0.34], [0, 0.2, -0.28]], FIN, w).fan([[0, -0.24, -0.08], [0, -0.46, -0.2], [0, -0.64, -0.33], [0, -0.6, -0.38], [0, -0.4, -0.34], [0, -0.2, -0.28]], FIN, w)
    .fan([[0, 0, -0.34], [0, 0.25, -0.32], [0, 0.22, -0.4], [0, 0.17, -0.4], [0, 0.13, -0.445], [0, 0.08, -0.43], [0, 0.04, -0.465], [0, 0, -0.445], [0, -0.04, -0.465], [0, -0.08, -0.43], [0, -0.13, -0.445], [0, -0.17, -0.4], [0, -0.22, -0.4], [0, -0.25, -0.32]], PALE, w).add(new THREE.IcosahedronGeometry(0.034).scale(0.8, 1.15, 0.8).translate(0, 0, 0.468), PALE, w).pair([[0.11, 0.03, 0.12], [0.2, 0.09, 0], [0.2, 0.01, -0.03], [0.11, -0.03, 0.05]], FIN, w).eyes(0.088, 0.07, 0.33, 0.026, w).build() }
/** A plesiosaur: a round body on four long paddles, a long neck, and a small, rather friendly head. */
const plesiosaur = () => { const nod: Sway = ([, , z]) => [0, 0.05 * Math.max(0, z - 0.2), 0], s = new Solid()
  const SKIN: Coat = ['#3b423f', 0.06], STRIPE: Coat = ['#282f31', 0.04], FLANK: Coat = ['#4d5049', 0.06], BELLY: Coat = ['#cbbfa6', 0.06], PADDLE: Coat = ['#30373a', 0.06], EDGE: Coat = ['#e0d2a6', 0.06], FLECK: Coat = ['#d3c18d', 0], MOUTH: Coat = ['#7d4a45', 0]
  // Both sides of it, each wound so that it faces `out`, as light and shade are painted on it.
  const both = (points: P[], out: P, c: Coat, sway: Sway) => { for (const side of [1, -1]) { const q = points.map(([x, y, z]): P => [x * side, y, z]), n = new THREE.Vector3(...q[1]).sub(new THREE.Vector3(...q[0])).cross(new THREE.Vector3(...q[2]).sub(new THREE.Vector3(...q[0]))); s.fan(n.dot(new THREE.Vector3(out[0] * side, out[1], out[2])) < 0 ? q.reverse() : q, c, sway) } }
  const spine: [number, number, number, number][] = [[0.57, 0.041, 0.043, 0.25], [0.5, 0.037, 0.043, 0.232], [0.4, 0.043, 0.052, 0.17], [0.3, 0.06, 0.07, 0.1], [0.21, 0.095, 0.1, 0.045], [0.1, 0.145, 0.138, 0.012], [-0.04, 0.17, 0.155, 0], [-0.18, 0.145, 0.13, 0], [-0.3, 0.088, 0.085, 0.005], [-0.42, 0.05, 0.053, 0.022], [-0.54, 0.03, 0.033, 0.055], [-0.68, 0.005, 0.007, 0.125]]
  const at = (z: number): [number, number, number, number] => { let i = 0; while (i < spine.length - 2 && z < spine[i + 1][0]) i++; const p = spine[i], q = spine[i + 1], t = (z - p[0]) / (q[0] - p[0]); return [z, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, p[3] + (q[3] - p[3]) * t] }
  // Every other ring begins a stripe, no two alike; some reach the flank, some only the back.
  const rings = [at(0.57)]; for (let k = 0; k < 14; k++) { const z = 0.535 - k * 0.083; rings.push(at(z), at(z - [0.019, 0.03, 0.023, 0.035][k % 4])) } rings.push(at(-0.68))
  s.loft(rings, (r, a) => { const i = Math.round(a * 10), side = i === 4 || i === 9, k = (r - 1) / 2; return i > 4 && i < 9 ? BELLY : r % 2 && (side ? k % 3 === 1 : !(k % 4 === 2 && (i === 0 || i === 3))) ? STRIPE : side ? FLANK : SKIN }, nod)
  // Flecks, each flat on one face of the skin.
  const corner = ([z, w, h, y]: [number, number, number, number], i: number) => { const a = ((i + 0.5) / 10) * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * w, Math.sin(a) * h + y, z) }
  for (let n = 0; n < 22; n++) { const r = 1 + n, i = [1, 0, 1, 9, 0][n % 5], A = corner(rings[r], i), B = corner(rings[r], i + 1), C = corner(rings[r + 1], i), mid = B.clone().add(C).multiplyScalar(0.5), along = C.clone().sub(A).normalize(), across = B.clone().sub(A).normalize(), out = across.clone().cross(along).normalize(), size = 0.004 + (n % 4) * 0.0011
    if (out.x < 0) out.negate()
    mid.addScaledVector(out, 0.0012); both(([[along, 1.3], [across, 1], [along, -1.3], [across, -1]] as const).map(([v, k]) => mid.clone().addScaledVector(v, k * size).toArray() as P), out.toArray() as P, FLECK, nod) }
  // The head, with its mouth a little open.
  s.loft([[0.77, 0.014, 0.01, 0.268], [0.74, 0.028, 0.018, 0.272], [0.67, 0.038, 0.028, 0.275], [0.61, 0.054, 0.044, 0.27], [0.55, 0.042, 0.043, 0.248]], (r, a) => (a > 0.55 && a < 0.75 ? MOUTH : r === 1 ? STRIPE : SKIN), nod)
    .loft([[0.75, 0.018, 0.008, 0.234], [0.67, 0.033, 0.013, 0.231], [0.55, 0.041, 0.022, 0.23]], (_, a) => (a > 0.05 && a < 0.45 ? MOUTH : BELLY), nod, 8)
  for (let i = 0; i < 4; i++) { const z = 0.745 - i * 0.024, x = 0.015 + i * 0.003, y = 0.266 - i * 0.001; s.pair([[x, y, z + 0.005], [x, y, z - 0.005], [x, 0.246, z]], ['#fff6dc', 0], nod) }
  for (const q of [-1, 1]) s.add(new THREE.IcosahedronGeometry(0.0125, 0).translate(q * 0.049, 0.286, 0.625), ['#b8ad89', 0], nod).add(new THREE.IcosahedronGeometry(0.008, 0).translate(q * 0.057, 0.286, 0.629), ['#07121c', 0], nod)
  // Paddles with some flesh in them, pale along the edge that cuts the water. They bend more towards the tip.
  const paddle = (x: number, z: number, k: number, back: number) => {
    const row: Sway = ([px]) => { const u = Math.max(0, (Math.abs(px) - x) / k); return [0, k * (0.28 * u + 0.2 * u * u), 0] }
    const cut = ([u, lead, trail, thick]: number[]): P[] => { const p = (v: number, y: number): P => [x + u * k, -0.055 - u * 0.3 * k + y * k, z + v * k - u * back], ridge = lead - (lead - trail) * 0.27; return [p(lead, 0), p(ridge, thick), p(trail, 0), p(ridge, -thick)] }
    const cuts = [[0, 0.03, -0.065, 0.023], [0.105, 0.044, -0.1, 0.025], [0.245, -0.012, -0.155, 0.019], [0.365, -0.13, -0.203, 0.01], [0.41, -0.22, -0.22, 0]].map(cut)
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const p = cuts[i], q = cuts[i + 1], n = (j + 1) % 4; both(i === 3 ? [p[j], q[j], p[n]] : [p[j], q[j], q[n], p[n]], [0.3, j < 2 ? 1 : -1, 0], j === 0 || j === 3 ? EDGE : PADDLE, row) } }
  paddle(0.105, 0.13, 1.03, 0); paddle(0.08, -0.17, 0.82, 0.25)
  return s.build() }
const octopus = () => { const s = new Solid()
  // The bag of its body hangs back over a narrower head, on which the eyes stand high.
  s.add(new THREE.IcosahedronGeometry(0.23, 2).scale(0.9, 1.1, 1.02).rotateX(-0.45).translate(0, 0.27, -0.11), ['#eeeeee', 1], ([, y]) => [0, 0.06 * Math.max(0, y - 0.1), 0]).add(new THREE.IcosahedronGeometry(0.165, 1).scale(1, 0.85, 1).translate(0, 0.06, 0.03), ['#d6d6d6', 1])
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2, n = 7
    // Thick at the root, thin at the tip, which curls up; pale below, where the suckers are.
    const ring = (i: number): P[] => { const r = 0.07 + i * 0.085, b = a + Math.sin(i * 0.85 + k) * 0.05 * i, t = 0.062 * (1 - i / n) ** 0.8 + 0.006, y = 0.01 - 0.045 * i + (i > 3 ? (i - 3) ** 2 * 0.026 : 0), X = Math.cos(b), Z = Math.sin(b); return [[X * r, y + t, Z * r], [X * r - Z * t, y - t * 0.5, Z * r + X * t], [X * r + Z * t, y - t * 0.5, Z * r - X * t]] }
    const curl: Sway = ([x, , z]) => { const r = Math.hypot(x, z); return [-Math.sin(a) * r * r * 0.16, r * r * 0.16 * (k % 2 ? 1 : -1), Math.cos(a) * r * r * 0.16] }
    for (let i = 0; i < n; i++) { const from = ring(i), to = ring(i + 1); for (let j = 0; j < 3; j++) { const q = (j + 1) % 3; s.fan([from[j], to[j], to[q], from[q]], j === 1 ? ['#ffe6d6', 0.35] : i % 2 ? ['#f2f2f2', 1] : ['#cdcdcd', 1], curl) } }
  }
  return s.eyes(0.115, 0.155, 0.12, 0.042).build() }
const puffer = () => { const w = wag(0.07), s = new Solid().add(new THREE.IcosahedronGeometry(0.29, 2).scale(0.98, 0.94, 1.05), ['#eeeeee', 1], still).add(new THREE.IcosahedronGeometry(0.265, 1).translate(0, -0.05, 0.015), ['#fff4dc', 0.1], still)
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.getAttribute('position'), seen = new Set<string>(), v = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const id = v.toArray().map((n) => n.toFixed(2)).join(); if (seen.has(id) || v.z > 0.75) continue; seen.add(id); s.add(new THREE.ConeGeometry(0.022, 0.12, 4).translate(0, 0.33, 0).applyQuaternion(q.setFromUnitVectors(up, v)), ['#fff7d6', 0.25]) }
  g.dispose()
  return s.add(new THREE.TorusGeometry(0.035, 0.016, 5, 8).translate(0, -0.03, 0.31), ['#ffb39a', 0]).fan([[0, 0.05, -0.27], [0, 0.13, -0.42], [0, 0, -0.4], [0, -0.13, -0.42], [0, -0.05, -0.27]], FIN, w).pair([[0.25, 0.02, 0.06], [0.41, 0.09, -0.02], [0.41, -0.07, -0.04], [0.26, -0.05, 0.02]], FIN, ([x]) => [0, 0, 0.35 * Math.max(0, Math.abs(x) - 0.26)]).eyes(0.15, 0.1, 0.23, 0.06).build() }
const turtle = () => { const GREEN: Coat = ['#8cc07e', 0], b: Sway = ([x]) => [0, Math.max(0, Math.abs(x) - 0.24) * 0.6, 0], s = new Solid()
  const drop = (g: THREE.BufferGeometry) => { const p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (z < 0) { p.setX(i, p.getX(i) * (1 + z * 0.95)); p.setZ(i, z * 1.1) } } return g }
  s.add(drop(new THREE.SphereGeometry(0.34, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.96, 0.54, 1.08)), ['#f0f0f0', 1]).add(drop(new THREE.CylinderGeometry(0.36, 0.26, 0.09, 10).scale(0.96, 1, 1.08)).translate(0, -0.035, 0), ['#f0dfa8', 0.1])
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.add(new THREE.CylinderGeometry(0.075, 0.09, 0.03, 6).rotateX(Math.cos(a) * 0.55).rotateZ(-Math.sin(a) * 0.55).translate(Math.sin(a) * (Math.cos(a) < -0.1 ? 0.155 : 0.18), 0.145, Math.cos(a) * 0.2), ['#9a9a9a', 1]) }
  s.add(new THREE.CylinderGeometry(0.066, 0.08, 0.18, 8).rotateX(Math.PI/2).translate(0, 0.01, 0.35), GREEN)
  return s.add(new THREE.CylinderGeometry(0.09, 0.1, 0.03, 6).translate(0, 0.186, 0), ['#9a9a9a', 1]).add(new THREE.IcosahedronGeometry(0.105, 1).scale(0.85, 0.8, 1.2).translate(0, 0.03, 0.46), GREEN).pair([[0.2, 0, 0.27], [0.4, 0, 0.3], [0.58, 0, 0.18], [0.72, 0, -0.08], [0.54, 0, 0.06], [0.38, 0, 0.13], [0.24, 0, 0.1]], GREEN, b).pair([[0.18, 0, -0.26], [0.38, 0, -0.38], [0.36, 0, -0.47], [0.11, 0, -0.34]], GREEN, b).eyes(0.075, 0.06, 0.52, 0.02).build() }
const jelly = () => { const s = new Solid(), pulse: Sway = ([x, , z]) => [x * 0.16, 0, z * 0.16]
  s.add(new THREE.SphereGeometry(0.33, 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.55).translate(0, 0.1, 0), ['#ffffff', 0.85], pulse).add(new THREE.SphereGeometry(0.17, 7, 4).scale(1, 0.7, 1).translate(0, 0.2, 0), ['#fff0ff', 0.4])
  // The four rings that shine through its bell.
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; s.add(new THREE.TorusGeometry(0.058, 0.014, 3, 7).rotateX(Math.PI / 2 + 0.3).rotateY(a).translate(Math.sin(a) * 0.115, 0.405, Math.cos(a) * 0.115), ['#ffffff', 0.15], pulse) }
  // The underside carries the roots of the ribbons as the bell contracts.
  s.add(new THREE.CircleGeometry(0.33 * Math.sin(Math.PI * 0.55), 12).rotateX(Math.PI/2)
    .translate(0, 0.1 + 0.33 * Math.cos(Math.PI * 0.55), 0), ['#ffeaff', 0.65], pulse)
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r = i % 2 ? 0.27 : 0.1, wide = i % 2 ? 0.012 : 0.035, long = i % 2 ? 0.95 : 0.6, X = Math.cos(a), Z = Math.sin(a), drift: Sway = (p) => {
      const depth = Math.max(0, -p[1]), follow = Math.max(0, 1 - depth * 4)
      const [x, , z] = pulse(p)
      return [x * follow + 0.12 * depth, 0, z * follow + 0.08 * depth]
    }
    for (let k = 0; k < 6; k++) { const at = (n: number, q: number): P => [X * r + Math.sin(n * 1.3 + i) * 0.035 - Z * q * wide * (1 - n / 7), 0.07 - (n / 6) * long, Z * r + Math.cos(n * 1.1 + i) * 0.035 + X * q * wide * (1 - n / 7)]; s.tri(at(k, -1), at(k + 1, -1), at(k + 1, 1), ['#f2ecff', 0.55], drift).tri(at(k, -1), at(k + 1, 1), at(k, 1), ['#f2ecff', 0.55], drift) } }
  return s.build() }

const nautilus = () => { const s = new Solid(), n = 20, from = -1.3, C: P = [0, 0.03, -0.09]
  // A closed coil: only its last turn shows, three times as large as the one before, and it opens to the front.
  const place = (x: number, far: number, a: number): P => [x, C[1] + Math.sin(a) * far, C[2] + Math.cos(a) * far]
  const ring = (i: number): P[] => { const t = (i / n) * Math.PI * 2, r = 0.42 * Math.exp(-0.175 * t), a = from - t, w = r * 0.56; return ([[0, 1], [0.62, 0.95], [0.98, 0.68], [0.86, 0.3], [0.3, 0.02]] as const).map(([x, far]) => place(x * w, far * r, a)) }
  for (let i = 0; i < n; i++) { const p = ring(i), q = ring(i + 1); for (let k = 0; k < 4; k++) {
    // Flames of colour over its back; pale where it is newest, and in the middle.
    const c: Coat = i < 3 || k === 3 ? ['#fff6e6', 0.12] : i % 3 === 0 && k < 3 ? ['#fff6e6', 0.15] : [k === 2 ? '#e4e4e4' : '#c8c8c8', 1]
    s.pair([p[k], q[k], q[k + 1], p[k + 1]], c) } }
  // What lives in it: a hood above, an eye at each side, and more arms than one can count.
  const reach: Sway = ([, , z]) => [0.1 * Math.max(0, z - 0.2), 0.07 * Math.max(0, z - 0.2), 0]
  s.add(new THREE.IcosahedronGeometry(0.2, 1).scale(0.8, 0.72, 0.8).translate(0, -0.18, 0.07), ['#f3cfae', 0.15])
  s.pair([[0, 0.12, 0.02], [0.15, 0.03, 0.02], [0.165, -0.09, 0.12], [0.08, -0.06, 0.3], [0, -0.03, 0.33]], ['#c9824f', 0.45]).pair([[0, -0.03, 0.33], [0.08, -0.06, 0.3], [0.165, -0.09, 0.12], [0, -0.12, 0.2]], ['#f3cfae', 0.15])
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, x = Math.cos(a) * 0.1, y = -0.17 + Math.sin(a) * 0.075, tip: P = [x * 1.9, y - 0.05 + Math.sin(a) * 0.06, 0.42 + (i % 3) * 0.05]; for (const [dx, dy] of [[0.02, 0], [-0.01, 0.017], [-0.01, -0.017]]) { const [ex, ey] = dx > 0 ? [-0.01, 0.017] : dy > 0 ? [-0.01, -0.017] : [0.02, 0]; s.tri([x + dx, y + dy, 0.19], [x + ex, y + ey, 0.19], tip, ['#ffe2cc', 0.2], reach) } }
  return s.eyes(0.165, -0.13, 0.12, 0.038).build() }
/** Where its two halves hang together. */
export const HINGE = -0.4
/** One half of a scallop: ribs that run out from the hinge, over a dome that comes down to nothing all along the rim, so that two of them close. */
const valve = (s: Solid, up: 1 | -1, high: number) => {
  const N = 7, wide = 1.32, steps = [0.06, 0.3, 0.66, 1]
  const at = (i: number, t: number, inner: number): P => {
    const a = (i / N - 1) * wide, rib = i % 2 ? 1 : 0, R = 0.86 * (1 - 0.2 * (a / wide) ** 2) * (rib ? 1.045 : 1)
    const dome = Math.sin(Math.PI * t ** 0.62) * Math.sqrt(Math.max(0, Math.cos((a / wide) * (Math.PI / 2)))) * (t === 1 ? 0 : 1)
    return [Math.sin(a) * R * t, up * dome * (high + rib * 0.035) * inner, HINGE + Math.cos(a) * R * t]
  }
  for (let i = 0; i < N * 2; i++) for (let k = 0; k + 1 < steps.length; k++) for (const [inner, c] of [[1, i % 2 ? ['#d2d2d2', 0.95] : ['#ffffff', 0.85]], [0.8, ['#ffeee8', 0.12]]] as [number, Coat][]) s.fan([at(i, steps[k], inner), at(i + 1, steps[k], inner), at(i + 1, steps[k + 1], inner), at(i, steps[k + 1], inner)], c)
  // Its two ears.
  s.pair([[0.02, up * 0.035, HINGE - 0.05], [0.24, 0, HINGE - 0.03], [0.2, 0, HINGE + 0.14], [0.03, up * 0.05, HINGE + 0.08]], ['#bdbdbd', 0.95])
  return s
}
const shell = () => valve(valve(new Solid(), -1, 0.13), 1, 0.2).build()
/** The lower half, who lives in it, and its pearl. The upper one is `lid`, which opens. */
const oyster = () => valve(new Solid(), -1, 0.13).add(new THREE.IcosahedronGeometry(0.115, 2).translate(0, 0.055, 0.04), ['#fbf8ff', 0]).add(new THREE.IcosahedronGeometry(0.27, 1).scale(1.05, 0.2, 0.85).translate(0, -0.045, -0.02), ['#f0a090', 0.15]).build()
let upper: THREE.BufferGeometry | undefined
export const lid = () => (upper ??= valve(new Solid(), 1, 0.2).build().translate(0, 0, -HINGE))

const make: Record<Species, () => THREE.BufferGeometry> = { clown, angel, sword, manta, seahorse, lungfish, nautilus, shell, oyster, sunfish, whale: () => whale(false), narwhal: () => whale(true), plesiosaur, octopus, puffer, turtle, jelly }
const made = new Map<Species, THREE.BufferGeometry>()
/** Drawn once, when first needed. They live as long as the page. */
export const shapeOf = (s: Species) => { let g = made.get(s); if (!g) made.set(s, (g = make[s]())); return g }

let bare: THREE.BufferGeometry | undefined
/** What is left of an app that is down. */
export const bones = () => (bare ??= (() => { const s = new Solid(), B: Coat = ['#ffffff', 0.9]
  s.add(new THREE.CylinderGeometry(0.014, 0.022, 0.62, 5).rotateX(Math.PI / 2).translate(0, 0, -0.06), B).add(new THREE.IcosahedronGeometry(0.12, 1).scale(0.75, 0.95, 1.2).translate(0, 0, 0.33), B)
  for (let i = 0; i < 7; i++) { const z = 0.16 - i * 0.07, h = 0.2 - Math.abs(i - 1.5) * 0.022; for (const k of [-1, 1]) s.add(new THREE.CylinderGeometry(0.007, 0.012, h, 4).translate(0, h / 2, 0).rotateX(-0.45 * k).scale(1, k, 1).translate(0, 0, z), B) }
  return s.fan([[0, 0, -0.35], [0, 0.17, -0.53], [0, 0.03, -0.44], [0, -0.03, -0.44], [0, -0.17, -0.53]], B).add(new THREE.IcosahedronGeometry(0.036, 0).translate(0.075, 0.03, 0.38), INK).add(new THREE.IcosahedronGeometry(0.036, 0).translate(-0.075, 0.03, 0.38), INK).build() })())
