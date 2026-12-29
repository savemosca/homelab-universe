import * as THREE from 'three'
import { shaded, Solid, type Coat, type P } from './solid.ts'

/** What lies behind whoever looks at the tank. Each looks along +z and stands on 0; `lit` is what shines by itself. */
export interface Shape { body: THREE.BufferGeometry; lit?: THREE.BufferGeometry }
const one = <T>(make: () => T) => { let kept: T | undefined; return () => (kept ??= make()) }
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d), tube = (a: number, b: number, h: number, n = 8) => new THREE.CylinderGeometry(a, b, h, n), ball = (r: number, n = 0) => new THREE.IcosahedronGeometry(r, n), c = (hex: string): Coat => [hex, 0]
/** A disc that looks to the side. */
const port = (r: number, d: number, n = 8) => tube(r, r, d, n).rotateZ(Math.PI / 2)

/** A body that stands: rings from the foot up, as height, half width, half depth, and where its middle is. */
function stand(s: Solid, rings: [y: number, wide: number, deep: number, x?: number, z?: number][], hue: (r: number, i: number) => string, n = 8) {
  const at = rings.map(([y, w, d, x = 0, z = 0]) => Array.from({ length: n }, (_, i): P => { const a = (i / n) * Math.PI * 2; return [x + Math.sin(a) * w, y, z + Math.cos(a) * d] }))
  s.fan([...at[0]].reverse(), c(hue(0, 0))).fan(at[at.length - 1], c(hue(at.length - 1, 0)))
  for (let r = 1; r < at.length; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; s.fan([at[r - 1][i], at[r - 1][j], at[r][j], at[r][i]], c(hue(r, i))) }
}

/** An old boat for under water, which has been here for a long time. Its bow is at +z. */
export const sunken = one((): Shape => {
  const s = new Solid(), lit = new Solid(), hull = ['#587a80', '#4d6d73', '#638388'], green = '#94634a'
  s.loft([[10.5, 0.25, 0.3, 2.2], [9.3, 1.25, 1.3, 2.2], [6.5, 2.25, 2.3, 2.2], [3, 2.6, 2.6, 2.2], [-1, 2.65, 2.6, 2.2], [-5, 2.2, 2.2, 2.3], [-8.4, 1.1, 1.15, 2.5], [-10.2, 0.35, 0.35, 2.6]], (r, a) => c(a > 0.55 && a < 0.95 ? '#34494d' : (r + Math.floor(a * 12)) % 5 === 0 ? green : hull[r % 3]), undefined, 12)
  // Where its plates meet.
  for (const [z, r] of [[6.5, 2.32], [3, 2.66], [-1, 2.7], [-5, 2.27]]) s.add(new THREE.TorusGeometry(r, 0.1, 4, 12).translate(0, 2.2, z), c('#3d5559'))
  s.add(box(1.5, 0.22, 12).translate(0, 4.82, 0.4), c('#3d5559'))
  // The tower, with a hatch that nobody closed, and what one looks out with.
  s.add(tube(0.86, 1.05, 2.2, 10).scale(1, 1, 1.75).translate(0, 5.8, 1), c('#587a80')).add(tube(0.98, 0.98, 0.18, 10).scale(1, 1, 1.72).translate(0, 6.9, 1), c('#3d5559')).add(tube(0.55, 0.55, 0.06, 9).translate(0, 7, 0.4), c('#16242a')).add(tube(0.6, 0.6, 0.14, 9).rotateX(-1.1).translate(0, 7.3, -0.45), c('#4d6d73'))
  s.add(tube(0.13, 0.13, 2.6, 6).translate(0.35, 8, 1.7), c('#b28a4c')).add(box(0.32, 0.34, 0.6).translate(0.35, 9.3, 1.85), c('#b28a4c'))
  for (const x of [-0.7, 0.7]) { for (const z of [-4.5, -2.5, 3.4, 5]) s.add(tube(0.045, 0.045, 0.9, 4).translate(x, 5.3, z), c('#a08758')); s.add(box(0.07, 0.07, 2.1).translate(x, 5.74, -3.5), c('#a08758')).add(box(0.07, 0.07, 1.7).translate(x, 5.74, 4.2), c('#a08758')) }
  for (const q of [-1, 1]) {
    for (const z of [5, 2.6, 0.2, -2.2, -4.6]) { const w = z > 4 ? 2.42 : z < -4 ? 2.24 : 2.6; s.add(port(0.56, 0.2).translate(q * w, 2.7, z), c('#b28a4c')); lit.add(port(0.4, 0.06).translate(q * (w + 0.11), 2.7, z), c(z === 0.2 ? '#8a5a2a' : '#ffce7a')) }
    s.add(box(2, 0.16, 1.2).translate(q * 2.5, 1.9, 7), c(green)).add(box(2.4, 0.16, 1.3).translate(q * 1.4, 2.6, -8.8), c('#6a5a4c'))
  }
  s.add(box(0.16, 3.4, 1.5).translate(0, 2.6, -9.2), c('#6a5a4c')); for (let i = 0; i < 3; i++) s.add(box(0.45, 1.5, 0.1).rotateY(0.5).translate(0, 0.8, 0).rotateZ(i * 2.094).translate(0, 2.6, -10.5), c('#b28a4c'))
  for (const [x, y, z, r] of [[1.4, 4.5, -3, 0.5], [-1.5, 4.4, 4.8, 0.6], [-1.9, 4, -1.4, 0.42], [1.2, 4.7, 6.2, 0.4]]) s.add(ball(r).scale(1.3, 0.6, 1).translate(x, y, z), c('#d08a72'))
  return { body: s.build(), lit: shaded(lit.build()) }
})

