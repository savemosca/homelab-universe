import { useFrame } from '@react-three/fiber'
import { Billboard } from '@react-three/drei'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { hash } from '../../core/random.ts'
import { reducedMotion } from '../../core/store.ts'
import type { LinkProps, OrbitProps, PlanetProps, StarProps, ThemeScene } from '../types.ts'

const still = reducedMotion()
const INK = '#1d4fa0', PAPER = '#e9eff5'
const status = { healthy: INK, degraded: '#a86100', down: '#cc2f14', dormant: '#9db1cc', unknown: '#7f8fa6' }

const circle = new THREE.BufferGeometry().setFromPoints(
  Array.from({ length: 97 }, (_, i) => new THREE.Vector3(Math.cos((i / 96) * Math.PI * 2), Math.sin((i / 96) * Math.PI * 2), 0)),
)
const globe = new THREE.EdgesGeometry(new THREE.SphereGeometry(1, 12, 8), 1)
const solid = new THREE.SphereGeometry(0.985, 24, 16)
const cross = new THREE.BufferGeometry().setFromPoints([[-1, -1], [1, 1], [-1, 1], [1, -1]].map(([x, y]) => new THREE.Vector3(x, y, 0)))
const square = new THREE.BufferGeometry().setFromPoints([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([x, y]) => new THREE.Vector3(x, y, 0)))

const Circle = ({ r, color = INK, opacity = 1 }: { r: number; color?: string; opacity?: number }) => (
  <lineLoop geometry={circle} scale={r}><lineBasicMaterial toneMapped={false} color={color} transparent opacity={opacity} /></lineLoop>
)

const Backdrop = ({ radius }: { radius: number }) => (
  <>
    <color attach="background" args={[PAPER]} />
    <ambientLight intensity={3} />
    <gridHelper args={[radius * 8, 160, '#9db8dc', '#cbd9ea']} position={[0, -14, 0]} />
  </>
)

const Star = ({ system, layout, active }: StarProps) => (
  <Billboard>
    <mesh><circleGeometry args={[layout.starRadius, 64]} /><meshBasicMaterial toneMapped={false} color={system.star?.status === 'down' || system.bodies.some((b) => b.status === 'down') ? '#cc2f14' : INK} /></mesh>
    {system.star?.memoryRatio !== undefined && (
      <mesh><ringGeometry args={[layout.starRadius * 1.16, layout.starRadius * 1.26, 64, 1, Math.PI / 2, -Math.PI * 2 * system.star.memoryRatio]} /><meshBasicMaterial toneMapped={false} side={THREE.DoubleSide} color={system.star.memoryRatio > 0.85 ? '#cc2f14' : INK} /></mesh>
    )}
    {[1.12, 1.3].map((k) => <Circle key={k} r={layout.starRadius * k} opacity={active ? 0.8 : 0.5} />)}
  </Billboard>
)

function Orbit({ radius, active }: OrbitProps) {
  return <group rotation={[Math.PI / 2, 0, 0]}><Circle r={radius} opacity={active ? 0.45 : 0.3} /></group>
}

function Planet({ body, radius, detail }: PlanetProps) {
  const spin = useRef<THREE.Group>(null)
  const color = status[body.status]
  const cpu = body.cpuRatio ?? Math.min(1, body.cpuCores ?? 0)
  useFrame((_, dt) => {
    if (spin.current && !still && body.status !== 'dormant') spin.current.rotation.y += Math.min(dt, 0.1) * (0.05 + cpu * 0.6)
  })
  return (
    <group scale={radius}>
      <mesh geometry={solid}><meshBasicMaterial toneMapped={false} color={detail === 'far' ? color : PAPER} /></mesh>
      {detail !== 'far' && (
        <>
          <group ref={spin} rotation={[0, hash(body.id) % 6, 0]}><lineSegments geometry={globe}><lineBasicMaterial toneMapped={false} color={color} /></lineSegments></group>
          <Billboard>
            <Circle r={1.02} color={color} />
            {body.volumes.length > 0 && <Circle r={1.3} color={color} opacity={0.7} />}
            {body.status === 'down' && <lineSegments geometry={cross} scale={1.25}><lineBasicMaterial toneMapped={false} color="#cc2f14" /></lineSegments>}
            {body.status === 'degraded' && <lineLoop geometry={square} scale={1.4}><lineBasicMaterial toneMapped={false} color="#a86100" /></lineLoop>}
            {body.kind !== 'node' && body.moons.slice(0, 12).map((m, i, all) => {
              const a = (i / all.length) * Math.PI * 2 + 0.7
              return <group key={m.id} position={[Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0]}><Circle r={0.12} color={status[m.status]} /></group>
            })}
          </Billboard>
        </>
      )}
    </group>
  )
}

function Link({ from, to, kind }: LinkProps) {
  const line = useMemo(() => new THREE.Line(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)),
    new THREE.LineDashedMaterial({ color: kind === 'depends-on' ? '#e4481f' : INK, dashSize: 0.5, gapSize: kind === 'runs-on' ? 0.35 : 0 }),
  ), [kind])
  useEffect(() => () => { line.geometry.dispose(); line.material.dispose() }, [line])
  useFrame(() => {
    const p = line.geometry.getAttribute('position') as THREE.BufferAttribute
    p.setXYZ(0, ...from()); p.setXYZ(1, ...to()); p.needsUpdate = true
    line.computeLineDistances()
  })
  return <primitive object={line} frustumCulled={false} />
}

function Boundary({ radius, alarm }: { radius: number; alarm: boolean }) {
  const color = alarm ? '#cc2f14' : INK
  const line = useMemo(() => {
    const l = new THREE.Line(circle, new THREE.LineDashedMaterial({ color, dashSize: 0.03, gapSize: 0.018, toneMapped: false }))
    l.computeLineDistances()
    return l
  }, [color])
  useEffect(() => () => line.material.dispose(), [line])
  return <group rotation={[Math.PI / 2, 0, 0]} scale={radius}><primitive object={line} /></group>
}

export default { Backdrop, Star, Planet, Orbit, Link, Boundary, Effects: () => null } satisfies ThemeScene
