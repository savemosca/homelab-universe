import * as THREE from 'three'
import { expect, it } from 'vitest'
import { plan, settle, type View } from './voyage.ts'

const view = (x: number, d: number, tilt = 0.34): View => ({ target: new THREE.Vector3(x, 0, 0), dir: new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt)), d })
it('flies without a jerk, and arrives', () => {
  for (const [a, b] of [[view(0, 9), view(40, 14)], [view(0, 100, 1), view(30, 9)], [view(5, 9), view(5, 60, 1)], [view(0, 12), view(3, 12)]]) {
    const way = plan(a, b), eye: THREE.Vector3[] = [], n = 240
    for (let i = 0; i <= n; i++) { const o = way.at(i / n, view(0, 1)); eye.push(o.target.clone().addScaledVector(o.dir, o.d)) }
    expect(eye[0].distanceTo(a.target.clone().addScaledVector(a.dir, a.d))).toBeLessThan(1e-6)
    expect(eye[n].distanceTo(b.target.clone().addScaledVector(b.dir, b.d))).toBeLessThan(1e-6)
    const step = eye.slice(1).map((p, i) => p.distanceTo(eye[i])), top = Math.max(...step)
    // It starts and ends at rest, and speed never jumps from one frame to the next.
    expect(Math.max(step[0], step[n - 1])).toBeLessThan(top * 0.01)
    expect(Math.max(...step.slice(1).map((s, i) => Math.abs(s - step[i])))).toBeLessThan(top * 0.06)
  }
  expect(plan(view(0, 9), view(40, 9)).at(0.5, view(0, 1)).d).toBeGreaterThan(18)
})
it('springs to its goal without going past it', () => {
  let x = 0, v = 0
  for (let i = 0; i < 300; i++) { [x, v] = settle(x, v, 1, 4, 1 / 60); expect(x).toBeLessThanOrEqual(1 + 1e-9) }
  expect(x).toBeCloseTo(1, 3)
})