/** Somebody's chest, and it is not empty. */
export const treasure = one((): Shape => {
  const s = new Solid(), lit = new Solid(), wood = '#7a4b2b', iron = '#b08d4a'
  s.add(box(3, 1.5, 1.9).translate(0, 0.75, 0), c(wood)).add(box(2.7, 0.1, 1.6).translate(0, 1.46, 0), c('#2d1c12'))
  const lid = (g: THREE.BufferGeometry, hex: string) => s.add(g.rotateX(-1).translate(0, 1.5, -0.95), c(hex))
  lid(new THREE.CylinderGeometry(0.95, 0.95, 3, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.8, 1).translate(0, 0, 0.95), '#8a5732'); lid(box(2.96, 0.08, 1.86).translate(0, 0, 0.95), '#4a2c1a')
  for (const x of [-1.2, 0, 1.2]) { s.add(box(0.24, 1.54, 1.98).translate(x, 0.76, 0), c(iron)); lid(new THREE.CylinderGeometry(1, 1, 0.24, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.8, 1).translate(x, 0, 0.95), iron) }
  s.add(box(0.5, 0.6, 0.14).translate(0, 1.15, 1), c('#d8b45a')).add(box(0.14, 0.24, 0.06).translate(0, 1.1, 1.08), c('#2d1c12'))
  // A heap, and what fell beside it.
  s.add(ball(1, 1).scale(1.25, 0.5, 0.72).translate(0, 1.42, 0), c('#d9a02e'))
  for (let i = 0; i < 15; i++) { const a = i * 2.4, d = 0.25 + (i % 5) * 0.21; lit.add(tube(0.2, 0.2, 0.06, 7).rotateX(0.3 + (i % 3) * 0.3).rotateY(a).translate(Math.cos(a) * d, 1.93 - d * d * 0.32, Math.sin(a) * d * 0.55), c(i % 4 ? '#ffc93f' : '#fff0a8')) }
  for (const [x, z, a] of [[1.1, 1.6, 0.1], [1.7, 1.3, 0.3], [0.5, 1.9, 0], [2, 0.5, 0.2], [-0.9, 1.7, 0.2]]) s.add(tube(0.2, 0.2, 0.07, 7).rotateX(a).translate(x, 0.1, z), c('#ffc93f'))
  for (const [x, z, hex] of [[-0.7, 0.3, '#e0475a'], [0.55, 0.35, '#3fc08a'], [0.1, -0.25, '#5a8ff0']] as const) lit.add(new THREE.OctahedronGeometry(0.22).translate(x, 1.93, z), c(hex))
  return { body: s.build(), lit: shaded(lit.build()) }
})

