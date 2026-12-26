import { useFrame, useThree } from '@react-three/fiber'
import { Bloom, ChromaticAberration, EffectComposer, Vignette } from '@react-three/postprocessing'
import { Billboard } from '@react-three/drei'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Status } from '../../../shared/universe.ts'
import { hash, seeded } from '../../core/random.ts'
import { reducedMotion, useStore } from '../../core/store.ts'
import type { LinkProps, OrbitProps, PlanetProps, StarProps, ThemeScene } from '../types.ts'
import { SignalTear } from './signal.ts'
import { airMaterial, cloudTexture, flagTexture, glowTexture, moonColor, planetMaterial, starMaterial, statusColor } from './materials.ts'
import { buildPlanet, lifeLevel, planetColor } from './planet-geometry.ts'

const still = reducedMotion()
const sphere = new THREE.IcosahedronGeometry(1, 2)
const smooth = new THREE.SphereGeometry(1, 48, 32)
const TAU = Math.PI * 2

function useDispose<T extends { dispose(): void }>(resource: T): T {
  useEffect(() => () => resource.dispose(), [resource])
  return resource
}

function points(count: number, place: (i: number, random: () => number) => [number, number, number, string, number], seed: number) {
  const random = seeded(seed), position = new Float32Array(count * 3), color = new Float32Array(count * 3), c = new THREE.Color()
  for (let i = 0; i < count; i++) {
    const [x, y, z, hex, light] = place(i, random)
    position.set([x, y, z], i * 3)
    c.set(hex).multiplyScalar(light).toArray(color, i * 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(position, 3))
  g.setAttribute('color', new THREE.BufferAttribute(color, 3))
  return g
}

function Backdrop({ radius }: { radius: number }) {
  const sky = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const stars = useDispose(useMemo(() => points(7000, (_, r) => {
    const a = r() * TAU, u = r() * 2 - 1, d = 1500 + r() * 300, k = Math.sqrt(1 - u * u)
    return [Math.cos(a) * k * d, u * d, Math.sin(a) * k * d, ['#ffffff', '#ffe2bd', '#bcd4ff', '#d3b8ff'][Math.floor(r() * 4)], 0.15 + r() ** 5 * 1.6]
  }, 4), []))
  const clouds = useMemo(() => {
    const r = seeded(21)
    return Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * TAU + r() * 0.4, d = 1150
      return {
        position: [Math.cos(a) * d, (r() - 0.5) * 900 - 60, Math.sin(a) * d] as [number, number, number],
        color: ['#1b1fff', '#2a12c9', '#0e5f38', '#8c1230', '#1436e0'][Math.floor(r() * 5)],
        size: 380 + r() * 520, turn: r() * TAU, opacity: 0.22 + r() * 0.24,
      }
    })
  }, [])
  // The sky follows the camera, so it stays at an infinite distance.
  useFrame((_, dt) => {
    sky.current?.position.copy(camera.position)
    if (sky.current && !still) sky.current.rotation.y += dt * 0.0012
  })
  return (
    <>
      <color attach="background" args={['#010203']} />
      <hemisphereLight args={['#cfdcff', '#2a2438', 0.75]} />
      <CameraLight />
      <group ref={sky}>
        <points geometry={stars} frustumCulled={false}>
          <pointsMaterial vertexColors size={2.1} sizeAttenuation={false} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
        </points>
        {clouds.map((c, i) => (
          <sprite key={i} position={c.position} scale={[c.size, c.size * 0.72, 1]}>
            <spriteMaterial map={cloudTexture()} color={c.color} rotation={c.turn} opacity={c.opacity} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        ))}
      </group>
      <Dust radius={radius} />
    </>
  )
}

/** Near specks: they give the camera something to move past. */
function Dust({ radius }: { radius: number }) {
  const g = useDispose(useMemo(() => points(1400, (_, r) => {
    const a = r() * TAU, d = Math.sqrt(r()) * radius * 2
    return [Math.cos(a) * d * 1.4, (r() - 0.5) * radius * 0.9, Math.sin(a) * d, '#9fb4ff', 0.12 + r() * 0.4]
  }, 9), [radius]))
  return <points geometry={g}><pointsMaterial map={glowTexture()} vertexColors size={0.3} transparent depthWrite={false} blending={THREE.AdditiveBlending} /></points>
}

