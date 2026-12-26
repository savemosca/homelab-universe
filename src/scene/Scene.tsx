import { CameraControls, Html } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Body, Link, System } from '../../shared/universe.ts'
import { attention, headline, needsAttention, systemSummary } from '../core/format.ts'
import { bodyPosition, type Layout, type SystemLayout } from '../core/layout.ts'
import { reducedMotion, tourOrder, useStore } from '../core/store.ts'
import type { ThemeScene } from '../themes/types.ts'

const FOV = 38
/** Orbital time. It stops while a planet is in focus, so the camera can hold still. */
const orbit = { time: 40 }

/**
 * Home of every HTML label. Html picks its own parent otherwise, and changes its
 * mind once events connect, which mounts two React roots on the same element.
 */
const labels = { current: null as unknown as HTMLDivElement }

function worldPosition(layout: Layout, systemId: string, bodyId?: string): [number, number, number] | undefined {
  const s = layout.systems.get(systemId)
  if (!s) return
  const b = bodyId ? s.bodies.get(bodyId) : undefined
  if (!b) return s.position
  const [x, y, z] = bodyPosition(b, orbit.time)
  return [s.position[0] + x, s.position[1] + y, s.position[2] + z]
}

function OrbitClock() {
  const frozen = useStore((s) => !!s.focus.bodyId)
  useFrame((_, dt) => { if (!frozen && !reducedMotion()) orbit.time += Math.min(dt, 0.1) })
  return null
}

function CameraRig({ layout }: { layout: Layout }) {
  const controls = useRef<CameraControls>(null)
  const { width, height } = useThree((s) => s.size)
  const focus = useStore((s) => s.focus)
  const phase = useStore((s) => s.phase)
  const details = useStore((s) => s.details)
  const themeId = useStore((s) => s.themeId)
  const placed = useRef(false)

  useEffect(() => {
    const c = controls.current
    if (!c || phase === 'intro' && placed.current) return
    const smooth = placed.current && !reducedMotion()
    const aspect = width / height, tan = Math.tan((FOV * Math.PI) / 360)
    const narrow = width < 760
    const fit = (r: number) => r / tan / Math.min(1, aspect)
    c.smoothTime = 0.75
    const target = focus.systemId ? worldPosition(layout, focus.systemId, focus.bodyId) : ([0, 0, 0] as const)
    const system = focus.systemId ? layout.systems.get(focus.systemId) : undefined
    if (!target) return
    const [x, y, z] = target
    if (system && focus.bodyId) {
      const r = system.bodies.get(focus.bodyId)?.radius ?? 1
      const out = new THREE.Vector3(x - system.position[0], 0, z - system.position[2]).normalize()
      // Stand beyond the planet, turned so that its star burns behind it on the left.
      out.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -0.52)
      const d = fit(r * (narrow ? 2.5 : 2.1))
      void c.setLookAt(x + out.x * d, y + d * 0.2, z + out.z * d, x, y, z, smooth)
      const shift = d * tan * aspect
      void c.setFocalOffset(narrow ? 0 : -shift * (details ? 0.02 : 0.34), narrow ? d * tan * 0.36 : 0, 0, smooth)
    } else {
      const lift = system ? 0.5 : 0.95
      const turn = system ? 0.5 : 0
      const r = system ? system.radius : layout.half[1]
      // Seen from above at an angle, depth is shortened and the near edge grows.
      const d = system
        ? fit(r * 0.86) * (narrow ? 1.1 : 1)
        : Math.max(layout.half[0] / tan / aspect, (layout.half[1] * Math.sin(lift)) / tan) * 1.1 + layout.half[1] * Math.cos(lift) * 0.7
      void c.setLookAt(x + Math.sin(turn) * d * Math.cos(lift), y + d * Math.sin(lift), z + Math.cos(turn) * d * Math.cos(lift), x, y, z, smooth)
      void c.setFocalOffset(narrow ? 0 : system ? -r * 0.24 : -layout.half[0] * 0.08, narrow ? r * 0.24 : system ? r * 0.06 : -r * 0.08, 0, smooth)
    }
    c.minDistance = focus.bodyId ? 3 : 8
    c.maxDistance = layout.radius * 5
    placed.current = true
  }, [layout, focus.systemId, focus.bodyId, phase, details, themeId, width, height])

  return <CameraControls ref={controls} makeDefault draggingSmoothTime={0.12} minPolarAngle={0.15} maxPolarAngle={Math.PI * 0.62} dollySpeed={0.6} />
}

