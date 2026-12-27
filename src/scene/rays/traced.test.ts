import * as THREE from 'three'
import { expect, test } from 'vitest'
import { facade } from '../world.ts'
import { Traced } from './traced.ts'

const box = () => new THREE.BoxGeometry(1, 1, 1), down = new THREE.Vector3(0, -1, 0), above = (x: number) => new THREE.Vector3(x, 10, 0)
const solid = (x = 0) => { const m = new THREE.Mesh(box(), new THREE.MeshStandardMaterial()); m.position.x = x; return m }

test('rays meet a thing where it is drawn, also after it moved', () => {
  const scene = new THREE.Scene(), traced = new Traced(), a = solid(), b = solid(5)
  scene.add(a, b)
  traced.update(scene)
  expect(traced.cast(above(5), down)).toEqual({ distance: 9.5, mesh: b })
  const { version } = traced
  traced.update(scene)
  expect(traced.version).toBe(version)
  b.position.set(8, 1, 0)
  traced.update(scene)
  expect(traced.version).toBeGreaterThan(version)
  expect(traced.cast(above(5), down)).toBeUndefined()
  expect(traced.cast(above(8), down)?.distance).toBeCloseTo(8.5)
})

test('every copy of an instanced mesh is there, and nothing that was taken away', () => {
  const scene = new THREE.Scene(), traced = new Traced(), trees = new THREE.InstancedMesh(box(), new THREE.MeshStandardMaterial(), 2)
  trees.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-3, 0, 0))
  trees.setMatrixAt(1, new THREE.Matrix4().makeTranslation(3, 0, 0))
  scene.add(trees)
  traced.update(scene)
  expect([-3, 0, 3].map((x) => !!traced.cast(above(x), down))).toEqual([true, false, true])
  scene.remove(trees)
  traced.update(scene)
  expect(traced.uniforms.uReady.value).toBe(0)
  expect(traced.cast(above(3), down)).toBeUndefined()
})

test('signs and glass stop no ray, and what drives about is only in a photo', () => {
  const scene = new THREE.Scene(), live = new Traced(), photo = new Traced(true)
  const sign = new THREE.Mesh(box(), new THREE.MeshBasicMaterial({ transparent: true })), car = new THREE.Mesh(box(), new THREE.MeshBasicMaterial())
  car.position.x = 4
  car.userData.moves = true
  scene.add(sign, car, solid(9))
  live.update(scene); photo.update(scene)
  expect([0, 4, 9].map((x) => !!live.cast(above(x), down))).toEqual([false, false, true])
  expect([0, 4, 9].map((x) => !!photo.cast(above(x), down))).toEqual([false, true, true])
})

test('a change of light changes no shape', () => {
  const scene = new THREE.Scene(), traced = new Traced(), { material, uniforms } = facade(3, '#ffffff'), house = new THREE.Mesh(box(), material)
  scene.add(house)
  traced.update(scene)
  const { version } = traced
  uniforms.uBusy.value = 0.75
  traced.update(scene)
  expect(traced.version).toBe(version)
  const row = traced.uniforms.uStuff.value.image.data as unknown as Float32Array
  expect([row[3], row[12]]).toEqual([1, 0.75])
})