/** Key light at the viewer's upper left, so a focused planet is never a silhouette. */
function CameraLight() {
  const light = useRef<THREE.DirectionalLight>(null)
  const camera = useThree((s) => s.camera)
  const target = useMemo(() => new THREE.Object3D(), [])
  useFrame(() => {
    light.current?.position.set(-7, 8, 6).applyQuaternion(camera.quaternion).add(camera.position)
    target.position.copy(camera.position)
  })
  return <><primitive object={target} /><directionalLight ref={light} target={target} intensity={2.3} color="#fff4e2" /></>
}

function Star({ system, layout, active }: StarProps) {
  const cpu = system.bodies.reduce((n, b) => n + (b.kind === 'node' ? 0 : b.cpuCores ?? 0), 0)
  const dead = system.star?.status === 'down'
  const alarm = dead || system.bodies.some((b) => b.status === 'down')
  const material = useDispose(useMemo(() => starMaterial(dead ? '#4a1008' : system.color), [system.color, dead]))
  const halo = useRef<THREE.Sprite>(null)
  const r = layout.starRadius
  // One rock for every 4 GB of claimed storage.
  const storage = system.bodies.reduce((n, b) => n + b.volumes.reduce((v, x) => v + (x.shared ? 0 : x.capacityBytes ?? 0), 0), 0)
  const rocks = storage ? Math.min(2200, 160 + Math.round(storage / 4e9)) : 0
  const belt = useDispose(useMemo(() => points(rocks, (_, random) => {
    const a = random() * TAU, d = layout.radius + 1.5 + (random() + random()) * 1.7
    return [Math.cos(a) * d, (random() - 0.5) * 1.1, Math.sin(a) * d, ['#b9a7e8', '#ffffff', '#7a68c0'][Math.floor(random() * 3)], 0.35 + random() * 0.9]
  }, hash(system.id)), [rocks, layout.radius, system.id]))
  const beltRef = useRef<THREE.Points>(null)
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    material.uniforms.uTime.value = still ? 0 : t
    material.uniforms.uHeat.value = Math.min(1, cpu / 2)
    if (beltRef.current && !still) beltRef.current.rotation.y += dt * 0.02
    // A calm star breathes; one with something down flickers.
    if (halo.current) {
      const beat = still ? 0 : alarm ? Math.max(0, Math.sin(t * 3.4)) * 0.16 : Math.sin(t * 0.7) * 0.03
      halo.current.scale.setScalar(r * (3.5 + beat * 3))
    }
  })
  return (
    <group>
      <mesh geometry={smooth} material={material} scale={r} />
      <sprite ref={halo} scale={r * 3.5}>
        <spriteMaterial map={glowTexture()} color={alarm ? '#ff5a24' : system.color} opacity={0.55} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      {system.star?.memoryRatio !== undefined && <MemoryArc ratio={system.star.memoryRatio} radius={r * 1.32} />}
      {active && <pointLight color={system.color} intensity={r * 130} distance={layout.radius * 2.5} decay={1.7} />}
      {rocks > 0 && <points ref={beltRef} geometry={belt}><pointsMaterial map={glowTexture()} vertexColors size={active ? 0.34 : 0.5} transparent depthWrite={false} /></points>}
    </group>
  )
}

/** Memory in use on a node, as an arc that always faces you. */
function MemoryArc({ ratio, radius }: { ratio: number; radius: number }) {
  const arc = useDispose(useMemo(() => new THREE.RingGeometry(radius, radius * 1.07, 72, 1, Math.PI / 2, -TAU * Math.min(1, ratio)), [radius, ratio]))
  const track = useDispose(useMemo(() => new THREE.RingGeometry(radius * 1.025, radius * 1.045, 72), [radius]))
  const color = ratio > 0.85 ? '#ffb038' : '#b4c8bc'
  return (
    <Billboard>
      <mesh geometry={track}><meshBasicMaterial color="#ffffff" transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} /></mesh>
      <mesh geometry={arc}><meshBasicMaterial color={color} side={THREE.DoubleSide} /></mesh>
    </Billboard>
  )
}

