import { CameraControls, Html } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Body, Link } from '../../shared/universe.ts'
import { groupSummary, type Group } from '../core/arrange.ts'
import { attention, headline, needsAttention, systemSummary } from '../core/format.ts'
import { bodyPosition, type Layout, type SystemLayout } from '../core/layout.ts'
import { hash } from '../core/random.ts'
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
      void c.setFocalOffset(narrow ? 0 : system ? -r * 0.24 : -layout.half[0] * (layout.boundary ? 0.2 : 0.12), narrow ? r * 0.24 : system ? r * 0.06 : r * 0.1, 0, smooth)
    }
    c.minDistance = focus.bodyId ? 3 : 8
    c.maxDistance = layout.radius * 5
    placed.current = true
  }, [layout, focus.systemId, focus.bodyId, phase, details, themeId, width, height])

  return <CameraControls ref={controls} makeDefault draggingSmoothTime={0.12} minPolarAngle={0.15} maxPolarAngle={Math.PI * 0.62} dollySpeed={0.6} />
}

/** Where each group is drawn right now: it glides to its place when the arrangement changes. */
const drawn = new Map<string, { position: THREE.Vector3; scale: number }>()

const spot = (l: SystemLayout) => {
  let d = drawn.get(l.id)
  if (!d) drawn.set(l.id, (d = { position: new THREE.Vector3(...l.position), scale: 1 }))
  return d
}

const hero = new THREE.Vector3(), eye = new THREE.Vector3(), sight = new THREE.Vector3(), goal = new THREE.Vector3()
const viewer = new THREE.Vector3()
const FLIGHT = 1.7

/** Carries a body along its orbit, and across the universe when its place changes. */
function Orbiting({ layout, id, children }: { layout: SystemLayout; id: string; children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null)
  const size = useRef(0.0001)
  const seat = useRef({ layout, start: -10, from: new THREE.Vector3() })
  useFrame(({ clock }, dt) => {
    const b = layout.bodies.get(id), g = group.current
    if (!b || !g) return
    const home = spot(layout)
    const old = seat.current.layout.bodies.get(id)
    if (seat.current.layout !== layout) {
      const moved = seat.current.layout.id !== layout.id || !old || Math.abs(old.orbit - b.orbit) + Math.abs(old.angle - b.angle) > 0.01
      // Leave one after another, like ships, not all at once.
      if (moved && !reducedMotion()) { seat.current.start = clock.elapsedTime + (hash(id) % 100) / 180; seat.current.from.copy(g.position) }
      seat.current.layout = layout
    }
    goal.set(...bodyPosition(b, orbit.time)).multiplyScalar(home.scale).add(home.position)
    const p = THREE.MathUtils.clamp((clock.elapsedTime - seat.current.start) / FLIGHT, 0, 1)
    if (p < 1) {
      const lift = Math.sin(p * Math.PI) * seat.current.from.distanceTo(goal) * 0.16
      g.position.lerpVectors(seat.current.from, goal, THREE.MathUtils.smootherstep(p, 0, 1))
      g.position.y += lift
    } else g.position.copy(goal)

    // The planet in focus gets the stage: whatever would stand in front of it steps aside.
    const { focus } = useStore.getState()
    const star = focus.systemId === layout.id && focus.bodyId !== id ? layout.bodies.get(focus.bodyId ?? '') : undefined
    let target = home.scale
    if (star) {
      hero.set(...bodyPosition(star, orbit.time)).add(home.position)
      eye.copy(viewer)
      const reach = eye.distanceTo(hero)
      const ahead = sight.copy(hero).sub(eye).normalize().dot(goal.sub(eye))
      target = ahead < reach + star.radius * 1.5 + b.radius ? 0.0001 : 0.7
    }
    size.current = THREE.MathUtils.damp(size.current, target, 7, Math.min(dt, 0.1))
    g.scale.setScalar(size.current)
    g.visible = size.current > 0.01
  }, -1)
  return <group ref={group}>{children}</group>
}