/** A sailor of stone, who still holds his course: a long coat, a hat against the rain, and both hands on the wheel. */
export const sailor = one((): Shape => {
  const s = new Solid(), stone = '#9ba8a0', pale = '#a9b5ad', dark = '#7a8983', moss = '#4d7a58', put = (g: THREE.BufferGeometry, hex = stone) => s.add(g, c(hex)), two = (r: number, i: number) => ((r + i) % 3 ? stone : pale)
  put(box(2.6, 0.7, 2.6).translate(0, 0.3, 0), dark); put(box(2.1, 0.45, 2.1).translate(0, 0.86, 0))
  for (const q of [-1, 1]) { const z = q > 0 ? 0.12 : -0.3; stand(s, [[1.05, 0.25, 0.27, q * 0.46, z], [1.8, 0.24, 0.26, q * 0.42, z], [2.3, 0.33, 0.34, q * 0.38, z * 0.7]], () => dark); put(box(0.42, 0.28, 0.85).translate(q * 0.46, 1.18, z + 0.18), dark) }
  // The coat, wide at the hem and blown back a little, its collar turned up.
  stand(s, [[1.95, 1.02, 0.86, 0, -0.14], [2.7, 0.84, 0.68, 0, -0.08], [3.3, 0.64, 0.5], [3.42, 0.68, 0.54], [4.1, 0.74, 0.54, 0, 0.02], [4.55, 0.76, 0.46], [4.85, 0.46, 0.36]], two, 10); stand(s, [[3.26, 0.69, 0.55], [3.44, 0.7, 0.56]], () => dark, 10); stand(s, [[4.7, 0.4, 0.36], [5.12, 0.46, 0.42, 0, -0.06]], () => dark, 9)
  s.fan([[-0.05, 2, 0.74], [0.07, 2, 0.74], [0.05, 4.6, 0.55], [-0.03, 4.6, 0.55]], c(dark)); for (let i = 0; i < 3; i++) put(new THREE.OctahedronGeometry(0.07).translate(0.2, 3.65 + i * 0.32, 0.56), dark)
  // His face with a full beard, below a hat whose brim is long at the back.
  stand(s, [[4.95, 0.2, 0.18, 0, 0.12], [5.2, 0.34, 0.34, 0, 0.08], [5.6, 0.37, 0.38, 0, 0.04], [5.85, 0.36, 0.38]], () => pale, 9); stand(s, [[4.72, 0.12, 0.1, 0, 0.36], [5, 0.3, 0.22, 0, 0.26], [5.3, 0.36, 0.24, 0, 0.2]], () => dark, 7)
  put(new THREE.ConeGeometry(0.09, 0.26, 4).rotateX(-0.25).translate(0, 5.47, 0.44)); for (const q of [-1, 1]) put(box(0.18, 0.06, 0.06).rotateZ(q * -0.15).translate(q * 0.17, 5.62, 0.4), dark)
  stand(s, [[5.66, 0.72, 0.86, 0, -0.16], [5.78, 0.46, 0.5, 0, -0.02], [6.08, 0.4, 0.43], [6.24, 0.2, 0.22]], (r) => (r === 1 ? dark : stone), 10)
  // Arms in wide sleeves, and the wheel before him on its post.
  for (const q of [-1, 1]) { s.link([q * 0.68, 4.52, 0], [q * 0.98, 3.75, 0.42], 0.3, 0.27, stone).link([q * 0.98, 3.8, 0.4], [q * 0.62, 3.42, 1.02], 0.27, 0.23, pale).link([q * 0.64, 3.44, 1], [q * 0.56, 3.36, 1.14], 0.14, 0.13, dark); put(ball(0.31).translate(q * 0.68, 4.5, 0)) }
  put(new THREE.TorusGeometry(0.72, 0.085, 5, 12).rotateX(-0.12).translate(0, 2.98, 1.16), dark); for (let i = 0; i < 4; i++) put(box(0.08, 2, 0.08).rotateZ((i * Math.PI) / 4 + 0.2).rotateX(-0.12).translate(0, 2.98, 1.16), dark); put(tube(0.17, 0.17, 0.3, 8).rotateX(Math.PI / 2).translate(0, 2.98, 1.1)); put(box(0.3, 1.95, 0.24).translate(0, 1.95, 0.93))
  for (const [x, y, z, r] of [[0.66, 4.72, -0.05, 0.27], [-0.75, 2.05, 0.35, 0.26], [0.95, 1.1, 0.75, 0.34], [-0.95, 0.72, 0.95, 0.36], [0.1, 6.22, -0.08, 0.2]]) put(ball(r).scale(1.3, 0.45, 1).translate(x, y, z), moss)
  return { body: s.build() }
})