function Boundary({ radius, alarm }: { radius: number; alarm: boolean }) {
  const ring = useRef<THREE.Group>(null)
  const color = alarm ? '#ff4a2a' : '#c8ff1f'
  const line = useMemo(() => {
    const p = Array.from({ length: 361 }, (_, i) => new THREE.Vector3(Math.cos((i / 360) * TAU) * radius, 0, Math.sin((i / 360) * TAU) * radius))
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineDashedMaterial({ color, dashSize: 2.4, gapSize: 1.5, transparent: true, opacity: 0.8 }))
    l.computeLineDistances()
    return l
  }, [radius, color])
  useEffect(() => () => { line.geometry.dispose(); line.material.dispose() }, [line])
  useFrame((_, dt) => { if (ring.current && !still) ring.current.rotation.y += dt * 0.012 })
  return (
    <>
      <group ref={ring}><primitive object={line} /></group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -7, 0]}>
        <circleGeometry args={[radius, 96]} /><meshBasicMaterial color={color} transparent opacity={alarm ? 0.012 : 0.004} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </>
  )
}

function Orbit({ radius, color, active }: OrbitProps) {
  const g = useDispose(useMemo(() => {
    const p = Array.from({ length: 181 }, (_, i) => new THREE.Vector3(Math.cos((i / 180) * TAU) * radius, 0, Math.sin((i / 180) * TAU) * radius))
    return new THREE.BufferGeometry().setFromPoints(p)
  }, [radius]))
  return <lineLoop geometry={g}><lineBasicMaterial color={active ? '#ffffff' : color} transparent opacity={active ? 0.15 : 0.24} depthWrite={false} /></lineLoop>
}

const flagGeometry = new THREE.PlaneGeometry(0.62, 0.42, 14, 5).translate(0.31, 0, 0)
let flagFrame = -1
/** All flags share one cloth, so waving costs the same for one or for fifty. */
function waveFlags(frame: number, t: number) {
  if (flagFrame === frame) return
  flagFrame = frame
  const p = flagGeometry.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    p.setZ(i, Math.sin(x * 9 - t * 4.2) * 0.06 * (x / 0.62))
  }
  p.needsUpdate = true
}
const pole = new THREE.CylinderGeometry(0.014, 0.018, 0.86, 6).translate(0, 1.36, 0)

function Flag({ name, icon }: { name: string; icon?: string }) {
  const group = useRef<THREE.Group>(null)
  const cloth = useRef<THREE.Mesh>(null)
  const parent = useMemo(() => new THREE.Quaternion(), [])
  const map = flagTexture(name, icon)
  useFrame(({ clock, camera, gl }) => {
    if (!still) waveFlags(gl.info.render.frame, clock.elapsedTime)
    // The cloth turns to the viewer, or the icon would be unreadable half the time.
    if (cloth.current && group.current) {
      group.current.getWorldQuaternion(parent).invert()
      const e = new THREE.Euler().setFromQuaternion(parent.multiply(camera.quaternion), 'YXZ')
      cloth.current.rotation.y = e.y
    }
  })
  return (
    <group ref={group}>
      <mesh geometry={pole}><meshStandardMaterial color="#e9e3d6" /></mesh>
      <mesh ref={cloth} geometry={flagGeometry} position={[0, 1.56, 0]}>
        <meshBasicMaterial map={map} side={THREE.DoubleSide} color="#dcd8d0" />
      </mesh>
    </group>
  )
}

const birdGeometry = new THREE.BufferGeometry()
birdGeometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.06, -0.075, 0.02, -0.035, 0, 0, -0.01, 0, 0, 0.06, 0, 0, -0.01, 0.075, 0.02, -0.035], 3))