const hero = new THREE.Vector3(), eye = new THREE.Vector3(), sight = new THREE.Vector3(), side = new THREE.Vector3()

/** Follows a body along its orbit without re-rendering React. */
function Orbiting({ layout, id, children }: { layout: SystemLayout; id: string; children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null)
  const size = useRef(1)
  useFrame(({ camera }, dt) => {
    const b = layout.bodies.get(id)
    if (!b || !group.current) return
    group.current.position.set(...bodyPosition(b, orbit.time))
    // The planet in focus gets the stage: whatever would stand in front of it steps aside.
    const { focus } = useStore.getState()
    const star = focus.systemId === layout.id && focus.bodyId !== id ? layout.bodies.get(focus.bodyId ?? '') : undefined
    let target = 1
    if (star) {
      hero.set(...bodyPosition(star, orbit.time))
      eye.copy(camera.position).sub(group.current.parent!.position)
      const reach = eye.distanceTo(hero)
      const ahead = sight.copy(hero).sub(eye).normalize().dot(side.copy(group.current.position).sub(eye))
      target = ahead < reach + star.radius * 1.5 + b.radius ? 0.0001 : 0.7
    }
    size.current = THREE.MathUtils.damp(size.current, target, 7, Math.min(dt, 0.1))
    group.current.scale.setScalar(size.current)
    group.current.visible = size.current > 0.01
  }, -1)
  return <group ref={group}>{children}</group>
}

function BodyNode({ body, layout, system, theme, labelled }: { body: Body; layout: SystemLayout; system: System; theme: ThemeScene; labelled: boolean }) {
  const active = useStore((s) => s.focus.systemId === system.id)
  const focused = useStore((s) => s.focus.bodyId === body.id)
  const quiet = useStore((s) => !!s.focus.bodyId)
  const hovered = useStore((s) => s.hovered === body.id)
  const { travel, set } = useStore.getState()
  const place = layout.bodies.get(body.id)
  if (!place) return null
  return (
    <Orbiting layout={layout} id={body.id}>
      <theme.Planet body={body} radius={place.radius} systemColor={system.color} detail={!active ? 'far' : focused ? 'close' : 'near'} />
      {active && (
        <mesh
          visible={false}
          scale={place.radius * 1.5}
          onClick={(e) => { if (e.delta < 6) { e.stopPropagation(); travel({ systemId: system.id, bodyId: body.id }) } }}
          onPointerOver={(e) => { e.stopPropagation(); set({ hovered: body.id }) }}
          onPointerOut={() => { if (useStore.getState().hovered === body.id) set({ hovered: undefined }) }}
        >
          <sphereGeometry args={[1, 12, 8]} />
        </mesh>
      )}
      {active && !focused && (hovered || (labelled && !quiet)) && (
        <Html position={[0, place.radius * 1.75, 0]} center portal={labels} zIndexRange={hovered ? [20, 20] : [10, 0]} className="label-anchor">
          <span className="label" data-status={body.status} data-hot={hovered}>
            {body.icon && <img src={body.icon} alt="" onError={(e) => { e.currentTarget.style.display = 'none' }} />}
            {body.name}
            {hovered && <small>{headline(body)}</small>}
          </span>
        </Html>
      )}
    </Orbiting>
  )
}