/** Three who look at whoever comes. The sand has them up to the chin. */
export const heads = one((): Shape => {
  const s = new Solid(), stone = ['#8f9a94', '#87928d', '#97a29b'], dark = '#46524d'
  // From the neck to the crown: height, half width, how far cheeks and middle stand out, and half the width of the middle: chin, lips, nose and brow.
  const rows: [y: number, wide: number, cheek: number, mid: number, half: number][] = [[0, 1, 0.75, 0.9, 0.5], [0.62, 1.08, 0.85, 1.28, 0.52], [1.12, 1.16, 0.95, 1.36, 0.5], [1.34, 1.18, 0.96, 1.1, 0.46], [1.5, 1.18, 0.96, 1.36, 0.5], [1.7, 1.18, 0.96, 1.12, 0.5], [1.88, 1.18, 0.96, 1.34, 0.46], [2.08, 1.17, 0.97, 1.12, 0.3], [2.2, 1.16, 0.97, 1.78, 0.38], [2.55, 1.13, 0.95, 1.66, 0.26], [3.42, 1.06, 0.72, 1.22, 0.17], [3.86, 1.08, 0.68, 1.12, 0.2], [3.96, 1.12, 1.16, 1.32, 0.3], [4.3, 1.06, 1.06, 1.18, 0.4], [5.1, 0.86, 0.66, 0.74, 0.4]]
  const at = rows.map(([y, w, f, m, h]): P[] => [[h, y, m], [h + 0.12, y, f], [w * 0.84, y, f * 0.84], [w, y, 0], [w * 0.62, y, -0.85], [-w * 0.62, y, -0.85], [-w, y, 0], [-w * 0.84, y, f * 0.84], [-h - 0.12, y, f], [-h, y, m]])
  for (const [x, z, k, turn, tilt] of [[0, 0, 1.25, 0.05, 0.04], [-3.1, -0.9, 0.86, 0.35, -0.13], [2.9, -1.2, 0.7, -0.25, 0.16]]) {
    const m = new THREE.Matrix4().makeTranslation(x, -0.5, z).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.08, turn, tilt))).multiply(new THREE.Matrix4().makeScale(k, k, k)), v = new THREE.Vector3(), to = (p: P): P => { v.set(...p).applyMatrix4(m); return [v.x, v.y, v.z] }, put = (g: THREE.BufferGeometry, hex: string) => s.add(g.applyMatrix4(m), c(hex))
    for (let r = 1; r < at.length; r++) for (let i = 0; i < 10; i++) { const j = (i + 1) % 10; s.fan([at[r - 1][i], at[r - 1][j], at[r][j], at[r][i]].map(to), c((r === 11 || r === 12) && (i === 1 || i === 7) ? dark : r === 5 && i === 9 ? '#66726d' : stone[(r + i * 2) % 3])) }
    s.fan(at[at.length - 1].map(to), c(stone[0]))
    for (const q of [-1, 1]) { put(box(0.2, 1.75, 0.42).translate(q * 1.16, 3, -0.08), stone[1]); put(box(0.24, 0.42, 0.5).translate(q * 1.17, 2.1, -0.06), stone[2]) }
    put(ball(0.6).scale(1.35, 0.35, 1).translate(0.15, 5.12, -0.1), '#4d7a58')
  }
  return { body: s.build() }
})

