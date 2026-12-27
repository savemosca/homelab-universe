import * as THREE from 'three'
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
const css = (name: string, or: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || or
/** Metres for a pixel of a key, whose sizes on the page are in ui.css. */
const KEY = 0.00105
const WIDE = 108, HIGH = 56, STEP = 116, SLOTS = 7
/** How far a key stands out, and how much of that is left under a finger. */
const OUT = 0.022, DOWN = 0.007

/**
 * A city goes on past the machine one looks at, and would bury the desk. So it ends at the edges of the plate, as a model
 * does. `city` is said by the scene; the edges are only there while there is a console, and in terms of the map.
 */
export const cut = { city: false, edges: [] as THREE.Plane[] }
export const cutAway = (p: THREE.Vector3) => cut.edges.some((e) => e.distanceToPoint(p) < 0)
/** At the sides, in front and behind, in metres from the seat. */
const EDGES = [new THREE.Plane(new THREE.Vector3(1, 0, 0), 0.62), new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0.62), new THREE.Plane(new THREE.Vector3(0, 0, -1), -0.92), new THREE.Plane(new THREE.Vector3(0, 0, 1), 1.8)]

interface Key { cap: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; label: Mirror; out: number }

export class Console {
  readonly group = new THREE.Group()
  readonly keys: Key[] = []
  private deck = new THREE.Group()
  private lamp: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private body: THREE.MeshBasicMaterial
  private glow: THREE.MeshBasicMaterial
  private beam: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>
  private ring: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>
  private searched = 0
  private clipped = new Set<THREE.Material>()

  constructor() {
    const { group, deck } = this, ground = new THREE.Color(css('--bg', '#05070d')), accent = new THREE.Color(css('--accent', '#ffffff'))
    this.body = new THREE.MeshBasicMaterial({ color: ground.clone().lerp(new THREE.Color('#8d97a8'), 0.3), vertexColors: true, toneMapped: false, fog: false })
    this.glow = new THREE.MeshBasicMaterial({ color: accent, toneMapped: false, fog: false })
    const part = (into: THREE.Object3D, material: THREE.MeshBasicMaterial, size: [number, number, number], at: [number, number, number]) => {
      const m = new THREE.Mesh(box, material)
      m.scale.set(...size); m.position.set(...at); into.add(m)
      return m
    }
    const wide = SLOTS * STEP * KEY + 0.05
    // The plate the map stands over, and its foot. Where the floor is, nobody knows: it ends in the air.
    part(group, this.body, [1.2, 0.05, 0.8], [0, -0.805, -1.35])
    part(group, this.body, [0.5, 0.4, 0.4], [0, -1.03, -1.35])
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.005, 6, 48).rotateX(Math.PI / 2), this.glow)
    this.ring.position.set(0, -0.777, -1.35)
    const cone = new THREE.CylinderGeometry(0.52, 0.3, 0.34, 40, 1, true)
    cone.setAttribute('color', new THREE.Float32BufferAttribute(Array.from(cone.attributes.position.array).flatMap((_, i, all) => (i % 3 === 1 ? Array<number>(3).fill(all[i] < 0 ? 1 : 0) : [])), 3))
    this.beam = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: accent, vertexColors: true, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, fog: false }))
    this.beam.position.set(0, -0.605, -1.35)
    // The desk with the keys leans to the viewer.
    deck.position.set(0, -0.6, -0.78); deck.rotation.x = -0.9
    part(deck, this.body, [wide, 0.13, 0.05], [0, 0, -0.025])
    part(deck, this.glow, [wide, 0.002, 0.003], [0, 0.062, 0.001])
    for (let i = 0; i < SLOTS; i++) {
      const cap = part(deck, new THREE.MeshBasicMaterial({ color: ground.clone().lerp(new THREE.Color('#8d97a8'), 0.14), vertexColors: true, toneMapped: false, fog: false }), [WIDE * KEY, HIGH * KEY, 1], [(i - (SLOTS - 1) / 2) * STEP * KEY, -0.008, 0]) as Key['cap']
      const label = new Mirror(100)
      deck.add(label.mesh)
      this.keys.push({ cap, label, out: OUT })
    }
    this.lamp = part(deck, new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), [WIDE * KEY, 0.009, 0.008], [this.keys[0].cap.position.x, 0.043, 0.002]) as typeof this.lamp
    group.add(deck, this.ring, this.beam)
  }

  /** Puts it before whoever sits there. */
  lay(seat: Head) { this.group.position.copy(seat.at); this.group.rotation.y = seat.yaw }

  /** `held` is what a finger is on. While somebody writes, the keyboard lies where the keys are. */
  update(dt: number, held: Mirror | undefined, writing: boolean) {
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
      label.mesh.position.set(cap.position.x, cap.position.y, key.out + 0.0005)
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
    for (const { cap, label } of this.keys) { cap.material.dispose(); label.dispose() }
    this.lamp.material.dispose(); this.body.dispose(); this.glow.dispose()
    this.ring.geometry.dispose(); this.beam.geometry.dispose(); this.beam.material.dispose()
    this.group.removeFromParent()
  }
}

/** The case of a screen. It is drawn like the sheet in it, over the map. */
export class Case {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  constructor(order: number) {
    this.mesh = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(css('--bg', '#05070d')).lerp(new THREE.Color('#8d97a8'), 0.34), vertexColors: true, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }))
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