function SystemNode({ system, layout, theme }: { system: System; layout: SystemLayout; theme: ThemeScene }) {
  const active = useStore((s) => s.focus.systemId === system.id)
  const overview = useStore((s) => !s.focus.systemId && s.phase === 'explore')
  const travel = useStore((s) => s.travel)
  const trouble = system.bodies.filter(needsAttention).length
  // Biggest planets and anything in trouble get a name; the rest on hover.
  const labelled = useMemo(() => {
    const names = new Set(tourOrder(system).slice(0, innerWidth < 760 ? 3 : 7).map((b) => b.id))
    for (const b of system.bodies) if (needsAttention(b)) names.add(b.id)
    return names
  }, [system])
  const [hover, setHover] = useState(false)
  useEffect(() => { document.body.style.cursor = hover && overview ? 'pointer' : ''; return () => { document.body.style.cursor = '' } }, [hover, overview])
  // Once you enter a system the others fall back into the distance.
  const group = useRef<THREE.Group>(null)
  const size = useRef(1)
  useFrame((_, dt) => {
    const { focus } = useStore.getState()
    size.current = THREE.MathUtils.damp(size.current, focus.systemId && focus.systemId !== system.id ? 0.3 : 1, 3.2, Math.min(dt, 0.1))
    group.current?.scale.setScalar(size.current)
  }, -2)
  return (
    <group ref={group} position={layout.position}>
      <theme.Star system={system} layout={layout} active={active} />
      {layout.orbits.map((r) => <theme.Orbit key={r} radius={r} color={system.color} active={active} />)}
      {system.bodies.map((b) => <BodyNode key={b.id} body={b} layout={layout} system={system} theme={theme} labelled={labelled.has(b.id)} />)}
      {!active && (
        <mesh visible={false} scale={[1, 0.25, 1]} onClick={(e) => { if (e.delta < 6) { e.stopPropagation(); travel({ systemId: system.id }) } }} onPointerOver={() => setHover(true)} onPointerOut={() => setHover(false)}>
          <sphereGeometry args={[layout.radius, 20, 12]} />
        </mesh>
      )}
      {overview && (
        <Html position={[0, 0, layout.radius + 2]} center portal={labels} zIndexRange={[10, 0]} className="label-anchor">
          <button className="system-label" data-hot={hover} onClick={() => travel({ systemId: system.id })}>
            <strong>{system.name}</strong>
            <small>{trouble ? <em>{attention(trouble)}</em> : systemSummary(system)}</small>
          </button>
        </Html>
      )}
    </group>
  )
}

function Links({ links, layout, theme }: { links: Link[]; layout: Layout; theme: ThemeScene }) {
  const focus = useStore((s) => s.focus)
  const bodies = useStore((s) => s.bodies)
  if (!focus.bodyId) return null
  return links
    .filter((l) => (l.from === focus.bodyId || l.to === focus.bodyId) && bodies.has(l.from) && bodies.has(l.to))
    .slice(0, 40)
    .map((l) => {
      const at = (id: string) => () => worldPosition(layout, bodies.get(id)?.systemId ?? '', id) ?? ([0, 0, 0] as [number, number, number])
      return <theme.Link key={`${l.from}>${l.to}>${l.kind}`} kind={l.kind} from={at(l.from)} to={at(l.to)} />
    })
}

export function Scene({ theme }: { theme: ThemeScene }) {
  const universe = useStore((s) => s.universe)
  const layout = useStore((s) => s.layout)
  const [ready, setReady] = useState(false)
  const home = useCallback((el: HTMLDivElement | null) => { if (el) { labels.current = el; setReady(true) } }, [])
  if (!universe || !layout) return null
  return (
    <>
    {ready && <Canvas className="canvas" dpr={[1, 1.75]} camera={{ fov: FOV, near: 0.3, far: 4000 }} gl={{ antialias: false, powerPreference: 'high-performance' }} aria-hidden="true">
      <OrbitClock />
      <CameraRig layout={layout} />
      <theme.Backdrop radius={layout.radius} />
      {universe.systems.map((s) => {
        const place = layout.systems.get(s.id)
        return place && <SystemNode key={s.id} system={s} layout={place} theme={theme} />
      })}
      <Links links={universe.links} layout={layout} theme={theme} />
      <theme.Effects />
    </Canvas>}
    <div ref={home} className="labels" />
    </>
  )
}