/** The house of a snail, let to somebody else. */
export const shellHouse = one((): Shape => {
  const s = new Solid(), lit = new Solid(), hues = ['#f0c4a6', '#e29a86', '#f5d8bc'], n = 12
  // It winds up to its tip, a little askew, each turn over the one below.
  const rings: [y: number, r: number][] = [[-0.6, 2.3], [0.5, 3.2], [1.9, 3.5], [3.2, 3], [4, 2.15], [4.35, 2.4], [5.2, 2.2], [5.95, 1.4], [6.2, 1.6], [6.9, 1.4], [7.4, 0.8], [7.6, 0.95], [8.1, 0.75], [9.1, 0.08]]
  const at = rings.map(([y, r], k) => Array.from({ length: n }, (_, i): P => { const a = (i / n) * Math.PI * 2 + k * 0.1; return [Math.sin(a) * r + y * 0.09, y + Math.sin(a) * r * 0.1, Math.cos(a) * r - y * 0.05] }))
  for (let r = 1; r < at.length; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; s.fan([at[r - 1][i], at[r - 1][j], at[r][j], at[r][i]], c(r > 2 && rings[r][1] > rings[r - 1][1] ? '#c9756c' : hues[i % 4 === 0 ? 1 : i % 2 ? 0 : 2])) }
  s.add(tube(1.05, 1.05, 0.5, 10).rotateX(Math.PI / 2).translate(0, 1.35, 3.3), c('#c06a62')).add(box(2.1, 1.4, 0.5).translate(0, 0.6, 3.3), c('#c06a62')).add(tube(0.82, 0.82, 0.16, 10).rotateX(Math.PI / 2).translate(0, 1.35, 3.58), c('#3d7f86')).add(box(1.64, 1.4, 0.16).translate(0, 0.6, 3.58), c('#3d7f86')).add(ball(0.11).translate(0.5, 1.05, 3.72), c('#ffd772'))
  lit.add(tube(0.26, 0.26, 0.06, 8).rotateX(Math.PI / 2).translate(0, 1.6, 3.68), c('#ffe0a0'))
  for (const [x, y, z, a, r] of [[2.15, 2.4, 2.75, 0.68, 0.6], [-1.85, 2.5, 2.85, -0.6, 0.6], [0.55, 5, 1.95, 0.12, 0.5]]) { const g = (q: number, d: number, off: number) => tube(q, q, d, 9).rotateX(Math.PI / 2).translate(0, 0, off).rotateY(a).translate(x, y, z); s.add(g(r + 0.18, 0.3, 0), c('#c06a62')); lit.add(g(r, 0.08, 0.15), c('#ffd98c')); s.add(box(r * 2, 0.09, 0.06).translate(0, 0, 0.22).rotateY(a).translate(x, y, z), c('#c06a62')).add(box(0.09, r * 2, 0.06).translate(0, 0, 0.22).rotateY(a).translate(x, y, z), c('#c06a62')) }
  // A pipe for the smoke, a path, and what grows beside the door.
  s.add(tube(0.24, 0.24, 1.8, 7).rotateZ(-0.5).translate(2.65, 4.3, 0), c('#7a8a8c')).add(tube(0.26, 0.26, 1.1, 7).translate(3.05, 5.35, 0), c('#7a8a8c')).add(tube(0.42, 0.3, 0.26, 7).translate(3.05, 5.95, 0), c('#5d6c70'))
  for (let i = 0; i < 4; i++) s.add(tube(0.55, 0.6, 0.22, 7).translate(Math.sin(i * 1.3) * 0.35, 0.02, 4.5 + i * 1.15), c('#9aa39a'))
  for (const [x, z, hex] of [[1.9, 3.8, '#e86f8f'], [-1.9, 3.9, '#b68cf0'], [2.6, 3.3, '#ffc65c'], [-2.6, 3.3, '#5fd0c0']] as const) { s.add(tube(0.05, 0.07, 0.9, 4).translate(x, 0.4, z), c('#3f9a5c')); for (let i = 0; i < 5; i++) s.add(ball(0.14).translate(x + Math.cos(i * 1.257) * 0.2, 0.95, z + Math.sin(i * 1.257) * 0.2), c(hex)); s.add(ball(0.12).translate(x, 0.98, z), c('#fff3cf')) }
  return { body: s.build(), lit: shaded(lit.build()) }
})

