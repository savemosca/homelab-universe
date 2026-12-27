import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ControlRoom, css, MIDDLE, paint, Shape, type Shown } from './controlroom.ts'
import { Mirror } from './mirror.ts'
import type { Head } from './table.ts'

/**
 * The other way to have the map in a headset: over a console, with real keys and screens in frames. It is furniture round
 * the same map, the same page and the same rays, in the colours of whatever theme is on.
 * No light of the scene falls on it, as each theme has its own: every side has its shade from the start.
 */
const box = (() => {
  const g = new THREE.BoxGeometry(1, 1, 1), shade = [0.5, 0.5, 1.15, 0.35, 0.8, 0.3]
  g.setAttribute('color', new THREE.Float32BufferAttribute(shade.flatMap((s) => Array<number>(12).fill(s)), 3))
  return g
})()
/** Metres for a pixel of a key, whose sizes on the page are in ui.css. */
const KEY = 0.00132
const WIDE = 108, HIGH = 56, STEP = 116, SLOTS = 7
/** How far a key stands out, and how much of that is left under a finger. */
const OUT = 0.022, DOWN = 0.007
/** How high the glass is that the map comes from. */
const GLASS = -0.76

/**
 * A city goes on past the machine one looks at, and would bury the desk. So it ends at the edges of the plate, as a model
 * does. `city` is said by the scene; the edges are only there while there is a console, and in terms of the map.
 */
export const cut = { city: false, edges: [] as THREE.Plane[] }
export const cutAway = (p: THREE.Vector3) => cut.edges.some((e) => e.distanceToPoint(p) < 0)
/** At the sides, in front and behind, in metres from the seat. */
const EDGES = [new THREE.Plane(new THREE.Vector3(1, 0, 0), 0.74), new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0.74), new THREE.Plane(new THREE.Vector3(0, 0, -1), -1), new THREE.Plane(new THREE.Vector3(0, 0, 1), 2.26)]

/** The rim of the table slopes to whoever stands at it, all the way round: from here to there, and how high at each. */
const RIM = { from: 0.66, to: 0.99, up: -0.495, down: -0.66 }
const SLOPE = Math.atan2(RIM.up - RIM.down, RIM.to - RIM.from), LEAN = SLOPE - Math.PI / 2
/** Where the keys are on it, from the middle of the table. */
const REACH = 0.83
/** A place on the rim, `turn` round from the viewer, and `out` of it. */
const onRim = (turn: number, r: number, out = 0): [number, number, number] => {
  const far = r + Math.sin(SLOPE) * out, y = RIM.up - (r - RIM.from) * Math.tan(SLOPE) + Math.cos(SLOPE) * out
  return [Math.sin(turn) * far, y, MIDDLE + Math.cos(turn) * far]
}
/** A key bent to the curve of the rim. */
const bent = (() => {
  const g = new THREE.BoxGeometry(WIDE * KEY, HIGH * KEY, 1, 8, 1, 1), at = g.attributes.position, shade: number[] = []
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), r = REACH / Math.cos(SLOPE)
    at.setXY(i, x * (1 - y / r), y + (x * x) / (2 * r))
    const n = g.attributes.normal
    shade.push(...Array<number>(3).fill(n.getZ(i) > 0.5 ? 1.15 : n.getY(i) > 0.5 ? 0.9 : 0.45))
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3))
  return g
})()

interface Key { cap: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; label: Mirror; out: number }

export class Console {
  readonly group = new THREE.Group()
  readonly keys: Key[] = []
  private deck = new THREE.Group()
  private lamp: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private glow: THREE.MeshBasicMaterial
  private beam: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>
  private ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private searched = 0
  private clipped = new Set<THREE.Material>()

