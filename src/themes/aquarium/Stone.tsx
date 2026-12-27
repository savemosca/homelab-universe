import { useFrame, type ThreeElements } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useBatched } from '../../scene/Crowd.tsx'
import { pieces } from './pieces.ts'
import { nothing } from './shared.ts'
import { sea, type Halves } from './water.ts'

type Props = Omit<ThreeElements['mesh'], 'geometry' | 'material' | 'ref'> & { geometry: THREE.BufferGeometry; material: THREE.Material; /** Two materials in place of one that dissolves: for faces that stay whole, and for the few that may have to go. */ halves?: Halves; /** How much larger than its shape it stands there. */ grow?: number }

/** A large shape on the bottom. With light detail it is drawn in pieces, and only those in view. */
export function Stone({ geometry, material, halves, grow, ...props }: Props) {
  return useBatched() ? <Pieces geometry={geometry} material={material} halves={halves} grow={grow} {...props} /> : <mesh geometry={geometry} material={material} {...props} />
}

const at = new THREE.Vector3(), eye = new THREE.Vector3(), line = new THREE.Vector3()
/** Whether anything in this ball may dissolve. The same as `touched` in `water.ts`. */
function touched(ball: THREE.Sphere, world: THREE.Matrix4, camera: THREE.Vector3) {
  const r = ball.radius * world.getMaxScaleOnAxis(), w = sea.watch.value
  at.copy(ball.center).applyMatrix4(world).sub(eye.copy(camera))
  if (at.length() < 3.5 + r) return true
  if (w.w <= 0) return false
  line.set(w.x, w.y, w.z).sub(eye)
  const long = Math.max(1, line.length()), t = at.dot(line) / (long * long), e = r / long
  return t + e > 0 && t - e < 0.92 && at.addScaledVector(line, -t).length() - r < 1.2 + 4.6 * Math.max(0, t + e)
}

function Pieces({ geometry, material, halves, grow, ...props }: Props) {
  const list = useMemo(() => pieces(geometry, grow), [geometry, grow]), going = useRef<THREE.Group>(null)
  useEffect(() => () => { for (const g of list) g.dispose() }, [list])
  useFrame(({ camera }) => { for (const m of (going.current?.children ?? []) as THREE.Mesh[]) m.visible = touched(m.geometry.boundingSphere!, m.matrixWorld, camera.position) })
  return <>
    {list.map((g) => <mesh key={g.uuid} geometry={g} material={halves?.whole ?? material} {...props} />)}
    {halves && <group ref={going}>{list.map((g) => <mesh key={g.uuid} geometry={g} material={halves.going} raycast={nothing} />)}</group>}
  </>
}
