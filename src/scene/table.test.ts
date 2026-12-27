import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { carry, from, layRoom, setTable, yawOf, type Head, type Table } from './table.ts'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const near = (a: THREE.Vector3, b: THREE.Vector3) => expect(a.distanceTo(b)).toBeLessThan(1e-6)
const room = (t: Table) => { const o = new THREE.Object3D(); layRoom(o, t); return o }
const points = [V(-20, 0, -10), V(20, 0, 10)]
const wide: [number, number] = [0.001, 1000]

describe('the map on a table', () => {
  const head: Head = { at: V(1, 1.6, 2), yaw: 0.7 }

  it('lies in front of whoever puts the headset on, wherever they look', () => {
    const t = setTable(head, { target: V(5, 0, -3), points, tilt: 1, ground: true })
    near(room(t).localToWorld(from(head, 0, -0.45, -1.35)), V(5, 0, -3))
    // Its near side is near, and its left is on the left.
    const o = room(t), eye = o.localToWorld(head.at.clone())
    expect(eye.x).toBeCloseTo(5); expect(eye.z).toBeGreaterThan(-3); expect(eye.y).toBeGreaterThan(0)
    expect(o.localToWorld(from(head, -1, 0, -1)).x).toBeLessThan(5)
  })
  it('fits within reach, whatever its size', () => {
    for (const k of [0.1, 1, 50]) {
      const t = setTable(head, { target: V(0, 0, 0), points: points.map((p) => p.clone().multiplyScalar(k)), tilt: 1, ground: true })
      expect((40 * k) / t.size).toBeLessThanOrEqual(1.7 + 1e-9)
      expect((20 * k) / t.size).toBeLessThanOrEqual(1.2 + 1e-9)
    }
  })
  it('knows where somebody looks', () => {
    expect(yawOf(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, 1.1, 0.2, 'YXZ')))).toBeCloseTo(1.1)
  })
  it('is smaller and higher over a console, clear of its plate', () => {
    for (const ground of [true, false]) {
      const frame = { target: V(0, 0, 0), points, tilt: 1, ground }, open = setTable(head, frame), over = setTable(head, frame, true)
      expect(over.size).toBeGreaterThan(open.size)
      expect(over.at.y).toBeGreaterThan(open.at.y)
      expect(over.at.y - 0.55 * (ground ? 0.8 : 0.9)).toBeGreaterThan(head.at.y - 0.78)
    }
  })
  it('stands on the floor as large as in life, however tall one is', () => {
    const stand = { metre: 50, floor: -20, far: 1 }, frame = { target: V(0, 30, 0), points, tilt: 1, stand }
    for (const down of [1.1, 1.7]) {
      const o = room(setTable(head, frame, false, down)), feet = o.localToWorld(from(head, 0, -down, 0))
      expect(feet.y).toBeCloseTo(-20); expect(feet.z).toBeCloseTo(50)
    }
  })
  it('leans to the viewer: its far side is higher', () => {
    const t = setTable(head, { target: V(0, 0, 0), points, tilt: 1, ground: true }), far = room(t).worldToLocal(V(0, 0, -10)), near = room(t).worldToLocal(V(0, 0, 10))
    expect(far.y).toBeGreaterThan(near.y + 0.1)
  })
  it('turns round the middle between two hands also when it leans', () => {
    const t = setTable(head, { target: V(5, 0, -3), points, tilt: 1, ground: true })
    const held = room(t).localToWorld(V(0.5, 1, 0.4))
    carry(t, [V(0.2, 1, 0.5), V(0.8, 1, 0.3)], [V(0.1, 1.1, 0), V(0.5, 1.1, 0.8)], wide)
    near(room(t).localToWorld(V(0.3, 1.1, 0.4)), held)
  })
  it('stays under the hands that hold it', () => {
    const t = setTable(head, { target: V(5, 0, -3), points, tilt: 1 })
    const was = [V(0.2, 1, 0.5), V(0.8, 1, 0.3)], now = [V(0, 1.2, 0.9), V(1.1, 1.2, 0.1)]
    const held = was.map((p) => room(t).localToWorld(p.clone()))
    carry(t, was, now, wide)
    now.forEach((p, i) => near(room(t).localToWorld(p.clone()), held[i]))
    const one = room(t).localToWorld(now[0].clone())
    carry(t, [now[0]], [V(2, 2, 2)], wide)
    near(room(t).localToWorld(V(2, 2, 2)), one)
  })
  it('keeps to its limits', () => {
    const t = setTable(head, { target: V(0, 0, 0), points, tilt: 1, ground: true }), size = t.size
    carry(t, [V(0, 0, 0), V(0.1, 0, 0)], [V(0, 0, 0), V(5, 0, 0)], [size / 2, size * 2])
    expect(t.size).toBeCloseTo(size / 2)
  })
})