/** A machine that sold something to drink. Down here nobody is thirsty. */
export const vending = one((): Shape => {
  const s = new Solid(), lit = new Solid(), paint = '#33807e', cream = '#d9cda8', steel = '#7d9296'
  s.add(box(2.6, 4.6, 1.7).translate(0, 2.4, 0), c(paint)).add(box(2.8, 0.35, 1.9).translate(0, 0.17, 0), c('#59615f')).add(tube(1.3, 1.3, 1.7, 14).rotateX(Math.PI / 2).scale(1, 0.55, 1).translate(0, 4.7, 0), c(paint)).add(box(2.3, 0.14, 0.12).translate(0, 3.92, 0.88), c(cream)).add(box(2.3, 0.14, 0.12).translate(0, 1.62, 0.88), c(cream))
  lit.add(tube(1.05, 1.05, 0.08, 14).rotateX(Math.PI / 2).scale(1, 0.5, 1).translate(0, 4.7, 0.88), c('#ffe6a6'))
  // Bubbles on its sign say what it had, without a word.
  for (const [x, y, r] of [[-0.42, 4.62, 0.2], [0.02, 4.8, 0.13], [0.36, 4.62, 0.26]]) s.add(tube(r, r, 0.08, 9).rotateX(Math.PI / 2).translate(x, y, 0.94), c(paint)).add(tube(r * 0.62, r * 0.62, 0.1, 9).rotateX(Math.PI / 2).translate(x, y, 0.945), c('#bfe6df'))
  lit.add(box(1.5, 2, 0.06).translate(-0.35, 2.78, 0.86), c('#8fe0dc'))
  for (let row = 0; row < 3; row++) { s.add(box(1.5, 0.07, 0.2).translate(-0.35, 1.86 + row * 0.66, 0.93), c(steel)); for (let i = 0; i < 4; i++) { if (row === 1 && i === 2) continue; const x = -0.86 + i * 0.34, y = 1.9 + row * 0.66, hex = ['#c8553d', '#2f8f6a', '#c98a2b'][(row + i) % 3]; s.add(tube(0.1, 0.11, 0.3, 6).translate(x, y + 0.15, 0.96), c(hex)).add(tube(0.04, 0.09, 0.16, 6).translate(x, y + 0.38, 0.96), c(hex)) } }
  s.add(box(0.55, 1.1, 0.12).translate(0.88, 3.1, 0.88), c(steel)).add(box(0.06, 0.34, 0.05).translate(0.88, 3.35, 0.96), c('#1c2426')).add(tube(0.12, 0.12, 0.14, 7).rotateX(Math.PI / 2).translate(0.88, 2.85, 0.97), c('#d8b45a')); lit.add(box(0.3, 0.12, 0.04).translate(0.88, 2.35, 0.88), c('#ff7a4d'))
  s.add(box(1.9, 0.6, 0.1).translate(0, 1.05, 0.86), c('#2a2224')).add(tube(0.12, 0.12, 0.7, 6).rotateZ(1.5).translate(0.3, 0.86, 1), c('#2f8f6a'))
  for (const [x, y, z, r] of [[-1.25, 0.7, 0.7, 0.4], [1.2, 5.2, 0.2, 0.34], [-1.3, 3.9, -0.2, 0.3]]) s.add(ball(r).scale(1, 0.7, 1).translate(x, y, z), c('#4d7a58'))
  return { body: s.build(), lit: shaded(lit.build()) }
})

