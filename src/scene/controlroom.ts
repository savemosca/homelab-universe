import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Body } from '../../shared/universe.ts'

/**
 * A control room as the sixties and seventies saw the future, round the table that projects the map. It borrows from real
 * ones: white shells and orange cushions from the room of Cybersyn, round boards of lamps from power stations, and walls of
 * keys from the ships of films. What gives light is not made up: a lamp for every app, and reels that turn while readings come in.
 * It is one still shape with its light painted on, so that a headset draws it at once.
 */
const SIDES = 12, WIDE = 3.4, CEILING = 1.15
/** The middle of the room is the table. */
export const MIDDLE = -1.35
/** The window: how low and how high, from the eyes, and how many sides to each hand of the one ahead. */
const LOW = -0.3, HIGH = 0.8, AHEAD = 1

interface Paint { wall: THREE.Color; dark: THREE.Color; stripe: THREE.Color; accent: THREE.Color; wood: THREE.Color; white: THREE.Color }
export const css = (name: string, or: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || or
export function paint(): Paint {
  const ground = new THREE.Color(css('--bg', '#05070d'))
  return { wall: ground.clone().lerp(new THREE.Color('#d8c8a8'), 0.62), dark: ground.clone().lerp(new THREE.Color('#4a4036'), 0.62), wood: ground.clone().lerp(new THREE.Color('#9a5f33'), 0.72), white: ground.clone().lerp(new THREE.Color('#f3ead8'), 0.85), stripe: new THREE.Color('#d9702a'), accent: new THREE.Color(css('--accent', '#ffffff')) }
}

/** Collects parts, then lights them: a lamp under the ceiling, and the projection on the table. */
export class Shape {
  private parts: THREE.BufferGeometry[] = []
  private place = new THREE.Matrix4()
  add(geometry: THREE.BufferGeometry, color: THREE.Color, [x, y, z]: [number, number, number] = [0, 0, 0], turn = 0, lean = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone()
    geometry.dispose()
    g.deleteAttribute('uv')
    g.applyMatrix4(this.place.makeRotationFromEuler(new THREE.Euler(lean, turn, 0, 'YXZ')).setPosition(x, y, z))
    const n = g.attributes.position.count, c = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) color.toArray(c, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    this.parts.push(g)
  }
  box(size: [number, number, number], color: THREE.Color, at: [number, number, number], turn = 0, lean = 0) { this.add(new THREE.BoxGeometry(...size), color, at, turn, lean) }
  build(glow: THREE.Color) {
    const g = mergeGeometries(this.parts)
    for (const p of this.parts) p.dispose()
    const { position: at, normal, color } = g.attributes, p = new THREE.Vector3(), n = new THREE.Vector3(), way = new THREE.Vector3(), c = new THREE.Color()
    const lamp = new THREE.Vector3(0, CEILING - 0.05, MIDDLE), table = new THREE.Vector3(0, -0.5, MIDDLE)
    const from = (light: THREE.Vector3, reach: number) => { const far = way.copy(light).sub(p).length(); return Math.max(0, way.dot(n) / far) / (1 + (far / reach) ** 2) }
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i); n.fromBufferAttribute(normal, i); c.fromBufferAttribute(color, i)
      const above = 0.26 + from(lamp, 2.4) * 1.05, below = from(table, 0.8) * 0.1
      color.setXYZ(i, c.r * above * 1.04 + glow.r * below, c.g * above + glow.g * below, c.b * above * 0.9 + glow.b * below)
    }
    g.deleteAttribute('normal')
    return g
  }
}

/** So many places in a disc, in rows, and how far apart. */
function disc(count: number) {
  for (let step = 0.18; ; step *= 0.96) {
    const cells: [number, number][] = [], n = Math.ceil(0.5 / step)
    for (let r = n; r >= -n; r--) for (let c = -n; c <= n; c++) if (Math.hypot(c, r) * step < 0.5 - step * 0.35) cells.push([c * step, r * step])
    if (cells.length >= count) return { step, cells }
  }
}

