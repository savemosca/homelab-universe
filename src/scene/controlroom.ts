import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { percent, statusLabel } from '../../shared/rules/format.ts'
import type { Body } from '../../shared/universe.ts'
import { reducedMotion } from '../core/store.ts'

/**
 * A control room as the sixties and seventies saw the future, round the table that projects the map. It borrows from real
 * ones: white shells and orange cushions from the room of Cybersyn, round boards of lamps from power stations, and walls of
 * keys from the ships of films. What gives light is not made up: a lamp for every app, and reels that turn while readings come in.
 * It is one still shape with its light painted on, so that a headset draws it at once.
 */
const SIDES = 16, WIDE = 7.2, WALLS = 3.4, DOME = 4.7
/** The middle of the room is the table. It stands on a round platform, and the hall lies a step lower. */
export const MIDDLE = -1.6
const PLATFORM = 3, STEP = 0.5
/** The window: how low and how high, from the eyes, and how many sides to each hand of the one ahead. */
const LOW = -0.75, HIGH = 2.6, AHEAD = 2
/** A gallery runs round the rest of the hall. */
const GALLERY = 1.75, DEEP = 1.25
/** Where lamps hang, in a ring. */
const LAMPS = 8, LAMPS_AT = 4.7, LAMPS_UP = 2.3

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
  /** Without a glow it keeps its plain colours, for what is not at its place yet. */
  build(glow?: THREE.Color) {
    const g = mergeGeometries(this.parts)
    for (const p of this.parts) p.dispose()
    if (!glow) { g.deleteAttribute('normal'); return g }
    const { position: at, normal, color } = g.attributes, p = new THREE.Vector3(), n = new THREE.Vector3(), way = new THREE.Vector3(), c = new THREE.Color()
    const over = new THREE.Vector3(0, 2.6, MIDDLE), table = new THREE.Vector3(0, -0.4, MIDDLE), near = new THREE.Vector3()
    const from = (light: THREE.Vector3, reach: number) => { const far = way.copy(light).sub(p).length(); return Math.max(0, way.dot(n) / far) / (1 + (far / reach) ** 2) }
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i); n.fromBufferAttribute(normal, i); c.fromBufferAttribute(color, i)
      // The nearest of the lamps that hang round the hall.
      const turn = (Math.round((Math.atan2(p.x, p.z - MIDDLE) / (Math.PI * 2)) * LAMPS - 0.5) + 0.5) * ((Math.PI * 2) / LAMPS)
      near.set(Math.sin(turn) * LAMPS_AT, LAMPS_UP, MIDDLE + Math.cos(turn) * LAMPS_AT)
      const above = 0.17 + from(over, 4.2) * 0.85 + from(near, 2.6) * 0.75, below = from(table, 0.8) * 0.1
      color.setXYZ(i, c.r * above * 1.04 + glow.r * below, c.g * above + glow.g * below, c.b * above * 0.9 + glow.b * below)
    }
    g.deleteAttribute('normal')
    return g
  }
}

/** So many places in a disc of this size, in rows, and how far apart. */
function disc(count: number, size: number) {
  for (let step = size * 0.32; ; step *= 0.96) {
    const cells: [number, number][] = [], n = Math.ceil(size / step)
    for (let r = n; r >= -n; r--) for (let c = -n; c <= n; c++) if (Math.hypot(c, r) * step < size - step * 0.35) cells.push([c * step, r * step])
    if (cells.length >= count) return { step, cells }
  }
}

/** What the room shows of the map. `live` says whether it is a reading of this moment. */
export interface Shown { bodies: ReadonlyMap<string, Body>; title: string; live: boolean; at: number }

const on = (a: number, far: number, y: number, x = 0): [number, number, number] => [-Math.sin(a) * far + Math.cos(a) * x, y, MIDDLE - Math.cos(a) * far - Math.sin(a) * x]
/** Desks in the hall, by how far they are from straight ahead. Each has the screen of one machine. */
const DESKS = [0.26, -0.26, 0.68, -0.68, 1.1, -1.1, 1.52, -1.52]
const BOARD = { up: 0.55, size: 1.02 }