  constructor() {
    const { group, deck } = this, ground = new THREE.Color(css('--bg', '#05070d')), accent = new THREE.Color(css('--accent', '#ffffff'))
    this.glow = new THREE.MeshBasicMaterial({ color: accent, toneMapped: false, fog: false })
    // Two lines of light: where the map comes from, and along the rim.
    const lines = [new THREE.TorusGeometry(0.3, 0.005, 6, 48).rotateX(Math.PI / 2).translate(0, GLASS + 0.004, 0), new THREE.TorusGeometry(RIM.from - 0.012, 0.005, 6, 80).rotateX(Math.PI / 2).translate(0, RIM.up + 0.002, 0)]
    this.ring = new THREE.Mesh(mergeGeometries(lines), this.glow)
    this.ring.position.z = MIDDLE
    for (const l of lines) l.dispose()
    const cone = new THREE.CylinderGeometry(0.6, 0.3, 0.32, 40, 1, true)
    cone.setAttribute('color', new THREE.Float32BufferAttribute(Array.from(cone.attributes.position.array).flatMap((_, i, all) => (i % 3 === 1 ? Array<number>(3).fill(all[i] < 0 ? 1 : 0) : [])), 3))
    this.beam = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: accent, vertexColors: true, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, fog: false }))
    this.beam.position.set(0, GLASS + 0.165, MIDDLE)
    for (let i = 0; i < SLOTS; i++) {
      const holder = new THREE.Group(), turn = ((i - (SLOTS - 1) / 2) * STEP * KEY) / REACH
      holder.position.set(...onRim(turn, REACH, 0.003)); holder.rotation.set(LEAN, turn, 0, 'YXZ')
      const cap: Key['cap'] = new THREE.Mesh(bent, new THREE.MeshBasicMaterial({ color: ground.clone().lerp(new THREE.Color('#8f8370'), 0.38), vertexColors: true, toneMapped: false, fog: false }))
      const label = new Mirror(100)
      holder.add(cap, label.mesh); deck.add(holder)
      this.keys.push({ cap, label, out: OUT })
    }
    this.lamp = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }))
    this.lamp.scale.set(WIDE * KEY * 0.8, 0.009, 0.01); this.lamp.position.set(0, HIGH * KEY * 0.5 + 0.012, 0.003)
    deck.children[0].add(this.lamp)
    group.add(deck, this.ring, this.beam)
  }

  /** Puts it before whoever sits there, on the floor. A room of one's own needs no other: `walls` says whether to build one. */
  lay(seat: Head, floor: number | undefined, walls: boolean) {
    this.group.position.copy(seat.at); this.group.rotation.y = seat.yaw
    // Not every headset knows its floor, and some have it wrong.
    const down = THREE.MathUtils.clamp(floor === undefined ? 1.4 : seat.at.y - floor, 1.05, 2.1)
    if (this.table && Math.abs(down - this.down) < 0.02) return
    this.down = down
    this.clear()
    const { wall, dark, stripe, accent, white, wood } = paint(), s = new Shape(), black = dark.clone().multiplyScalar(0.45)
    const turned = (points: [number, number][], color: THREE.Color, from = 0, round = Math.PI * 2) => s.add(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 96, from, round), color, [0, 0, MIDDLE])
    // The table, from its foot to the glass sunk in the middle. That has the colour of the theme, as names are written to be read on it.
    turned([[0.66, -down], [0.66, 0.03 - down], [0.34, 0.12 - down], [0.27, 0.3 - down], [0.3, -0.98], [0.66, -0.84], [0.98, -0.75]], dark)
    turned([[0.98, -0.75], [1.02, -0.73], [1.03, -0.695], [1.015, -0.665], [RIM.to, RIM.down]], stripe)
    turned([[RIM.to, RIM.down], [RIM.from, RIM.up]], white)
    turned([[RIM.from, RIM.up], [0.64, -0.5], [0.625, GLASS]], dark)
    s.add(new THREE.CircleGeometry(0.625, 64).rotateX(-Math.PI / 2), new THREE.Color(css('--bg', '#05070d')), [0, GLASS, MIDDLE])
    const strip = (from: number, to: number, a: number, b: number, color: THREE.Color, out = 0.0015) => turned([[b, onRim(0, b, out)[1]], [a, onRim(0, a, out)[1]]], color, from, to - from)
    strip(-0.73, 0.73, RIM.from + 0.03, RIM.to - 0.03, black)
    // Instruments all the way round, on both hands of the keys.
    const put = (g: THREE.BufferGeometry, color: THREE.Color, turn: number, r: number, out: number) => s.add(g, color, onRim(turn, r, out), turn, LEAN)
    const post = (r: number, r2: number, h: number) => new THREE.CylinderGeometry(r, r2, h, 24).rotateX(Math.PI / 2)
    for (let i = 0; i < 18; i++) {
      const t = 0.87 + i * ((Math.PI * 2 - 1.74) / 17), kind = Math.min(i, 17 - i) % 5
      strip(t - 0.125, t + 0.125, RIM.from + 0.03, RIM.to - 0.03, kind % 2 ? wall : black)
      if (kind === 0) {
        // A dial, with its scale.
        put(post(0.052, 0.06, 0.04), white, t, 0.83, 0.02); put(new THREE.PlaneGeometry(0.008, 0.045).translate(0, 0.022, 0).rotateZ(i * 0.9), stripe, t, 0.83, 0.0415)
        for (let k = 0; k < 11; k++) put(new THREE.PlaneGeometry(0.004, 0.014).translate(0, 0.08, 0).rotateZ((k - 5) * 0.48), white, t, 0.83, 0.003)
      } else if (kind === 1) for (let k = 0; k < 12; k++) put(new THREE.BoxGeometry(0.036, 0.036, 0.016), k === 4 ? stripe : k % 5 === 2 ? wood : k % 2 ? dark : white, t + ((k % 4) - 1.5) * 0.056, 0.76 + Math.floor(k / 4) * 0.065, 0.008)
      else if (kind === 2) {
        // A round gauge under glass.
        put(post(0.085, 0.095, 0.03), stripe, t, 0.83, 0.015); put(new THREE.CircleGeometry(0.074, 28), white, t, 0.83, 0.031)
        for (let k = 0; k < 9; k++) put(new THREE.PlaneGeometry(0.004, 0.014).translate(0, 0.06, 0).rotateZ((k - 4) * 0.3), black, t, 0.83, 0.032)
        put(new THREE.PlaneGeometry(0.005, 0.058).translate(0, 0.022, 0).rotateZ(0.5), black, t, 0.83, 0.033)
      } else if (kind === 3) for (const x of [-1, 0, 1]) { put(new THREE.PlaneGeometry(0.01, 0.18), black, t + x * 0.062, 0.83, 0.003); put(new THREE.BoxGeometry(0.034, 0.024, 0.03), x ? white : stripe, t + x * 0.062, 0.8 + x * 0.035, 0.016) }
      else for (const x of [-1, 1]) for (const r of [0.77, 0.89]) { put(new THREE.BoxGeometry(0.055, 0.07, 0.008), black, t + x * 0.045, r, 0.004); s.add(new THREE.BoxGeometry(0.036, 0.05, 0.022), x === 1 && r > 0.8 ? stripe : white, onRim(t + x * 0.045, r, 0.012), t + x * 0.045, LEAN + 0.2) }
    }
    if (walls) {
      // The screen at the left stands on a pole.
      const a = (40 * Math.PI) / 180
      s.add(new THREE.CylinderGeometry(0.022, 0.022, down - 0.1, 10), dark, [-Math.sin(a) * 1.5, (-down - 0.1) / 2, -Math.cos(a) * 1.5])
      s.add(new THREE.CylinderGeometry(0.16, 0.2, 0.03, 20), dark, [-Math.sin(a) * 1.5, -down + 0.015, -Math.cos(a) * 1.5])
      this.group.add((this.room = new ControlRoom(down)).group)
    }
    this.table = new THREE.Mesh(s.build(accent), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }))
    this.group.add(this.table)
  }
  private table?: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private room?: ControlRoom
  private down = 0
  private clear() {
    this.table?.removeFromParent(); this.table?.geometry.dispose(); this.table?.material.dispose()
    this.room?.dispose()
    this.table = this.room = undefined
  }

  /** `held` is what a finger is on. While somebody writes, the keyboard lies where the keys are. */
  update(dt: number, held: Mirror | undefined, writing: boolean, shown: Shown) {
    this.room?.update(dt, shown)
    const at = performance.now()
    if (at - this.searched > 150) {
      this.searched = at
      this.keys.forEach(({ label }, i) => label.show(writing ? undefined : document.querySelector<HTMLElement>(`.ui > .worn > [data-slot="${i}"]`) ?? undefined))
      const { el } = this.keys[0].label
      if (el) this.lamp.material.color.set(getComputedStyle(el).color)
    }
    this.deck.visible = !writing
    this.keys.forEach((key, i) => {
      const { cap, label } = key, goal = !i || !label.el ? 0.004 : label === held ? DOWN : OUT
      key.out += (goal - key.out) * Math.min(1, dt * 30)
      cap.scale.z = key.out; cap.position.z = key.out / 2
      label.mesh.position.z = key.out + 0.0005
      label.mesh.scale.set(Math.max(1, label.width) * KEY, Math.max(1, label.height) * KEY, 1)
    })
  }

  /** Ends the city at the plate. Things come and go in it, so it looks again now and then. */
  trim(scene: THREE.Object3D, room: THREE.Object3D) {
    if (!cut.city) { if (this.clipped.size) this.mend(); return }
    this.group.updateWorldMatrix(true, false)
    if (!cut.edges.length) cut.edges = EDGES.map((e) => e.clone())
    cut.edges.forEach((e, i) => e.copy(EDGES[i]).applyMatrix4(this.group.matrixWorld))
    const at = performance.now()
    if (at - this.trimmed < 100) return
    this.trimmed = at
    const clip = (o: THREE.Object3D) => {
      if (o === room) return
      const { material } = o as THREE.Mesh
      for (const m of material ? [material].flat() : []) if (m.clippingPlanes !== cut.edges) { m.clippingPlanes = cut.edges; this.clipped.add(m) }
      o.children.forEach(clip)
    }
    clip(scene)
  }
  private trimmed = 0
  private mend() {
    for (const m of this.clipped) m.clippingPlanes = null
    this.clipped.clear()
    cut.edges = []
  }

  dispose() {
    this.mend()
    this.clear()
    for (const { cap, label } of this.keys) { cap.material.dispose(); label.dispose() }
    this.lamp.material.dispose(); this.glow.dispose()
    this.ring.geometry.dispose(); this.beam.geometry.dispose(); this.beam.material.dispose()
    this.group.removeFromParent()
  }
}

/** The case of a screen. It is drawn like the sheet in it, over the map. */
export class Case {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  constructor(order: number) {
    this.mesh = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(css('--bg', '#05070d')).lerp(new THREE.Color('#c9b592'), 0.4), vertexColors: true, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }))
    this.mesh.renderOrder = order - 1
  }
  round(sheet: THREE.Object3D) {
    const { mesh } = this
    mesh.visible = sheet.visible
    mesh.quaternion.copy(sheet.quaternion)
    mesh.scale.set(sheet.scale.x + 0.02, sheet.scale.y + 0.02, 0.05)
    mesh.position.set(0, 0, -0.026).applyQuaternion(sheet.quaternion).add(sheet.position)
  }
  dispose() { this.mesh.material.dispose(); this.mesh.removeFromParent() }
}