/** Traffic in the air: more CPU, more birds, faster. */
function Birds({ count, speed, seed }: { count: number; speed: number; seed: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ clock }) => {
    if (!mesh.current) return
    const t = still ? 3 : clock.elapsedTime * speed
    for (let i = 0; i < count; i++) {
      const flock = i % 3, row = Math.floor(i / 3)
      const side = row % 2 ? 1 : -1, back = Math.ceil(row / 2) * 0.1
      const a = t * (0.5 + flock * 0.12) + flock * 2.1 - back
      const tilt = 0.5 + flock * 0.7 + (seed % 7) * 0.1
      const r = 1.34 + flock * 0.07
      const place = (angle: number, off: number) => {
        const v = new THREE.Vector3(Math.cos(angle) * r, off, Math.sin(angle) * r)
        return v.applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt)
      }
      const p = place(a, side * back)
      dummy.position.copy(p)
      dummy.up.copy(p).normalize()
      dummy.lookAt(place(a + 0.05, side * back))
      const flap = 0.75 + Math.sin(clock.elapsedTime * 11 + i) * 0.25
      dummy.scale.set(flap, 1, 1)
      dummy.updateMatrix()
      mesh.current.setMatrixAt(i, dummy.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh key={count} ref={mesh} args={[birdGeometry, undefined, count]} frustumCulled={false}><meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} /></instancedMesh>
}

function Moons({ moons, seed }: { moons: PlanetProps['body']['moons']; seed: number }) {
  const group = useRef<THREE.Group>(null)
  const shown = moons.slice(0, 12)
  useFrame(({ clock }) => {
    group.current?.children.forEach((m, i) => {
      const lane = i % 3
      const a = (still ? 0 : clock.elapsedTime * (0.34 - lane * 0.07)) + (i / shown.length) * TAU + seed
      const r = 1.72 + lane * 0.2, tilt = 0.32 + lane * 0.3
      m.position.set(Math.cos(a) * r, Math.sin(a) * r * Math.sin(tilt), Math.sin(a) * r * Math.cos(tilt))
    })
  })
  return (
    <group ref={group}>
      {shown.map((m, i) => (
        <mesh key={m.id} geometry={sphere} scale={0.15 - (i % 3) * 0.022}>
          <meshStandardMaterial color={moonColor[m.status]} emissive={moonColor[m.status]} emissiveIntensity={m.status === 'healthy' ? 0.12 : 1.1} flatShading roughness={0.9} />
        </mesh>
      ))}
    </group>
  )
}

/** Scheduled work: a comet on a long tilted path, parked while suspended. */
function Comet({ seed, running }: { seed: number; running: boolean }) {
  const group = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    group.current?.children.forEach((m, i) => {
      const a = (still || !running ? 1 : clock.elapsedTime * 0.8) + seed - i * 0.055
      m.position.set(Math.cos(a) * 2.25, Math.sin(a) * 1.15, Math.sin(a) * 1.5)
    })
  })
  return (
    <group ref={group}>
      {Array.from({ length: 14 }, (_, i) => (
        <mesh key={i} geometry={sphere} scale={0.062 * (1 - i / 15)}>
          <meshBasicMaterial color={i ? '#7fd4ff' : '#ffffff'} transparent opacity={1 - i / 15} />
        </mesh>
      ))}
    </group>
  )
}

const streak = new THREE.CylinderGeometry(0.022, 0.001, 0.5, 5).translate(0, 0.25, 0)
/** Restarts fall from the sky. */
function Meteors({ restarts, seed }: { restarts: number; seed: number }) {
  const group = useRef<THREE.Group>(null)
  const count = Math.min(6, 1 + Math.floor(Math.log2(restarts)))
  const paths = useMemo(() => {
    const r = seeded(seed)
    return Array.from({ length: 6 }, () => ({ dir: new THREE.Vector3(r() - 0.5, r() * 0.8, r() - 0.5).normalize(), offset: r() * 5 }))
  }, [seed])
  useFrame(({ clock }) => {
    group.current?.children.forEach((m, i) => {
      const p = ((clock.elapsedTime + paths[i].offset) % 5) / 0.9
      m.visible = p < 1 && !still
      m.position.copy(paths[i].dir).multiplyScalar(2.7 - p * 1.65)
      m.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, paths[i].dir)
    })
  })
  return <group ref={group}>{paths.slice(0, count).map((_, i) => <mesh key={i} geometry={streak}><meshBasicMaterial color="#ffb45e" /></mesh>)}</group>
}

