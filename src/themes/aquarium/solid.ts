import * as THREE from 'three'

export type P = [x: number, y: number, z: number]
export type Sway = (p: P) => P
export const still: Sway = () => [0, 0, 0]
/** Colour, and how much of it gives way to the colour of the group. */
export type Coat = [hex: string, paint: number]

/** Collects flat faces: position, colour, `paint` and `sway`, how far each corner moves with the stroke. */
export class Solid {
  private position: number[] = []; private color: number[] = []; private paint: number[] = []; private sway: number[] = []
  private c = new THREE.Color()
  private up = 0
  faces() { return this.paint.length / 3 }
  /** Whatever is drawn next stands on this height, while `sway` still counts from its own foot. */
  lift(y: number) { this.up = y; return this }
  tri(a: P, b: P, c: P, [hex, paint]: Coat, sway: Sway = still) {
    this.c.set(hex)
    for (const p of [a, b, c]) { this.position.push(p[0], p[1] + this.up, p[2]); this.color.push(this.c.r, this.c.g, this.c.b); this.paint.push(paint); this.sway.push(...sway(p)) }
    return this
  }
  /** A flat shape given by its outline. */
  fan(points: P[], coat: Coat, sway: Sway = still) { for (let i = 1; i + 1 < points.length; i++) this.tri(points[0], points[i], points[i + 1], coat, sway); return this }
  /** Fins on both sides at once. */
  pair(points: P[], coat: Coat, sway: Sway = still) { return this.fan(points, coat, sway).fan(points.map(([x, y, z]): P => [-x, y, z]), coat, sway) }
  add(g: THREE.BufferGeometry, coat: Coat, sway: Sway = still) {
    const flat = g.index ? g.toNonIndexed() : g, p = flat.getAttribute('position'), v = (i: number): P => [p.getX(i), p.getY(i), p.getZ(i)]
    for (let i = 0; i < p.count; i += 3) this.tri(v(i), v(i + 1), v(i + 2), coat, sway)
    g.dispose(); flat.dispose()
    return this
  }
  /** A tapered link whose end faces are centred on the two joints. */
  link(from: P, to: P, base: number, tip: number, color: string) {
    const start = new THREE.Vector3(...from), end = new THREE.Vector3(...to)
    const axis = end.clone().sub(start), length = axis.length(), mid = start.lerp(end, 0.5)
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize())
    return this.add(new THREE.CylinderGeometry(tip, base, length, 5).applyQuaternion(turn)
      .translate(mid.x, mid.y, mid.z), [color, 0])
  }
  /** A finished solid, with its colours, moved into place. */
  take(g: THREE.BufferGeometry, m: THREE.Matrix4) {
    const at = (name: string) => g.getAttribute(name) as THREE.BufferAttribute, p = at('position'), v = new THREE.Vector3(), color = at('color').array, paint = at('paint').array
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); this.position.push(v.x, v.y, v.z); this.color.push(color[i * 3], color[i * 3 + 1], color[i * 3 + 2]); this.paint.push(paint[i]); this.sway.push(0, 0, 0) }
    return this
  }
  /** Skin over rings along z, from the nose to the tail. `coat` is asked for each face. */
  loft(rings: [z: number, wide: number, high: number, lift?: number][], coat: (ring: number, around: number) => Coat, sway: Sway = still, sides = 10) {
    const at = rings.map(([z, w, h, y = 0]) => Array.from({ length: sides }, (_, i): P => { const a = ((i + 0.5) / sides) * Math.PI * 2; return [Math.cos(a) * w, Math.sin(a) * h + y, z] }))
    for (let r = 0; r + 1 < at.length; r++) for (let i = 0; i < sides; i++) { const j = (i + 1) % sides, c = coat(r, i / sides); this.tri(at[r][i], at[r + 1][i], at[r + 1][j], c, sway).tri(at[r][i], at[r + 1][j], at[r][j], c, sway) }
    for (const r of [0, at.length - 1]) {
      const [z, , , y = 0] = rings[r]
      for (let i = 0; i < sides; i++) {
        const a = at[r][i], b = at[r][(i + 1) % sides]
        this.tri(r === 0 ? a : b, r === 0 ? b : a, [0, y, z], coat(Math.min(r, at.length - 2), i / sides), sway)
      }
    }
    return this
  }
  eyes(x: number, y: number, z: number, size = 0.035, sway: Sway = still) {
    for (const s of [-1, 1]) this.add(new THREE.IcosahedronGeometry(size, 0).translate(s * x, y, z), ['#ffffff', 0], sway).add(new THREE.IcosahedronGeometry(size * 0.62, 0).translate(s * (x + size * 0.6), y, z + size * 0.3), ['#07121c', 0], sway)
    return this
  }
  build() {
    const g = new THREE.BufferGeometry(), set = (name: string, list: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, n))
    set('position', this.position, 3); set('color', this.color, 3); set('paint', this.paint, 1); set('sway', this.sway, 3)
    g.computeVertexNormals()
    return g
  }
}
/** Light and shade of flat faces painted into their colours, for what is drawn without lamps. */
export function shaded(g: THREE.BufferGeometry) {
  const n = g.getAttribute('normal'), k = g.getAttribute('color'), v = new THREE.Vector3(), sun = new THREE.Vector3(0.55, 0.6, 0.6).normalize()
  for (let i = 0; i < k.count; i++) { const b = 0.72 + 0.5 * v.fromBufferAttribute(n, i).dot(sun); k.setXYZ(i, k.getX(i) * b, k.getY(i) * b, k.getZ(i) * b) }
  return g
}
/** Back dark, belly pale, as in every sea. `mark` may paint over it. */
export const coat = (mark?: (ring: number, around: number) => Coat | undefined): ((ring: number, around: number) => Coat) => (r, a) => mark?.(r, a) ?? (a > 0.55 && a < 0.95 ? ['#f3efe2', 0.3] : a > 0.13 && a < 0.37 ? ['#a9a9a9', 1] : ['#eeeeee', 1])