/** A probe that was sent to the outer planets in 1977: a large dish, the ten-sided box behind it, its instruments on one arm and what keeps it warm on the other. The dish looks up. */
export const probe = one((): Shape => {
  const s = new Solid(), white = '#f2efe6', grey = '#a9aeb2', dark = '#3a3b3f', gold = '#c79a3c', N = 14
  const bowl = [[0.12, 0.56], [0.5, 0.65], [0.9, 0.9]].map(([r, y]) => Array.from({ length: N }, (_, i): P => { const a = (i / N) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r] }))
  for (const [k, hex] of [[1, white], [-1, '#c9c8c0']] as const) for (let r = 0; r < 2; r++) for (let i = 0; i < N; i++) { const j = (i + 1) % N, q = [bowl[r][i], bowl[r][j], bowl[r + 1][j], bowl[r + 1][i]].map(([x, y, z]): P => [x, y + (k > 0 ? 0.012 : 0), z]); s.fan(k > 0 ? q : q.reverse(), c(hex)) }
  s.add(tube(0.05, 0.13, 0.2, 7).translate(0, 0.67, 0), c(grey)).add(tube(0.15, 0.1, 0.05, 8).translate(0, 1.27, 0), c(white))
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; s.link([Math.cos(a) * 0.52, 0.67, Math.sin(a) * 0.52], [Math.cos(a) * 0.11, 1.26, Math.sin(a) * 0.11], 0.014, 0.012, grey) }
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; s.add(box(0.255, 0.26, 0.05).translate(0, 0.4, 0.375).rotateY(a), c(i % 3 ? dark : gold)) }
  s.add(tube(0.38, 0.38, 0.24, 10).rotateY(Math.PI / 10).translate(0, 0.4, 0), c(dark))
  // The record that it carries, for whoever finds it.
  s.add(tube(0.12, 0.12, 0.03, 12).rotateX(Math.PI / 2).translate(0, 0.4, 0.41), c('#ffcf5a')).add(tube(0.03, 0.03, 0.04, 6).rotateX(Math.PI / 2).translate(0, 0.4, 0.415), c('#a87820'))
  s.link([0.36, 0.42, 0.03], [1.5, 0.5, 0], 0.035, 0.03, grey).link([0.36, 0.3, -0.05], [1.5, 0.44, 0], 0.02, 0.02, grey)
  s.add(box(0.24, 0.2, 0.2).translate(1.55, 0.5, 0), c(gold)); for (const [x, y, z, r, l] of [[1.72, 0.58, 0.1, 0.075, 0.36], [1.7, 0.4, 0.06, 0.055, 0.28], [1.5, 0.66, -0.08, 0.09, 0.16]]) s.add(tube(r, r, l, 7).rotateX(Math.PI / 2).translate(x, y, z), c(x > 1.6 ? dark : white))
  s.link([-0.36, 0.38, 0], [-0.95, 0.26, 0], 0.03, 0.03, grey)
  for (let i = 0; i < 3; i++) { s.add(tube(0.1, 0.1, 0.26, 6).rotateZ(Math.PI / 2 + 0.2).translate(-1.1 - i * 0.31, 0.23 - i * 0.062, 0), c('#55585c')).add(tube(0.125, 0.125, 0.03, 6).rotateZ(Math.PI / 2 + 0.2).translate(-0.96 - i * 0.31, 0.258 - i * 0.062, 0), c(grey)) }
  // The long arm of the magnetometer broke, and two antennas stand off like feelers.
  s.link([0.12, 0.36, -0.36], [0.75, 0.42, -2.1], 0.035, 0.025, gold).link([0.75, 0.42, -2.1], [1.15, 0.1, -2.75], 0.025, 0.015, gold)
  for (const q of [-1, 1]) s.link([q * 0.1, 0.3, 0.36], [q * 1.05, 0.12, 1.75], 0.014, 0.008, grey)
  return { body: s.build() }
})