const smokeSeeds = Array.from({ length: 9 }, (_, i) => i)
function Smoke() {
  const group = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    group.current?.children.forEach((s, i) => {
      const p = still ? 0.5 : (clock.elapsedTime * 0.22 + i / 9) % 1
      const a = i * 2.4
      s.position.set(Math.cos(a) * (0.45 + p * 0.4), 0.85 + p * 0.9, Math.sin(a) * (0.45 + p * 0.4))
      s.scale.setScalar(0.35 + p * 0.9)
      ;((s as THREE.Sprite).material as THREE.SpriteMaterial).opacity = Math.sin(p * Math.PI) * 0.75
    })
  })
  return (
    <group ref={group}>
      {smokeSeeds.map((i) => <sprite key={i}><spriteMaterial map={cloudTexture()} color={i % 3 ? '#6a5650' : '#ff6a2a'} transparent depthWrite={false} /></sprite>)}
    </group>
  )
}

/** A wave leaves the planet when its status changes while you are watching. */
function Shockwave({ status }: { status: Status }) {
  const last = useRef(status)
  const start = useRef(-10)
  const ring = useRef<THREE.Mesh>(null)
  useFrame(({ clock, camera }) => {
    if (last.current !== status) { last.current = status; start.current = clock.elapsedTime }
    const p = (clock.elapsedTime - start.current) / 1.8
    if (!ring.current) return
    ring.current.visible = p < 1 && !still
    if (p >= 1) return
    ring.current.quaternion.copy(camera.quaternion)
    ring.current.scale.setScalar(1 + (1 - (1 - p) ** 3) * 4)
    ;(ring.current.material as THREE.MeshBasicMaterial).opacity = 1 - p
  })
  return <mesh ref={ring} visible={false}><ringGeometry args={[0.95, 1, 72]} /><meshBasicMaterial color={status === 'healthy' ? '#7fe8a4' : statusColor[status]} transparent side={THREE.DoubleSide} depthWrite={false} /></mesh>
}

function Planet({ body, radius, detail, systemColor }: PlanetProps) {
  const seed = hash(body.id)
  const spinner = useRef<THREE.Group>(null)
  const life = lifeLevel(body)
  const rich = detail !== 'far'
  const geometry = useMemo(
    () => (rich ? buildPlanet(body, detail === 'close') : undefined),
    // Metrics change at every refresh: rebuild only when the shape would.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [body.id, body.status, body.kind, life, detail],
  )
  useEffect(() => () => geometry?.dispose(), [geometry])
  const air = useDispose(useMemo(airMaterial, []))
  const cpu = body.cpuRatio ?? Math.min(1, Math.sqrt((body.cpuCores ?? 0) / 1.5))
  const frozen = body.status === 'dormant'

  useFrame(({ clock }, dt) => {
    if (spinner.current && !still && !frozen) spinner.current.rotation.y += Math.min(dt, 0.1) * (0.06 + cpu * 0.55)
    const beat = body.status === 'down' ? 1.1 + Math.sin(clock.elapsedTime * 5) * 0.5 : body.status === 'degraded' ? 1 + Math.sin(clock.elapsedTime * 2.4) * 0.35 : 0.3
    air.uniforms.uColor.value.set(statusColor[body.status])
    air.uniforms.uPower.value = still ? 0.8 : beat
  })

  if (!geometry) {
    const color = planetColor(body)
    return (
      <mesh geometry={sphere} scale={radius * 1.15}>
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={body.status === 'down' ? 1.6 : 0.5} />
      </mesh>
    )
  }
  const birds = frozen || body.status === 'down' || body.kind !== 'app' ? 0 : Math.round(cpu * 24)
  const volumes = body.volumes.length
  // Old restarts are history; only the last day falls from the sky.
  const fresh = body.moons.filter((m) => m.lastRestart && Date.now() - Date.parse(m.lastRestart) < 864e5).length
  return (
    <group scale={radius}>
      <group rotation={[0.12, 0, -0.16]}>
        <group ref={spinner} rotation={[0, seed % 6, 0]}>
          <mesh geometry={geometry} material={planetMaterial} />
        </group>
        {body.url && <Flag name={body.name} icon={body.icon} />}
      </group>
      <mesh geometry={smooth} material={air} scale={1.24} />
      {birds > 0 && <Birds count={birds} speed={0.5 + cpu} seed={seed} />}
      {body.kind !== 'node' && <Moons moons={body.moons} seed={seed % 6} />}
      {volumes > 0 && (
        <group rotation={[Math.PI / 2 - 0.34, 0.24, 0]}>
          <mesh><torusGeometry args={[1.5, 0.024, 6, 96]} /><meshStandardMaterial color="#f4efff" emissive={systemColor} emissiveIntensity={0.18} /></mesh>
          {body.volumes.some((v) => v.shared) && <mesh><torusGeometry args={[1.61, 0.011, 5, 96]} /><meshBasicMaterial color="#cfc4ff" /></mesh>}
        </group>
      )}
      {body.schedules.length > 0 && <Comet seed={seed % 6} running={body.schedules.some((s) => !s.suspended)} />}
      {fresh > 0 && <Meteors restarts={fresh} seed={seed} />}
      {body.status === 'down' && <Smoke />}
      <Shockwave status={body.status} />
    </group>
  )
}