export class ControlRoom {
  readonly group = new THREE.Group()
  private material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false, fog: false })
  private lit = new THREE.MeshBasicMaterial({ color: '#ffe6bd', toneMapped: false, fog: false })
  private lamps?: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private reels: THREE.InstancedMesh
  private spots: THREE.Object3D[] = []
  private hands: THREE.Mesh[] = []
  private screens: THREE.CanvasTexture
  private sign: THREE.CanvasTexture
  private bodies?: ReadonlyMap<string, Body>
  private title?: string
  private turned = 0

  /** `down` is how far the platform is below the eyes. */
  constructor(down: number) {
    const { wall, dark, stripe, accent, wood, white } = paint(), s = new Shape(), side = 2 * WIDE * Math.tan(Math.PI / SIDES), corner = WIDE / Math.cos(Math.PI / SIDES)
    const pit = -down - STEP, black = dark.clone().multiplyScalar(0.45), flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2)

    // Floors: tiles in the hall, and rings that lead to the table.
    s.add(flat(new THREE.RingGeometry(0.01, PLATFORM, 64, 6)), dark, [0, -down, MIDDLE])
    s.add(new THREE.CylinderGeometry(PLATFORM, PLATFORM + 0.06, STEP, 64, 1, true), wall, [0, -down - STEP / 2, MIDDLE])
    s.add(new THREE.TorusGeometry(PLATFORM, 0.03, 6, 96).rotateX(Math.PI / 2), stripe, [0, -down, MIDDLE])
    for (let i = 0; i < 40; i++) for (let k = 0; k < 4; k++) s.add(flat(new THREE.RingGeometry(PLATFORM + k * 1.09, PLATFORM + (k + 1) * 1.09, 2, 2, (i / 40) * Math.PI * 2, Math.PI / 20)), dark.clone().multiplyScalar((i + k) % 2 ? 1.12 : 0.86), [0, pit, MIDDLE])
    for (const [r, w, y] of [[1.35, 0.05, -down], [1.45, 0.02, -down], [2.7, 0.03, -down], [5.5, 0.06, pit], [5.62, 0.02, pit]]) s.add(flat(new THREE.RingGeometry(r, r + w, 96)), stripe, [0, y + 0.006, MIDDLE])

    // The dome, open to the sky in the middle.
    s.add(new THREE.LatheGeometry([[corner, WALLS], [corner - 0.5, WALLS + 0.32], [4.6, DOME - 0.45], [2.2, DOME]].flatMap(([r, y], i, all) => (i ? [new THREE.Vector2((r + all[i - 1][0]) / 2, (y + all[i - 1][1]) / 2), new THREE.Vector2(r, y)] : [new THREE.Vector2(r, y)])), SIDES * 3), wall.clone().multiplyScalar(0.8), [0, 0, MIDDLE])
    s.add(new THREE.CylinderGeometry(2.2, 2.2, 0.3, 64, 1, true), white, [0, DOME + 0.1, MIDDLE])

    for (let i = 0; i < SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2, off = Math.min(i, SIDES - i), ahead = off <= AHEAD
      const pane = (w: number, h: number, color: THREE.Color, y: number, x = 0, out = 0) => s.add(new THREE.PlaneGeometry(w, h, Math.max(1, Math.round(w * 2)), Math.max(1, Math.round(h * 2))), color, on(a, WIDE - out, y, x), a)
      const block = (size: [number, number, number], color: THREE.Color, y: number, x = 0, out = 0, lean = 0) => s.box(size, color, on(a, WIDE - out - size[2] / 2, y, x), a, lean)
      if (ahead) {
        pane(side, LOW - pit, wall, (LOW + pit) / 2)
        pane(side, WALLS - HIGH, wall, (WALLS + HIGH) / 2)
        block([side, 0.08, 0.6], white, LOW)
        block([side, 0.1, 0.03], stripe, LOW - 0.16)
        block([side, 0.1, 0.25], dark, HIGH)
        block([side, 0.05, 0.03], stripe, HIGH + 0.12)
        // Panes, some with a round corner of steel.
        for (const x of [-side / 6, side / 6]) block([0.035, HIGH - LOW, 0.07], dark, (HIGH + LOW) / 2, x)
        block([side, 0.035, 0.07], dark, 1.55)
        // A bank of instruments under the sill.
        block([side * 0.9, 0.5, 0.3], dark, LOW - 0.55, 0, 0.02)
        for (let k = 0; k < 7; k++) {
          const x = (k - 3) * side * 0.12
          s.add(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 24).rotateX(Math.PI / 2), white, on(a, WIDE - 0.33, LOW - 0.5, x), a)
          s.add(new THREE.CircleGeometry(0.09, 24), black, on(a, WIDE - 0.342, LOW - 0.5, x), a)
          s.add(new THREE.PlaneGeometry(0.008, 0.07).translate(0, 0.03, 0).rotateZ(Math.sin(k * 2.4 + i) * 1.1), stripe, on(a, WIDE - 0.345, LOW - 0.52, x), a)
        }
      } else {
        // Wood in slats, up to the gallery and over it.
        for (let k = 0; k < 14; k++) for (const [low, high] of [[pit, GALLERY], [GALLERY, WALLS]]) pane(side / 14, high - low, wood.clone().multiplyScalar(k % 2 ? 0.8 : k % 4 ? 1.02 : 1.14), (low + high) / 2, (k - 6.5) * (side / 14))
        block([side, 0.12, 0.05], black, pit + 0.06)
        block([side, 0.09, 0.03], stripe, 1.52); block([side, 0.03, 0.03], stripe, 1.42)
        // The gallery: its floor, its edge, and what lights the wall behind.
        const reach = (WIDE - DEEP) / WIDE
        block([side * (1 + reach) * 0.5, 0.05, DEEP], dark, GALLERY)
        s.box([side * reach, 0.24, 0.06], white, on(a, WIDE - DEEP, GALLERY - 0.02), a)
        s.box([side * reach, 0.05, 0.02], stripe, on(a, WIDE - DEEP - 0.04, GALLERY - 0.02), a)
        s.box([side * reach, 0.035, 0.035], white, on(a, WIDE - DEEP, GALLERY + 0.95), a)
        for (let k = 0; k < 9; k++) s.box([0.015, 0.85, 0.015], dark, on(a, WIDE - DEEP, GALLERY + 0.52, (k - 4) * side * reach * 0.111), a)
        for (const x of [-0.8, 0, 0.8]) { s.add(new THREE.CylinderGeometry(0.27, 0.3, 0.07, 28).rotateX(Math.PI / 2), white, on(a, WIDE - 0.03, 2.62, x), a); s.add(new THREE.CircleGeometry(0.21, 28), black, on(a, WIDE - 0.07, 2.62, x), a) }
        if (off < 7) {
          // A low cabinet, its top leaning to whoever stands there, with keys on it.
          if (off !== 4) {
            block([side * 0.86, 0.72, 0.5], dark, pit + 0.36)
            block([side * 0.88, 0.05, 0.62], white, pit + 0.77, 0, 0, 0.22)
            for (let k = 0; k < 54; k++) s.box([0.075, 0.02, 0.05], k % 7 === 3 ? stripe : k % 5 === 1 ? wood : k % 4 === 2 ? dark : wall, on(a, WIDE - 0.2 - Math.floor(k / 18) * 0.12, pit + 0.835 - Math.floor(k / 18) * 0.027, ((k % 18) - 8.5) * 0.125), a, 0.22)
            for (let k = 0; k < 4; k++) { block([side * 0.19, 0.5, 0.02], wall, pit + 0.36, (k - 1.5) * side * 0.21, 0.5); block([0.12, 0.02, 0.03], black, pit + 0.54, (k - 1.5) * side * 0.21, 0.52) }
          }
          if (off === 3) {
            // Round, as the boards that show the core of a reactor.
            const { up, size } = BOARD
            s.add(new THREE.CylinderGeometry(size, size + 0.07, 0.14, 64).rotateX(Math.PI / 2), white, on(a, WIDE - 0.07, up), a)
            s.add(new THREE.CircleGeometry(size - 0.05, 64), black, on(a, WIDE - 0.145, up), a)
            for (const r of [size - 0.1, size - 0.14]) s.add(new THREE.RingGeometry(r, r + 0.012, 64), stripe, on(a, WIDE - 0.15, up), a)
            for (let k = 0; k < 36; k++) s.add(new THREE.PlaneGeometry(0.01, k % 3 ? 0.03 : 0.06).translate(0, size - 0.06, 0).rotateZ((k / 36) * Math.PI * 2), white, on(a, WIDE - 0.152, up), a)
          }
          // Tape drives, as tall as a man.
          if (off === 4) for (const x of [-0.92, 0, 0.92]) {
            block([0.86, 2.15, 0.7], white, pit + 1.08, x)
            block([0.74, 1.28, 0.03], black, pit + 1.36, x, 0.7)
            block([0.74, 0.1, 0.05], stripe, pit + 0.62, x, 0.7)
            for (let k = 0; k < 6; k++) block([0.08, 0.05, 0.03], k === 2 ? stripe : wall, pit + 0.48, x + (k - 2.5) * 0.115, 0.7)
            block([0.68, 0.24, 0.02], dark, pit + 0.24, x, 0.7)
            for (let k = 0; k < 4; k++) block([0.6, 0.012, 0.01], black, pit + 0.17 + k * 0.045, x, 0.72)
          }
          // Keys by the hundred. None is lit: they would mean nothing.
          if (off >= 5) {
            block([side * 0.86, 1.2, 0.12], dark, pit + 1.75)
            for (let k = 0; k < 216; k++) pane(0.075, 0.075, k % 13 === 5 ? stripe : k % 7 === 2 ? white : k % 5 === 1 ? wood : k % 3 ? wall : black, pit + 2.24 - Math.floor(k / 24) * 0.115, ((k % 24) - 11.5) * 0.098, 0.125)
          }
        } else if (off === 8) {
          // The way in: two leaves in a frame with cut corners.
          s.add(new THREE.CylinderGeometry(1.38, 1.38, 0.16, 8).rotateY(Math.PI / 8).rotateX(Math.PI / 2), white, on(a, WIDE - 0.05, pit + 1.24), a)
          s.add(new THREE.CylinderGeometry(1.2, 1.2, 0.2, 8).rotateY(Math.PI / 8).rotateX(Math.PI / 2), dark, on(a, WIDE - 0.05, pit + 1.24), a)
          for (const x of [-0.5, 0.5]) { block([0.94, 2.1, 0.04], wall, pit + 1.16, x, 0.15); block([0.12, 0.5, 0.03], stripe, pit + 1.2, x * 0.3, 0.18) }
        } else for (const x of [-0.7, 0.7]) block([1.1, 1.7, 0.05], wall, pit + 1.3, x)
      }
      // Ribs, from the floor into the dome.
      const rib = a + Math.PI / SIDES, tall = WALLS - pit
      s.box([0.24, tall, 0.3], white, on(rib, corner - 0.08, (WALLS + pit) / 2), rib)
      s.box([0.1, tall, 0.04], dark, on(rib, corner - 0.25, (WALLS + pit) / 2), rib)
      s.box([0.16, 0.14, 2.75], white, on(rib, 5.85, 3.97), rib, -0.2)
      s.box([0.14, 0.12, 2.5], white, on(rib, 3.4, 4.42), rib, -0.185)
    }

    // A rail round the platform, open ahead and at the steps behind.
    for (let i = 0; i < 60; i++) {
      const a = ((i + 0.5) / 60) * Math.PI * 2, away = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))
      if (away < 1.05 || away > 2.9) continue
      const long = PLATFORM * 0.95 * ((Math.PI * 2) / 60) * 1.02
      s.box([long, 0.04, 0.05], stripe, on(a, PLATFORM * 0.95, 0.92 - down), a); s.box([long, 0.02, 0.02], white, on(a, PLATFORM * 0.95, 0.5 - down), a)
      if (i % 3 === 0) s.box([0.035, 0.92, 0.035], white, on(a, PLATFORM * 0.95, 0.46 - down), a)
    }
    for (const [far, y] of [[PLATFORM + 0.2, -0.17], [PLATFORM + 0.5, -0.34]]) s.box([1.5, 0.05, 0.34], white, on(Math.PI, far, y - down), Math.PI)

    // White shells on one leg.
    const chair = (a: number, far: number, floor: number, turn: number) => {
      const seat = floor + 0.46, at = (y: number) => on(a, far, y)
      s.add(new THREE.SphereGeometry(0.33, 24, 8, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45).scale(1, 0.55, 1), white, at(seat + 0.08), turn)
      s.add(new THREE.SphereGeometry(0.34, 20, 10, Math.PI * 0.95, Math.PI * 1.1, Math.PI * 0.16, Math.PI * 0.42).scale(1, 1.35, 1).scale(-1, 1, -1), white, at(seat + 0.12), turn + Math.PI)
      s.add(new THREE.CylinderGeometry(0.25, 0.24, 0.07, 24), stripe, at(seat + 0.03), turn)
      s.add(new THREE.CylinderGeometry(0.03, 0.03, 0.38, 10), dark, at(floor + 0.2), turn)
      s.add(new THREE.CylinderGeometry(0.05, 0.26, 0.05, 24), dark, at(floor + 0.025), turn)
    }
    // Those at the table are turned to it. The place before the keys is yours.
    for (const a of [1.3, 2.1, -1.3, -2.1]) chair(a, 1.85, -down, a)

    // Desks in the hall, each with a round screen, and somebody's place before it.
    for (const a of DESKS) {
      const far = 5.05, up = pit + 0.74
      s.box([1.5, 0.68, 0.6], dark, on(a, far + 0.1, pit + 0.34), a)
      s.box([1.62, 0.06, 0.95], white, on(a, far, up), a)
      s.box([1.62, 0.03, 0.02], stripe, on(a, far - 0.48, up), a)
      s.box([0.8, 0.05, 0.28], dark, on(a, far - 0.24, up + 0.05), a, 0.16)
      for (let k = 0; k < 36; k++) s.box([0.045, 0.02, 0.045], k % 8 === 3 ? stripe : wall, on(a, far - 0.16 - Math.floor(k / 12) * 0.075, up + 0.092 - Math.floor(k / 12) * 0.012, ((k % 12) - 5.5) * 0.06), a, 0.16)
      s.add(new THREE.CylinderGeometry(0.09, 0.14, 0.1, 20), dark, on(a, far + 0.15, up + 0.07), a)
      s.add(new THREE.SphereGeometry(0.36, 28, 18).scale(1, 0.84, 0.86), white, on(a, far + 0.15, up + 0.4), a)
      s.add(new THREE.CylinderGeometry(0.27, 0.3, 0.14, 32).rotateX(Math.PI / 2).scale(1, 0.86, 1), dark, on(a, far - 0.13, up + 0.4), a)
      for (const x of [-0.6, 0.6]) { s.add(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), dark, on(a, far + 0.2, up + 0.18, x), a); s.add(new THREE.ConeGeometry(0.1, 0.12, 16, 1, true), stripe, on(a, far + 0.2, up + 0.38, x), a) }
      chair(a, far - 0.95, pit, a + Math.PI)
    }

    // The board with the name, over the window.
    s.box([side * 0.86, 0.52, 0.08], black, on(0, WIDE - 0.2, 3.04), 0)
    // A clock for the hour of the map.
    const [cx, cy, cz] = on((-5 / SIDES) * Math.PI * 2, WIDE - 0.1, 1.02), turn = (-5 / SIDES) * Math.PI * 2
    s.add(new THREE.CylinderGeometry(0.33, 0.36, 0.1, 40).rotateX(Math.PI / 2), stripe, [cx, cy, cz], turn)
    s.add(new THREE.CircleGeometry(0.3, 40).translate(0, 0, 0.055), white.clone().multiplyScalar(1.6), [cx, cy, cz], turn)
    for (let k = 0; k < 12; k++) s.add(new THREE.PlaneGeometry(k % 3 ? 0.012 : 0.024, 0.05).translate(0, 0.25, 0.058).rotateZ((k / 12) * Math.PI * 2), black, [cx, cy, cz], turn)

    // Lamps on rods, and three rings over the table.
    for (let i = 0; i < LAMPS; i++) { const a = ((i + 0.5) / LAMPS) * Math.PI * 2; s.add(new THREE.CylinderGeometry(0.01, 0.01, 2, 6), white, on(a, LAMPS_AT, LAMPS_UP + 1.15), a); s.add(new THREE.CylinderGeometry(0.05, 0.12, 0.1, 16), stripe, on(a, LAMPS_AT, LAMPS_UP + 0.2), a) }
    const lights: THREE.BufferGeometry[] = []
    for (let i = 0; i < LAMPS; i++) lights.push(new THREE.SphereGeometry(0.19, 20, 14).translate(...on(((i + 0.5) / LAMPS) * Math.PI * 2, LAMPS_AT, LAMPS_UP)))
    for (const [r, y] of [[1.3, 2.75], [0.95, 3.05], [0.6, 3.35]]) {
      lights.push(new THREE.TorusGeometry(r, 0.022, 8, 72).rotateX(Math.PI / 2).translate(0, y - 0.035, MIDDLE))
      s.add(new THREE.TorusGeometry(r, 0.04, 8, 72).rotateX(Math.PI / 2), white, [0, y, MIDDLE])
    }
    lights.push(new THREE.TorusGeometry(2.2, 0.035, 8, 80).rotateX(Math.PI / 2).translate(0, DOME - 0.02, MIDDLE))
    const light = mergeGeometries(lights)
    for (const l of lights) l.dispose()
    this.group.add(new THREE.Mesh(s.build(accent), this.material), new THREE.Mesh(light, this.lit))

    // Reels.
    const r = new Shape(), pale = new THREE.Color('#e9e1cf'), brown = new THREE.Color('#4a3a2c')
    r.add(new THREE.CircleGeometry(0.2, 32), brown); r.add(new THREE.RingGeometry(0.262, 0.28, 40), pale, [0, 0, 0.004]); r.add(new THREE.CircleGeometry(0.07, 20), pale, [0, 0, 0.004])
    for (let i = 0; i < 3; i++) r.add(new THREE.PlaneGeometry(0.06, 0.21).translate(0, 0.165, 0).rotateZ((i / 3) * Math.PI * 2), pale, [0, 0, 0.004])
    for (const i of [4, SIDES - 4]) for (const x of [-0.92, 0, 0.92]) for (const y of [1.68, 1.05]) {
      const a = (i / SIDES) * Math.PI * 2, o = new THREE.Object3D()
      o.position.set(...on(a, WIDE - 0.745, pit + y, x)); o.rotation.set(0, a, 0, 'YXZ')
      this.spots.push(o)
    }
    this.reels = new THREE.InstancedMesh(r.build(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }), this.spots.length)
    this.reels.frustumCulled = false
    this.wind()

    for (const [w, h] of [[0.026, 0.17], [0.016, 0.25]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2 - 0.02, 0.065 + w / 10), new THREE.MeshBasicMaterial({ color: '#1a1512', toneMapped: false, fog: false }))
      m.position.set(cx, cy, cz); m.rotation.set(0, turn, 0, 'YXZ')
      this.hands.push(m)
    }

    const paper = (w: number, h: number) => { const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }
    this.screens = paper(1024, 512); this.sign = paper(1024, 192)
    const glass = DESKS.map((a, i) => {
      const g = new THREE.CircleGeometry(0.245, 32).scale(1, 0.86, 1), uv = g.attributes.uv
      for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % 4) + uv.getX(k)) / 4, 1 - (Math.floor(i / 4) + 1 - uv.getY(k)) / 2)
      return g.rotateY(a).translate(...on(a, 5.05 - 0.205, pit + 1.14))
    })
    const faces = mergeGeometries(glass)
    for (const g of glass) g.dispose()
    const seen = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map, toneMapped: false, fog: false })
    const name = new THREE.Mesh(new THREE.PlaneGeometry(side * 0.84, side * 0.84 * (192 / 1024)), seen(this.sign))
    name.position.set(...on(0, WIDE - 0.245, 3.04))
    this.group.add(this.reels, ...this.hands, new THREE.Mesh(faces, seen(this.screens)), name)
  }

  private wind() {
    this.spots.forEach((o, i) => { o.rotation.z = -this.turned * (i % 2 ? 0.8 : 1) + i; o.updateMatrix(); this.reels.setMatrixAt(i, o.matrix) })
    this.reels.instanceMatrix.needsUpdate = true
  }

  update(dt: number, { bodies, title, live, at }: Shown) {
    if (live && !reducedMotion()) { this.turned += dt * 0.9; this.wind() }
    const d = new Date(at), minutes = d.getHours() * 60 + d.getMinutes()
    this.hands[0].rotation.z = -(minutes / 720) * Math.PI * 2; this.hands[1].rotation.z = -((minutes % 60) / 60) * Math.PI * 2
    if (title !== this.title) { this.title = title; this.write(title) }
    if (bodies === this.bodies) return
    this.bodies = bodies
    const all = [...bodies.values()].sort((a, b) => a.id.localeCompare(b.id))
    this.light(all.slice(0, 400))
    this.watch(all.filter((b) => b.kind === 'node').concat(all.filter((b) => b.kind === 'vm' || b.kind === 'device')).slice(0, DESKS.length))
  }

  private write(title: string) {
    const canvas = this.sign.image as HTMLCanvasElement, c = canvas.getContext('2d')!
    c.fillStyle = '#14100c'; c.fillRect(0, 0, canvas.width, canvas.height)
    c.fillStyle = '#ffb35c'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.font = `600 96px ${css('--mono', 'monospace')}`; c.letterSpacing = '14px'
    c.fillText(title.toUpperCase(), 512 + 7, 100, 940)
    this.sign.needsUpdate = true
  }

  /** The screens on the desks: how full a machine is, and how it does. */
  private watch(machines: Body[]) {
    const canvas = this.screens.image as HTMLCanvasElement, c = canvas.getContext('2d')!, mono = css('--mono', 'monospace')
    c.fillStyle = '#0b0d0a'; c.fillRect(0, 0, canvas.width, canvas.height)
    c.textAlign = 'center'; c.textBaseline = 'middle'
    machines.forEach((b, i) => {
      const x = (i % 4) * 256 + 128, y = Math.floor(i / 4) * 256 + 128
      c.fillStyle = b.status === 'healthy' ? '#ffb35c' : b.status === 'down' ? '#ff5f4e' : b.status === 'degraded' ? '#ffd23f' : '#9a9284'
      c.font = `600 26px ${mono}`; c.fillText(b.name.toUpperCase(), x, y - 66, 180)
      if (b.memoryRatio === undefined) { c.font = `600 30px ${mono}`; c.fillText(statusLabel[b.status].toUpperCase(), x, y + 8, 200); return }
      c.font = `600 58px ${mono}`; c.fillText(percent(b.memoryRatio), x, y - 8)
      const full = Math.round(b.memoryRatio * 12)
      for (let k = 0; k < 12; k++) { c.globalAlpha = k < full ? 1 : 0.22; c.fillRect(x - 84 + k * 14.2, y + 34, 11, 20) }
      c.globalAlpha = 1
      c.font = `500 20px ${mono}`; c.fillText(`CPU ${percent(b.cpuRatio)}`, x, y + 78)
    })
    c.fillStyle = '#0000003d'
    for (let y = 0; y < canvas.height; y += 4) c.fillRect(0, y, canvas.width, 1.5)
    this.screens.needsUpdate = true
  }

  /** A lamp for each, half of them on either board. */
  private light(all: Body[]) {
    if (this.lamps?.count !== all.length) {
      this.lamps?.removeFromParent(); this.lamps?.dispose(); this.lamps?.geometry.dispose(); this.lamps?.material.dispose()
      this.lamps = undefined
      if (!all.length) return
      this.lamps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 0.5, 1, 16).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), all.length)
      this.lamps.frustumCulled = false
      const o = new THREE.Object3D(), half = Math.ceil(all.length / 2), { step, cells } = disc(half, BOARD.size - 0.18)
      for (let i = 0; i < all.length; i++) {
        const right = i < half, [x, y] = cells[right ? i : i - half], a = ((right ? SIDES - 3 : 3) / SIDES) * Math.PI * 2
        o.position.set(...on(a, WIDE - 0.16, y + BOARD.up, x))
        o.rotation.y = a; o.scale.set(step * 0.66, step * 0.66, 0.04); o.updateMatrix()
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
    this.lamps?.dispose(); this.reels.dispose(); this.screens.dispose(); this.sign.dispose()
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose() } })
    this.group.removeFromParent()
  }
}
