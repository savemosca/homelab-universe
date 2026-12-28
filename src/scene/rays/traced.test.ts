import * as THREE from 'three'
import { expect, test, vi } from 'vitest'
import { facade } from '../world.ts'
import { Afloat } from './afloat.ts'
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

test('in a world where all moves, rays meet things where they are now, and nothing is built again for it', () => {
  const scene = new THREE.Scene(), afloat = new Afloat(), a = solid(), b = new THREE.Mesh(a.geometry, new THREE.MeshStandardMaterial())
  b.position.x = 5
  b.scale.setScalar(2)
  const glass = new THREE.Mesh(box(), new THREE.MeshStandardMaterial({ transparent: true })), sea = solid(9)
  sea.userData.film = true
  glass.position.x = -4
  scene.add(a, b, glass, sea)
  afloat.update(scene)
  expect([-4, 0, 5, 9].map((x) => afloat.cast(above(x), down)?.distance)).toEqual([undefined, 9.5, 9, undefined])
  expect(afloat.films).toEqual([sea])
  const { version } = afloat, tree = (afloat.uniforms.uBvh.value as unknown as { bvhBounds: THREE.DataTexture }).bvhBounds.image.data
  afloat.remember()
  b.position.x = 7
  afloat.update(scene)
  expect(afloat.version).toBe(version)
  expect((afloat.uniforms.uBvh.value as unknown as { bvhBounds: THREE.DataTexture }).bvhBounds.image.data).toBe(tree)
  expect([5, 7].map((x) => afloat.cast(above(x), down)?.mesh)).toEqual([undefined, b])
  // Its light is looked for where it was.
  expect(afloat.before(b).elements[12]).toBe(5)
})

test('what never moves shares one tree, and stands where it is drawn', () => {
  const scene = new THREE.Scene(), afloat = new Afloat(), cliff = solid(20), reef = solid(-20), fish = solid()
  cliff.scale.setScalar(20)
  reef.scale.setScalar(20)
  scene.add(cliff, reef, fish)
  scene.userData.rays = { open: 1, lift: 0.01, far: 100, still: 10 }
  afloat.update(scene)
  expect(afloat.uniforms.uCount.value).toBe(2)
  expect(afloat.meshes).toHaveLength(3)
  expect([-20, 0, 20].map((x) => afloat.cast(new THREE.Vector3(x, 30, 0), down)?.distance)).toEqual([20, 29.5, 20])
})

test('while the camera travels no tree is built, and whoever changes its size keeps the one it had', () => {
  const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
  let rests = false
  const scene = new THREE.Scene(), afloat = new Afloat(() => rests), a = solid(), late = solid(5)
  const look = (at: number) => { clock.mockReturnValue(at); afloat.update(scene); return [0, 5].map((x) => !!afloat.cast(above(x), down)) }
  const tree = () => (afloat.uniforms.uBvh.value as unknown as { bvhBounds: THREE.DataTexture }).bvhBounds.image.data
  scene.add(a)
  expect(look(1000)).toEqual([true, false])
  const first = tree()
  scene.add(late); a.geometry.setDrawRange(0, 30)
  expect(look(1100)).toEqual([true, false]); expect(look(9000)).toEqual([true, false])
  expect(tree()).toBe(first)
  rests = true
  for (let i = 1; i < 6; i++) look(9000 + i * 16)
  expect(look(9200)).toEqual([true, true])
  expect(tree()).not.toBe(first)
  clock.mockRestore()
})