const linkColor = { 'runs-on': '#8de8ff', 'shares-storage': '#cbb8ff', 'depends-on': '#c8ff1f' }

/** An arc with packets running along it, drawn only for the body in focus. */
function Link({ from, to, kind }: LinkProps) {
  const packets = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(33 * 3), 3))
    return new THREE.Line(g, new THREE.LineBasicMaterial({ color: linkColor[kind], transparent: true, opacity: 0.38, depthWrite: false }))
  }, [kind])
  useEffect(() => () => { line.geometry.dispose(); line.material.dispose() }, [line])
  const curve = useMemo(() => new THREE.QuadraticBezierCurve3(), [])
  useFrame(({ clock }) => {
    curve.v0.set(...from()); curve.v2.set(...to())
    const d = curve.v0.distanceTo(curve.v2)
    curve.v1.copy(curve.v0).add(curve.v2).multiplyScalar(0.5).y += d * 0.22
    const p = line.geometry.getAttribute('position') as THREE.BufferAttribute
    const v = new THREE.Vector3()
    for (let i = 0; i <= 32; i++) { curve.getPoint(i / 32, v); p.setXYZ(i, v.x, v.y, v.z) }
    p.needsUpdate = true
    for (let i = 0; i < 5; i++) {
      curve.getPoint(((still ? 0 : clock.elapsedTime * 0.16) + i / 5) % 1, dummy.position)
      dummy.updateMatrix()
      packets.current?.setMatrixAt(i, dummy.matrix)
    }
    if (packets.current) packets.current.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <primitive object={line} frustumCulled={false} />
      <instancedMesh ref={packets} args={[undefined, undefined, 5]} frustumCulled={false}>
        <icosahedronGeometry args={[0.06, 1]} /><meshBasicMaterial color={linkColor[kind]} />
      </instancedMesh>
    </>
  )
}

const fringe = new THREE.Vector2(0.0011, 0.0004), none = new THREE.Vector2(0, 0)

function Effects() {
  const crt = useStore((s) => s.crt)
  const tear = useDispose(useMemo(() => new SignalTear(), []))
  // Changing what the universe shows is changing channel: the picture loses sync for a moment.
  useEffect(() => useStore.subscribe((now, before) => {
    if (now.crt && !still && (now.lens !== before.lens || now.impact?.source.id !== before.impact?.source.id)) tear.start()
  }), [tear])
  return (
    <EffectComposer multisampling={4}>
      <Bloom intensity={0.75} luminanceThreshold={0.82} luminanceSmoothing={0.25} mipmapBlur radius={0.7} />
      <ChromaticAberration offset={crt ? fringe : none} radialModulation modulationOffset={0.25} />
      <primitive object={tear} />
      <Vignette offset={0.22} darkness={0.62} />
    </EffectComposer>
  )
}

export default { Backdrop, Star, Planet, Orbit, Link, Boundary, Effects } satisfies ThemeScene
