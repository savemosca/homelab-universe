import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { nothing } from './shared.ts'
import { skin } from './water.ts'

/** What an animal looks like at this moment. With light detail it writes this itself, and all of one shape are drawn at once. */
export interface Swimmer { seen: boolean; shape: THREE.BufferGeometry; matrix: THREE.Matrix4; color: THREE.Color; shine: number; phase: number; dim: number }
export const swimmer = (shape: THREE.BufferGeometry): Swimmer => ({ seen: false, shape, matrix: new THREE.Matrix4(), color: new THREE.Color(), shine: 0.2, phase: 0, dim: 0 })
export const herd = new Set<Swimmer>()

interface Flock { mesh: THREE.InstancedMesh; room: number; used: number; hue: THREE.InstancedBufferAttribute; life: THREE.InstancedBufferAttribute }

/** Stands after all animals, so that they have moved. */
export function Herd() {
  const home = useRef<THREE.Group>(null), material = useMemo(() => skin(true).material, []), flocks = useMemo(() => new Map<THREE.BufferGeometry, Flock>(), [])
  useEffect(() => () => { for (const { mesh } of flocks.values()) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.dispose() } flocks.clear(); material.dispose() }, [flocks, material])
  useFrame(() => {
    const need = new Map<THREE.BufferGeometry, number>()
    for (const s of herd) if (s.seen) need.set(s.shape, (need.get(s.shape) ?? 0) + 1)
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
    for (const s of herd) {
      const f = s.seen ? flocks.get(s.shape) : undefined
      if (!f) continue
      f.mesh.setMatrixAt(f.used, s.matrix); f.hue.setXYZ(f.used, s.color.r, s.color.g, s.color.b); f.life.setXYZ(f.used, s.phase, s.dim, s.shine)
      f.used++
    }
    for (const { mesh, used, hue, life } of flocks.values()) { mesh.count = used; mesh.visible = used > 0; mesh.instanceMatrix.needsUpdate = hue.needsUpdate = life.needsUpdate = used > 0 }
  })
  return <group ref={home} />
}
