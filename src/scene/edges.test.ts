import * as THREE from 'three'
import { expect, it } from 'vitest'
import { clippable, cutAway, Trim } from './edges.ts'

const shader = () => new THREE.ShaderMaterial({ vertexShader: 'void main(){gl_Position=vec4(position,1.);}', fragmentShader: 'float f(){return 1.;}\nvoid main() { gl_FragColor=vec4(f()); }' })

it('trims a shader written by hand, once', () => {
  const m = shader()
  clippable(m); clippable(m)
  for (const s of [m.vertexShader, m.fragmentShader]) {
    expect(s.match(/void main/g)).toHaveLength(1)
    expect(s.match(/void untrimmed/g)).toHaveLength(1)
  }
  expect(m.clipping).toBe(true)
})
it('ends the world at the table, not the room, and gives it back', () => {
  const scene = new THREE.Scene(), room = new THREE.Group(), mine = new THREE.Mesh(undefined, shader()), wall = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial())
  room.add(wall); scene.add(room, mine)
  const trim = new Trim([new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1)])
  // The room is twice as large as the map, and stands 10 to the right.
  trim.update(scene, room, new THREE.Matrix4().makeScale(2, 2, 2).setPosition(10, 0, 0))
  expect([11.9, 12.1].map((x) => cutAway(new THREE.Vector3(x, 0, 0)))).toEqual([false, true])
  expect(mine.material.clippingPlanes).toHaveLength(1)
  expect(wall.material.clippingPlanes).toBeNull()
  trim.stop()
  expect(mine.material.clippingPlanes).toBeNull()
  expect(cutAway(new THREE.Vector3(99, 0, 0))).toBe(false)
})
