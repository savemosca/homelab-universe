import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { coresOf, flowing, working, type Pulse } from '../../../shared/rules/pulse.ts'
import { reducedMotion } from '../../core/store.ts'
import { cloudTexture, glowTexture } from './materials.ts'
import type { Country, Mover, Road } from './planet.ts'

/** What moves on a planet, and why. Nothing here is by chance: each motion is work that an app does. */

let sails: THREE.BufferGeometry | undefined
const sailShape = () => (sails ??= mergeGeometries([0, 1, 2, 3].map((i) => new THREE.BoxGeometry(0.1, 0.56, 0.02).translate(0, 0.32, 0).rotateZ((i * Math.PI) / 2)))!)
const cartShape = new THREE.BoxGeometry(0.02, 0.014, 0.03)
const dummy = new THREE.Object3D(), spin = new THREE.Matrix4(), hub = new THREE.Matrix4().makeTranslation(0, 0.8, 0.27), a = new THREE.Vector3(), b = new THREE.Vector3(), tint = new THREE.Color()

/** Colours change with what is lit, not with every frame. */
function usePaint(mesh: RefObject<THREE.InstancedMesh | null>, count: number, color: (i: number) => THREE.Color) {
  useEffect(() => {
    if (!mesh.current) return
    for (let i = 0; i < count; i++) mesh.current.setColorAt(i, color(i))
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true
  })
}