export class ControlRoom {
  readonly group = new THREE.Group()
  private material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false, fog: false })
  private lit = new THREE.MeshBasicMaterial({ toneMapped: false, fog: false })
  private lamps?: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private reels: THREE.Mesh[] = []
  private bodies?: ReadonlyMap<string, Body>

  /** `down` is how far the floor is below the eyes. */
  constructor(down: number) {
    const { wall, dark, stripe, accent, wood, white } = paint(), s = new Shape(), side = 2 * WIDE * Math.tan(Math.PI / SIDES), tall = CEILING + down
    const on = (a: number, far: number, y: number, x = 0): [number, number, number] => [-Math.sin(a) * far + Math.cos(a) * x, y, MIDDLE - Math.cos(a) * far - Math.sin(a) * x]
    const sheet = (h: number, color: THREE.Color, a: number, y: number, far = WIDE) => s.add(new THREE.PlaneGeometry(side, h, 6, Math.max(1, Math.round(h * 5))), color, on(a, far, y), a)
    s.add(new THREE.CircleGeometry(WIDE / Math.cos(Math.PI / SIDES), SIDES * 4, 0).rotateX(-Math.PI / 2), dark, [0, -down, MIDDLE])
    for (const [r, w] of [[1.25, 0.05], [2.4, 0.03]]) s.add(new THREE.RingGeometry(r, r + w, 48).rotateX(-Math.PI / 2), stripe, [0, -down + 0.004, MIDDLE])
    s.add(new THREE.RingGeometry(0.75, WIDE / Math.cos(Math.PI / SIDES), SIDES * 4, 4).rotateX(Math.PI / 2), dark, [0, CEILING, MIDDLE])
    for (let i = 0; i < SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2, off = Math.min(i, SIDES - i)
      if (off <= AHEAD) {
        sheet(LOW + down, wall, a, (LOW - down) / 2)
        sheet(CEILING - HIGH, wall, a, (CEILING + HIGH) / 2)
        // A deep sill, and a frame with a thin line of light.
        s.box([side, 0.05, 0.3], dark, on(a, WIDE - 0.12, LOW), a)
        s.box([side, 0.06, 0.14], dark, on(a, WIDE - 0.05, HIGH), a)
        s.box([side * 0.96, 0.05, 0.02], stripe, on(a, WIDE - 0.02, LOW - 0.2), a)
      } else {
        // Wood in slats, and plaster over it.
        for (let k = 0; k < 9; k++) {
          const w = side / 9, h = 0.72 + down
          s.add(new THREE.PlaneGeometry(w, h, 1, 8), wood.clone().multiplyScalar(k % 2 ? 0.82 : 1.05), on(a, WIDE, (0.72 - down) / 2, (k - 4) * w), a)
        }
        s.add(new THREE.PlaneGeometry(side, CEILING - 0.72, 6, 2), wall, on(a, WIDE - 0.001, (CEILING + 0.72) / 2), a)
        s.box([side * 0.98, 0.07, 0.02], stripe, on(a, WIDE - 0.02, 0.86), a)
        s.box([side * 0.98, 0.025, 0.02], stripe, on(a, WIDE - 0.02, 0.77), a)
        // A cabinet at the foot of the wall, its top leaning to whoever stands there.
        if (off < 5) {
          s.box([side * 0.8, down - 0.75, 0.42], dark, on(a, WIDE - 0.24, (-0.75 - down) / 2), a)
          s.box([side * 0.8, 0.04, 0.44], wall, on(a, WIDE - 0.26, -0.73), a, 0.18)
        }
        // Boards for the lamps, and those for the reels.
        // Round, as the boards that show the core of a reactor.
        if (off === 2) {
          s.add(new THREE.CylinderGeometry(0.62, 0.66, 0.08, 40).rotateX(Math.PI / 2), wall, on(a, WIDE - 0.04, 0.06), a)
          s.add(new THREE.CircleGeometry(0.57, 40), dark, on(a, WIDE - 0.085, 0.06), a)
          s.add(new THREE.RingGeometry(0.53, 0.54, 40), stripe, on(a, WIDE - 0.088, 0.06), a)
        }
        if (off === 3) s.box([side * 0.8, 1.1, 0.12], dark, on(a, WIDE - 0.07, 0.08), a)
        if (off === 4) for (const y of [0.36, -0.12]) {
          s.box([side * 0.76, 0.42, 0.1], dark, on(a, WIDE - 0.06, y), a)
          // Keys by the dozen. None is lit: they would mean nothing.
          for (let k = 0; k < 60; k++) s.add(new THREE.PlaneGeometry(0.078, 0.052), k % 7 === 3 ? stripe : k % 5 === 1 ? wood : k % 11 === 4 ? white : wall, on(a, WIDE - 0.115, y + 0.14 - Math.floor(k / 12) * 0.07, ((k % 12) - 5.5) * 0.1), a)
        }
        // The way in.
        if (off === 6) { s.box([1.15, down + 0.75, 0.08], dark, on(a, WIDE - 0.03, (0.75 - down) / 2), a); for (const x of [-0.27, 0.27]) s.box([0.5, down + 0.65, 0.04], wall, on(a, WIDE - 0.09, (0.65 - down) / 2, x), a) }
      }
      const rib = a + Math.PI / SIDES, corner = WIDE / Math.cos(Math.PI / SIDES)
      s.box([0.13, tall, 0.16], dark, on(rib, corner - 0.06, (CEILING - down) / 2), rib)
      s.box([0.1, 0.08, corner - 0.75], dark, on(rib, (corner + 0.75) / 2, CEILING - 0.05), rib)
    }
    // White shells on one leg, turned to the table. The place before the keys is yours.
    for (const a of [1.15, 1.95, -1.15, -1.95]) {
      const seat = 0.46 - down, at = (y: number, far = 1.62) => on(a, far, y)
      s.add(new THREE.SphereGeometry(0.33, 24, 8, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45).scale(1, 0.55, 1), white, at(seat + 0.08), a)
      s.add(new THREE.SphereGeometry(0.34, 20, 10, Math.PI * 0.95, Math.PI * 1.1, Math.PI * 0.16, Math.PI * 0.42).scale(1, 1.35, 1).scale(-1, 1, -1), white, at(seat + 0.12), a + Math.PI)
      s.add(new THREE.CylinderGeometry(0.25, 0.24, 0.07, 24), stripe, at(seat + 0.03), a)
      s.add(new THREE.CylinderGeometry(0.03, 0.03, seat + down - 0.08, 10), dark, at((seat - 0.08 - down) / 2), a)
      s.add(new THREE.CylinderGeometry(0.05, 0.26, 0.05, 24), dark, at(0.025 - down), a)
    }
    this.group.add(new THREE.Mesh(s.build(accent), this.material))

    this.lit.color.set('#ffe6bd')
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.018, 6, 64).rotateX(Math.PI / 2), this.lit)
    ring.position.set(0, CEILING - 0.03, MIDDLE)
    this.group.add(ring)
    const reel = () => {
      const r = new Shape(), pale = new THREE.Color('#cfc8b8'), n = new THREE.Color(0)
      r.add(new THREE.CircleGeometry(0.2, 32), new THREE.Color('#3a322a')); r.add(new THREE.RingGeometry(0.185, 0.205, 32), pale, [0, 0, 0.004]); r.add(new THREE.CircleGeometry(0.06, 20), pale, [0, 0, 0.004])
      for (let i = 0; i < 3; i++) { const b = new THREE.PlaneGeometry(0.05, 0.14).translate(0, 0.12, 0).rotateZ((i / 3) * Math.PI * 2); r.add(b, pale, [0, 0, 0.004]) }
      return r.build(n)
    }
    const spool = reel(), spin = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false })
    // Painted at the origin, in the dark: here it is given its own light.
    spin.color.setScalar(2.2)
    for (const i of [3, SIDES - 3]) for (const y of [0.34, -0.18]) {
      const a = (i / SIDES) * Math.PI * 2, m = new THREE.Mesh(spool, spin)
      m.position.set(...on(a, WIDE - 0.14, y, y > 0 ? -0.2 : 0.2)); m.rotation.y = a
      this.reels.push(m); this.group.add(m)
    }
  }

  /** `bodies` are the apps as the map knows them now, and `live` whether that is a reading of this moment. */
  update(dt: number, bodies: ReadonlyMap<string, Body>, live: boolean) {
    if (live) for (const r of this.reels) r.rotateZ(-dt * 0.9)
    if (bodies === this.bodies) return
    this.bodies = bodies
    const all = [...bodies.values()].sort((a, b) => a.id.localeCompare(b.id)).slice(0, 240)
    if (this.lamps?.count !== all.length) {
      this.lamps?.removeFromParent(); this.lamps?.dispose(); this.lamps?.geometry.dispose(); this.lamps?.material.dispose()
      this.lamps = undefined
      if (!all.length) return
      this.lamps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 12).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), all.length)
      // The first half to the right, where it is in view beside the map.
      const o = new THREE.Object3D(), half = Math.ceil(all.length / 2), { step, cells } = disc(half)
      for (let i = 0; i < all.length; i++) {
        const right = i < half, k = right ? i : i - half, a = ((right ? SIDES - 2 : 2) / SIDES) * Math.PI * 2
        const [x, y] = [cells[k][0], cells[k][1] + 0.06], far = WIDE - 0.09
        o.position.set(-Math.sin(a) * far + Math.cos(a) * x, y, MIDDLE - Math.cos(a) * far - Math.sin(a) * x)
        o.rotation.y = a; o.scale.set(step * 0.62, step * 0.62, 0.03); o.updateMatrix()
        this.lamps.setMatrixAt(i, o.matrix)
      }
      this.group.add(this.lamps)
    }
    const c = new THREE.Color(), colors = new Map<string, string>()
    all.forEach((b, i) => {
      if (!colors.has(b.status)) colors.set(b.status, css(`--${b.status}`, '#6b7280'))
      this.lamps!.setColorAt(i, c.set(colors.get(b.status)!))
    })
    this.lamps!.instanceColor!.needsUpdate = true
  }

  dispose() {
    this.lamps?.dispose()
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose() } })
    this.group.removeFromParent()
  }
}
