import * as THREE from 'three'
import { expect, it } from 'vitest'
import { follow, swimmer } from './swimmer.ts'

const TURN = 1 / 30
it('carries an animal on between two of its moves, so that nobody sees it stop', () => {
  const s = swimmer(new THREE.BufferGeometry()), way = (t: number) => new THREE.Vector3(Math.sin(t * 0.5) * 9, 0, t)
  for (let i = 0; i < 90; i++) {
    const t = i * TURN
    if (i % 3 === 0) follow(s, way(t), t * 4, t)
    if (i < 6) continue
    expect(s.was.clone().addScaledVector(s.pace, t - s.at).distanceTo(way(t))).toBeLessThan(0.02)
    expect(s.phase + s.beat * (t - s.at)).toBeCloseTo(t * 4, 5)
  }
})

it('does not throw on whoever was carried elsewhere', () => {
  const s = swimmer(new THREE.BufferGeometry())
  follow(s, new THREE.Vector3(), 0, 1); follow(s, new THREE.Vector3(30, 0, 0), 0, 1.1)
  expect(s.pace.length()).toBe(0)
})