/** Windmills turn when a job has run in the last ten minutes. */
export function Sails({ movers, list, lit }: { movers: Mover[]; list: Country[]; lit: (country: number) => boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null), turn = useRef(0.4)
  // Told again at every reading.
  const on = useMemo(() => movers.map((m) => { const app = list[m.country]?.tile?.body; return !!app && working(app) }), [movers, list])
  usePaint(mesh, movers.length, (i) => tint.setScalar(lit(movers[i].country) ? 1 : 0.2))
  useFrame((_, dt) => {
    if (!mesh.current) return
    if (!reducedMotion()) turn.current += Math.min(dt, 0.1) * 2.2
    movers.forEach((m, i) => {
      spin.makeRotationZ(on[i] ? turn.current + i : 0.4).premultiply(hub).premultiply(m.matrix)
      mesh.current!.setMatrixAt(i, spin)
    })
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh key={movers.length} ref={mesh} args={[sailShape(), undefined, movers.length]} raycast={() => null} frustumCulled={false}><meshStandardMaterial flatShading roughness={0.8} /></instancedMesh>
}

/** Carts on the roads between apps that need each other: the harder both work, the faster they go. */
export function Carts({ roads, list, lit }: { roads: Road[]; list: Country[]; lit: (country: number) => boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null), way = useRef<number[]>([])
  const long = useMemo(() => roads.map((r) => r.points.slice(1).reduce((n, p, i) => n + p.distanceTo(r.points[i]), 0)), [roads])
  const speed = useMemo(() => roads.map((r) => 0.035 + (list[r.from]?.tile?.body.traffic ? 0.22 * flowing(list[r.from].tile!.body) : 0) + Math.min(0.2, 0.4 * [r.from, r.to].reduce((n, c) => n + (list[c]?.tile ? coresOf(list[c].tile!.body) : 0), 0))), [roads, list])
  usePaint(mesh, roads.length * 2, (i) => tint.set(i % 2 ? '#ff7a4a' : '#ffffff').multiplyScalar(lit(roads[i >> 1].from) || lit(roads[i >> 1].to) ? 1 : 0.2))
  useFrame((_, dt) => {
    if (!mesh.current) return
    roads.forEach((r, i) => {
      way.current[i] = (way.current[i] ?? i * 0.37) + (reducedMotion() ? 0 : (Math.min(dt, 0.1) * speed[i]) / Math.max(0.1, long[i]))
      for (let k = 0; k < 2; k++) {
        // One each way, there and back.
        const p = (way.current[i] + k) % 2, q = (p < 1 ? p : 2 - p) * (r.points.length - 1), n = Math.min(r.points.length - 2, Math.floor(q))
        a.copy(r.points[n]); b.copy(r.points[n + 1])
        dummy.position.lerpVectors(a, b, q - n).multiplyScalar(1.008)
        dummy.up.copy(dummy.position).normalize()
        dummy.lookAt(b.sub(a).add(dummy.position))
        dummy.updateMatrix()
        mesh.current!.setMatrixAt(i * 2 + k, dummy.matrix)
      }
    })
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh key={roads.length} ref={mesh} args={[cartShape, undefined, roads.length * 2]} raycast={() => null} frustumCulled={false}><meshStandardMaterial roughness={0.6} /></instancedMesh>
}

const rocket = mergeGeometries([new THREE.CylinderGeometry(0.016, 0.02, 0.07, 7).translate(0, 0.05, 0), new THREE.ConeGeometry(0.016, 0.035, 7).translate(0, 0.102, 0), ...[0, 1, 2].map((i) => new THREE.BoxGeometry(0.022, 0.026, 0.004).translate(0.024, 0.022, 0).rotateY((i / 3) * Math.PI * 2))])!
/** Stands on the ground of a country, y up. A rocket leaves when a job is done; a geyser rises with a burst of CPU. */
export function Act({ kind, start, onEnd }: { kind: Pulse; start: number; onEnd: () => void }) {
  const all = useRef<THREE.Group>(null), done = useRef(false)
  useEffect(() => { done.current = false }, [start])
  useFrame(() => {
    const t = (performance.now() - start) / 1000
    if (!all.current) return
    all.current.visible = t > 0
    if (t > 7 && !done.current) { done.current = true; onEnd() }
    if (t < 0) return
    const [first, ...puffs] = all.current.children as (THREE.Mesh | THREE.Sprite)[]
    if (kind === 'job') {
      const rise = (s: number) => 0.05 + Math.max(0, s - 0.9) ** 2.2 * 0.16
      first.position.y = rise(t)
      first.scale.setScalar(Math.max(0.001, Math.min(1, t * 3) * (1 - THREE.MathUtils.smoothstep(t, 3.6, 4.6))))
      puffs.forEach((p, i) => {
        // The trail: each puff stays where the rocket was when it left it.
        const born = 0.5 + i * 0.26, age = t - born, m = (p as THREE.Sprite).material
        m.opacity = age < 0 ? 0 : Math.max(0, 0.75 - age * 0.32)
        p.position.y = rise(born)
        p.scale.setScalar(0.05 + Math.max(0, age) * 0.055)
      })
    } else {
      const force = Math.sin(Math.min(1, t / 6.5) * Math.PI)
      first.scale.set(0.05, 0.001 + force * 0.42, 0.05)
      first.position.y = force * 0.21
      puffs.forEach((p, i) => {
        const q = (t * 0.55 + i / puffs.length) % 1, side = i * 2.4
        p.position.set(Math.cos(side) * q * 0.09, force * (0.36 * Math.sin(Math.min(1, q * 1.5) * 1.57) - q * q * 0.12) + 0.03, Math.sin(side) * q * 0.09)
        p.scale.setScalar(0.045 + q * 0.09)
        ;(p as THREE.Sprite).material.opacity = (1 - q) * force * 0.85
      })
    }
  })
  return (
    <group ref={all} visible={false}>
      {kind === 'job' ? <mesh geometry={rocket} raycast={() => null}><meshStandardMaterial color="#fff6ea" emissive="#ff8a3c" emissiveIntensity={0.35} flatShading /></mesh>
        : <sprite raycast={() => null}><spriteMaterial map={glowTexture()} color="#bfe9ff" transparent depthWrite={false} blending={THREE.AdditiveBlending} /></sprite>}
      {Array.from({ length: 12 }, (_, i) => <sprite key={i} raycast={() => null}><spriteMaterial map={kind === 'job' && i > 7 ? glowTexture() : cloudTexture()} color={kind === 'job' ? '#ffd9b0' : '#e6f7ff'} transparent opacity={0} depthWrite={false} /></sprite>)}
    </group>
  )
}
