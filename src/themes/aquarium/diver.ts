import * as THREE from 'three'
import { Solid, type Coat, type P } from './solid.ts'

/** Limpet, the machine that keeps the sand clean: a pod under a ribbed shell, on two flippers, with a claw and a screw. Our own shape. A file may take its place, see `shared/models.ts`. */
const c = (hex: string): Coat => [hex, 0], one = <T,>(make: () => T) => { let kept: T | undefined; return () => (kept ??= make()) }
const CREAM = '#e6dcc3', TEAL = '#2b7f86', DEEP = '#1c565f', CORAL = '#e2674e', NIGHT = '#232c33', PALE = '#b9d3cf'
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d), tube = (top: number, foot: number, h: number, n = 7) => new THREE.CylinderGeometry(top, foot, h, n)

/** Rings of eight or more corners, one over the other. `rib` pulls every other corner in. */
function turned(s: Solid, rows: [y: number, r: number, z?: number][], colors: string[], n = 10, rib = 0) {
  const rings = rows.map(([y, r, z = 0]) => Array.from({ length: n }, (_, i): P => { const a = (i / n) * Math.PI * 2, q = r * (i % 2 ? 1 - rib : 1); return [Math.sin(a) * q, y, z + Math.cos(a) * q] }))
  s.fan([...rings[0]].reverse(), c(colors[0]))
  for (let k = 1; k < rings.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; s.fan([rings[k - 1][i], rings[k - 1][j], rings[k][j], rings[k][i]], c(colors[Math.min(k - 1, colors.length - 1)])) }
  return s.fan(rings.at(-1)!, c(colors.at(-1)!))
}
export const JOINTS = { hip: [0.34, 0.82, 0] as P, shoulder: [0.66, 1.42, 0.06] as P, drill: [-0.1, -0.52, 0.3] as P, glow: [0.05, 1.42, 1] as P }
export const diver = {
  body: one(() => {
    const s = turned(new Solid(), [[0.68, 0.34], [0.86, 0.56], [1.12, 0.67], [1.2, 0.69], [1.28, 0.67], [1.78, 0.58]], [NIGHT, CREAM, CORAL, CORAL, CREAM])
    // The shell: a wide brim, ribs, and a point that leans back.
    turned(s, [[1.7, 0.86], [1.78, 1.02], [2.02, 0.84, -0.04], [2.34, 0.52, -0.12], [2.62, 0.2, -0.2], [2.7, 0.07, -0.23]], [DEEP, TEAL, PALE, TEAL, DEEP], 16, 0.1)
    // One wide window, with a sill.
    s.add(box(0.82, 0.38, 0.2).translate(0, 1.43, 0.58), c(NIGHT)).add(box(0.92, 0.07, 0.26).translate(0, 1.21, 0.58), c(CORAL))
    // What it has swept up goes into a basket at the back.
    s.add(box(0.7, 0.5, 0.36).translate(0, 1.18, -0.72), c(DEEP)).add(box(0.78, 0.08, 0.44).translate(0, 1.45, -0.72), c(CORAL))
    // A snorkel to one side, with a flag.
    s.add(tube(0.035, 0.045, 1.05, 5).translate(-0.6, 2.35, -0.25), c(CREAM)).fan([[-0.6, 2.86, -0.25], [-0.6, 2.62, -0.25], [-0.6, 2.74, -0.62]], c(CORAL))
    for (const x of [-1, 1]) s.add(new THREE.IcosahedronGeometry(0.17).translate(x * 0.66, 1.42, 0.02), c(NIGHT))
    return s.build()
  }),
  leg: one(() => {
    const s = turned(new Solid(), [[-0.66, 0.13], [-0.52, 0.19], [-0.4, 0.14], [-0.28, 0.2], [-0.16, 0.15], [-0.02, 0.21], [0.12, 0.12]], [NIGHT, PALE], 7)
    // A flipper, with toes.
    const top: P[] = [[-0.13, -0.68, -0.2], [0.13, -0.68, -0.2], [0.34, -0.74, 0.56], [0.17, -0.74, 0.5], [0, -0.73, 0.64], [-0.17, -0.74, 0.5], [-0.34, -0.74, 0.56]], sole = top.map(([x, , z]): P => [x, -0.82, z])
    s.fan([...top].reverse(), c(CORAL)).fan(sole, c(NIGHT)); top.forEach((p, i) => { const j = (i + 1) % top.length; s.fan([p, top[j], sole[j], sole[i]], c(CORAL)) })
    return s.add(tube(0.14, 0.2, 0.16, 7).translate(0, -0.64, -0.02), c(CREAM)).build()
  }),
  arm: one(() => {
    const s = new Solid().link([0, 0, 0], [0.2, -0.4, 0.08], 0.11, 0.09, CREAM).link([0.2, -0.4, 0.08], [0.1, -0.56, 0.5], 0.1, 0.08, TEAL).add(new THREE.IcosahedronGeometry(0.13).translate(0.2, -0.4, 0.08), c(NIGHT)).add(new THREE.IcosahedronGeometry(0.14).translate(0.1, -0.56, 0.5), c(CORAL))
    // Three fingers that nearly meet.
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5, x = Math.cos(a), y = Math.sin(a), at = (r: number, z: number): P => [0.1 + x * r, -0.56 + y * r, z]; s.link(at(0.07, 0.54), at(0.2, 0.7), 0.05, 0.045, NIGHT).link(at(0.2, 0.7), at(0.05, 0.92), 0.045, 0.012, PALE) }
    return s.build()
  }),
  sleeve: one(() => {
    const [x, y, z] = JOINTS.drill, motor = turned(new Solid(), [[-0.3, 0.12], [-0.22, 0.2], [0, 0.22], [0.04, 0.26], [0.1, 0.26], [0.14, 0.18]], [NIGHT, CREAM, CREAM, CORAL, NIGHT], 8).build().rotateX(Math.PI / 2)
    return new Solid().link([0, 0, 0], [x, y, z - 0.14], 0.12, 0.1, CREAM).take(motor, new THREE.Matrix4().makeTranslation(x, y, z)).build()
  }),
  drill: one(() => {
    // A screw for sand: a thin shaft and one broad blade that winds round it, narrower to the point.
    const s = new Solid().add(new THREE.ConeGeometry(0.075, 1.25, 6).rotateX(Math.PI / 2).translate(0, 0, 0.625), c(NIGHT)), n = 26
    const at = (i: number, r: number): P => { const t = i / n, a = t * Math.PI * 2 * 3; return [Math.cos(a) * r, Math.sin(a) * r, 0.1 + t * 1.02] }, wide = (i: number) => 0.27 * (1 - 0.72 * (i / n))
    for (let i = 0; i < n; i++) s.fan([at(i, 0.03), at(i, wide(i)), at(i + 1, wide(i + 1)), at(i + 1, 0.03)], c(i % 2 ? CORAL : '#f08a6d'))
    return s.build()
  }),
}
/** Two lamps behind the window, of which one is larger. */
export const lamps = one(() => new Solid().add(box(0.3, 0.22, 0.05).translate(-0.17, 1.43, 0.69), c('#ffffff')).add(box(0.17, 0.13, 0.05).translate(0.21, 1.43, 0.69), c('#ffffff')).build())
/**
 * A stiff leg that swings by `q` from the hip, with a boot that reaches from `back` to `front`: how high the hip has to be for the boot
 * to touch the ground and not go into it, and how far from the hip it touches.
 */
export function footing(q: number, hip: number, back: number, front: number) {
  const s = Math.sin(q), c = Math.cos(q), mid = (back + front) / 2, end = q > 0 ? front : back
  return { up: hip * c + Math.max(back * s, front * s), z: (mid + (end - mid) * Math.min(1, Math.abs(q) / 0.2)) * c - hip * s }
}
