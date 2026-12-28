import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { coarse } from './pieces.ts'
import { nothing } from './shared.ts'
import { herd, type Swimmer } from './swimmer.ts'
import { skin } from './water.ts'

/** Smaller than this on the screen, in pixels, an animal is drawn with fewer faces. */
const SMALL = 46
const light = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>()
const lighter = (g: THREE.BufferGeometry) => { let small = light.get(g); if (!small) light.set(g, (small = coarse(g))); return small }
const view = new THREE.Frustum(), eye = new THREE.Matrix4(), ball = new THREE.Sphere()
/** The shape to draw it with, or none if it is out of view. */
function drawn(s: Swimmer, camera: THREE.Camera, height: number) {
  s.every = 3
  if (!s.seen) return
  if (!s.shape.boundingSphere) s.shape.computeBoundingSphere()
  // Its stroke reaches a little further than its shape.
  ball.copy(s.shape.boundingSphere!).applyMatrix4(s.matrix); ball.radius *= 1.3
  if (!view.intersectsSphere(ball)) return
  return (ball.radius * camera.projectionMatrix.elements[5] * height) / ball.center.distanceTo(camera.position) < SMALL ? (s.every = 2, lighter(s.shape)) : (s.every = 1, s.shape)
}

interface Flock { mesh: THREE.InstancedMesh; room: number; used: number; hue: THREE.InstancedBufferAttribute; life: THREE.InstancedBufferAttribute }

/** Stands after all animals, so that they have moved. */
export function Herd() {
  const home = useRef<THREE.Group>(null), material = useMemo(() => skin(true).material, []), flocks = useMemo(() => new Map<THREE.BufferGeometry, Flock>(), [])
  useEffect(() => () => { for (const { mesh } of flocks.values()) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.dispose() } flocks.clear(); material.dispose() }, [flocks, material])
  useFrame(({ camera, size, clock }) => {
    camera.updateMatrixWorld()
    view.setFromProjectionMatrix(eye.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const shapes = new Map<Swimmer, THREE.BufferGeometry>()
    const need = new Map<THREE.BufferGeometry, number>()
    for (const s of herd) { const shape = drawn(s, camera, size.height); if (s.group && s.plain) s.group.visible = !!shape; if (shape) { shapes.set(s, shape); need.set(shape, (need.get(shape) ?? 0) + 1) } }
    for (const [shape, n] of need) {
      const old = flocks.get(shape)
      if (old && old.room >= n) continue
      if (old) { old.mesh.removeFromParent(); old.mesh.geometry.dispose(); old.mesh.dispose() }
      const room = Math.ceil((n * 1.25) / 8) * 8, geometry = shape.clone(), hue = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3), life = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3)
      const mesh = new THREE.InstancedMesh(geometry.setAttribute('hue', hue).setAttribute('life', life), material, room)
      mesh.frustumCulled = false; mesh.raycast = nothing
      home.current?.add(mesh); flocks.set(shape, { mesh, room, used: 0, hue, life })
    }
    for (const f of flocks.values()) f.used = 0
    for (const [s, shape] of shapes) {
      const f = flocks.get(shape)!
      const on = Math.min(0.2, clock.elapsedTime - s.at), e = s.matrix.elements
      if (on > 0) { e[12] = s.was.x + s.pace.x * on; e[13] = s.was.y + s.pace.y * on; e[14] = s.was.z + s.pace.z * on }
      f.mesh.setMatrixAt(f.used, s.matrix); f.hue.setXYZ(f.used, s.color.r, s.color.g, s.color.b); f.life.setXYZ(f.used, s.phase + s.beat * Math.max(0, on), s.dim, s.shine)
      f.used++
    }
    for (const { mesh, used, hue, life } of flocks.values()) { mesh.count = used; mesh.visible = used > 0; mesh.instanceMatrix.needsUpdate = hue.needsUpdate = life.needsUpdate = used > 0 }
  })
  return <group ref={home} />
}
