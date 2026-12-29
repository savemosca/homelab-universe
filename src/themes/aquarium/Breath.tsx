import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Bay } from './bay.ts'
import { BRIM } from './props.ts'
import { nothing } from './shared.ts'

/** More than these at once are never in the water: the oldest give way. */
const ROOM = 32
interface Bubble { x: number; y: number; z: number; at: number; big: number; way: number }
const all: (Bubble | undefined)[] = []
let next = 0
/** Some bubbles leave a shell, one after the other, as large as `size` of the shell allows. */
export function breathe({ x, y, z }: THREE.Vector3, size: number, many: number, now: number) {
  for (let i = 0; i < many; i++) { all[next] = { x, y: y + size * 0.15, z: z + size * 0.25, at: now + i * 0.32, big: size * (0.05 + ((i * 7 + next * 3) % 5) * 0.016), way: next * 2.4 }; next = (next + 1) % ROOM }
}
const dummy = new THREE.Object3D()
/** The bubbles of all shells. They rise, wider and wider, to the surface. */
export function Breath({ bay }: { bay: Bay }) {
  const mesh = useRef<THREE.InstancedMesh>(null), shape = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []), top = bay.tank.top - BRIM
  useFrame(({ clock }) => {
    const m = mesh.current; if (!m) return
    let n = 0
    all.forEach((b, i) => {
      if (!b) return
      const t = clock.elapsedTime - b.at; if (t < 0) return
      const up = 1.1 * t + 0.9 * t * Math.min(1, t / 3), y = b.y + up
      if (y > top) { all[i] = undefined; return }
      const sway = Math.min(1, t) * 0.22; dummy.position.set(b.x + Math.sin(t * 2.1 + b.way) * sway, y, b.z + Math.cos(t * 1.7 + b.way) * sway)
      const k = b.big * Math.min(1, t * 5) * (1 + (up / (top - b.y)) * 0.9); dummy.scale.set(k * (1 + Math.sin(t * 6 + b.way) * 0.08), k, k); dummy.updateMatrix(); m.setMatrixAt(n++, dummy.matrix)
    })
    m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={mesh} name="breath" args={[shape, undefined, ROOM]} visible={false} frustumCulled={false} raycast={nothing}><meshStandardMaterial color="#dff8ff" emissive="#7fd4e6" emissiveIntensity={0.45} roughness={0.1} transparent opacity={0.6} depthWrite={false} /></instancedMesh>
}