function Viewer() {
  useFrame((state) => { viewer.copy(state.camera.position) }, -3)
  return null
}

function BodyNode({ body, layout, group, theme, labelled }: { body: Body; layout: SystemLayout; group: Group; theme: ThemeScene; labelled: boolean }) {
  const active = useStore((s) => s.focus.systemId === group.id)
  const focused = useStore((s) => s.focus.systemId === group.id && s.focus.bodyId === body.id)
  const quiet = useStore((s) => !!s.focus.bodyId)
  const hovered = useStore((s) => s.hovered === body.id)
  const { travel, set } = useStore.getState()
  const place = layout.bodies.get(body.id)
  if (!place) return null
  return (
    <Orbiting layout={layout} id={body.id}>
      <theme.Planet body={body} radius={place.radius} systemColor={group.color} detail={!active ? 'far' : focused ? 'close' : 'near'} />
      {active && (
        <mesh
          visible={false}
          scale={place.radius * 1.5}
          onClick={(e) => { if (e.delta < 6) { e.stopPropagation(); travel({ systemId: group.id, bodyId: body.id }) } }}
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

function GroupNode({ group: g, layout, theme }: { group: Group; layout: SystemLayout; theme: ThemeScene }) {
  const active = useStore((s) => s.focus.systemId === g.id)
  const overview = useStore((s) => !s.focus.systemId && s.phase === 'explore')
  const travel = useStore((s) => s.travel)
  const simulating = useStore((s) => !!s.impact)
  const trouble = g.bodies.filter(needsAttention).length + Number(!!g.star && needsAttention(g.star))
  const [hover, setHover] = useState(false)
  useEffect(() => { document.body.style.cursor = hover && overview ? 'pointer' : ''; return () => { document.body.style.cursor = '' } }, [hover, overview])
  useEffect(() => () => { drawn.delete(layout.id) }, [layout.id])
  const ref = useRef<THREE.Group>(null)
  const to = useMemo(() => new THREE.Vector3(...layout.position), [layout])
  useFrame((_, dt) => {
    const d = spot(layout), step = Math.min(dt, 0.1)
    // Once you enter a system the others fall back into the distance.
    const { focus } = useStore.getState()
    d.scale = THREE.MathUtils.damp(d.scale, focus.systemId && focus.systemId !== g.id ? 0.3 : 1, 3.2, step)
    if (reducedMotion()) d.position.copy(to)
    else d.position.lerp(to, 1 - Math.exp(-3.5 * step))
    ref.current?.position.copy(d.position)
    ref.current?.scale.setScalar(d.scale)
  }, -2)
  return (
    <group ref={ref} position={layout.position}>
      <theme.Star system={g} layout={layout} active={active} />
      {layout.orbits.map((r) => <theme.Orbit key={r} radius={r} color={g.color} active={active} />)}
      {!active && (
        <mesh visible={false} scale={[1, 0.25, 1]} onClick={(e) => { if (e.delta < 6) { e.stopPropagation(); travel({ systemId: g.id }) } }} onPointerOver={() => setHover(true)} onPointerOut={() => setHover(false)}>
          <sphereGeometry args={[layout.radius, 20, 12]} />
        </mesh>
      )}
      {overview && (
        <Html position={[0, 0, layout.radius + 1]} center portal={labels} zIndexRange={[10, 0]} className="label-anchor">
          <button className="system-label" data-hot={hover} onClick={() => travel({ systemId: g.id })}>
            <strong>{g.name}</strong>
            <small>{trouble ? <em>{simulating ? `${trouble} affected` : attention(trouble)}</em> : groupSummary(g) ?? systemSummary(g)}</small>
          </button>
        </Html>
      )}
    </group>
  )
}

/** The physical machine: everything inside this line stops together. */
function Boundary({ layout, host, theme }: { layout: Layout; host?: Body; theme: ThemeScene }) {
  const overview = useStore((s) => !s.focus.systemId && s.phase === 'explore')
  if (!layout.boundary || !host || !overview) return null
  const { position, radius } = layout.boundary
  return (
    <group position={position}>
      <theme.Boundary radius={radius} alarm={host.status === 'down'} />
      <Html position={[0, 0, -radius]} center portal={labels} zIndexRange={[9, 0]} className="label-anchor">
        <span className="boundary-label">{host.name}<small>one physical machine</small></span>
      </Html>
    </group>
  )
}

/** One planet per place: an app with copies on two nodes is drawn at both. */
function Bodies({ groups, homes, layout, theme }: { groups: Group[]; homes: Map<string, string[]>; layout: Layout; theme: ThemeScene }) {
  return groups.flatMap((g) => {
    const place = layout.systems.get(g.id)
    if (!place) return []
    // Biggest planets and anything in trouble get a name; the rest on hover.
    const named = new Set(tourOrder(g).slice(0, innerWidth < 760 ? 3 : 7).map((b) => b.id))
    return g.bodies.map((b) => {
      // The first copy keeps the plain key in every lens, so React moves it instead of replacing it.
      const key = homes.get(b.id)?.[0] === g.id ? b.id : `${b.id}@${g.id}`
      return <BodyNode key={key} body={b} layout={place} group={g} theme={theme} labelled={named.has(b.id) || needsAttention(b)} />
    })
  })
}

function Links({ links, layout, theme }: { links: Link[]; layout: Layout; theme: ThemeScene }) {
  const focus = useStore((s) => s.focus)
  const homes = useStore((s) => s.view.homes)
  const star = useStore((s) => s.view.groups.find((g) => g.id === s.focus.systemId)?.star?.id)
  const lens = useStore((s) => s.lens)
  // A node seen by itself already has its apps around it: only show what it leans on.
  const subject = focus.bodyId
  if (!subject) return null
  return links
    .filter((l) => (l.from === subject || l.to === subject) && homes.has(l.from) && homes.has(l.to))
    // In the "where" lens the orbit itself says "runs on".
    .filter((l) => !(lens === 'where' && l.kind === 'runs-on' && l.from === subject && l.to !== star))
    .slice(0, 40)
    .map((l) => {
      const at = (id: string) => () => {
        const all = homes.get(id)!
        const home = all.includes(focus.systemId ?? '') ? focus.systemId! : all[0]
        const p = worldPosition(layout, home, id) ?? [0, 0, 0] as [number, number, number]
        const d = drawn.get(home), s = layout.systems.get(home)
        // Other systems are drawn smaller while one is open: aim where the planet appears.
        return d && s ? s.position.map((c, i) => d.position.getComponent(i) + (p[i] - c) * d.scale) as [number, number, number] : p
      }
      return <theme.Link key={`${l.from}>${l.to}>${l.kind}`} kind={l.kind} from={at(l.from)} to={at(l.to)} />
    })
}

export function Scene({ theme }: { theme: ThemeScene }) {
  const universe = useStore((s) => s.universe)
  const layout = useStore((s) => s.layout)
  const view = useStore((s) => s.view)
  const [ready, setReady] = useState(false)
  const home = useCallback((el: HTMLDivElement | null) => { if (el) { labels.current = el; setReady(true) } }, [])
  if (!universe || !layout) return null
  return (
    <>
    {ready && <Canvas className="canvas" dpr={[1, 1.75]} camera={{ fov: FOV, near: 0.3, far: 4000 }} gl={{ antialias: false, powerPreference: 'high-performance' }} aria-hidden="true">
      <OrbitClock />
      <CameraRig layout={layout} />
      <theme.Backdrop radius={layout.radius} />
      <Viewer />
      {view.groups.map((g) => {
        const place = layout.systems.get(g.id)
        return place && <GroupNode key={g.id} group={g} layout={place} theme={theme} />
      })}
      <Bodies groups={view.groups} homes={view.homes} layout={layout} theme={theme} />
      <Boundary layout={layout} host={view.host} theme={theme} />
      <Links links={universe.links} layout={layout} theme={theme} />
      <theme.Effects />
    </Canvas>}
    <div ref={home} className="labels" />
    </>
  )
}
