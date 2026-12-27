import { CameraControls, Html } from '@react-three/drei'
import { events, useFrame, useThree, type RootStore } from '@react-three/fiber'
import CameraControlsImpl from 'camera-controls'
import { useEffect, useMemo, useRef, type ComponentProps } from 'react'
import * as THREE from 'three'
import { useHeadset } from '../core/headset.ts'
import { panelSize } from '../core/layout.ts'
import { hash } from '../../shared/rules/random.ts'
import { roomLeft, reducedMotion, relatedTo, useStore } from '../core/store.ts'
import { cutAway } from './edges.ts'
import { LabelSheet, struck, TableRig, type Beam } from './Headset.tsx'
import type { Stand } from './table.ts'
import { lasting, plan, voyage, type View } from './voyage.ts'
import { airAt, minuteOf, usualAir, type Air, type Hours } from '../../shared/rules/daylight.ts'
import { time } from '../../shared/rules/clock.ts'
import { bend, unbend } from '../themes/crt/signal.ts'

/** Home of every HTML label. Html otherwise changes its parent once events connect. */
export const labels = { current: null as unknown as HTMLDivElement }

const spot = new THREE.Vector3()
/** Where something in the scene is seen, in pixels of the window. */
export const onGlass = (el: THREE.Object3D, camera: THREE.Camera, size: { width: number; height: number }) => {
  spot.setFromMatrixPosition(el.matrixWorld).project(camera)
  const [x, y] = bend(spot.x, spot.y)
  return [((x + 1) * size.width) / 2, ((1 - y) * size.height) / 2]
}
/** HTML at a place in the scene, also when the picture is bent by the tube, and in a headset, where the page is not seen. */
export function Label(props: ComponentProps<typeof Html>) {
  const html = useRef<HTMLDivElement>(null), worn = useHeadset((s) => !!s.on)
  return <><Html ref={html} portal={labels} calculatePosition={onGlass} className="label-anchor" {...props} />{worn && <LabelSheet html={html} position={props.position} />}</>
}

/** A finger is less steady than a mouse, and hides what it aims at. */
let finger = false
addEventListener('pointerdown', (e) => { finger = e.pointerType === 'touch' }, { passive: true, capture: true })
/** How far a press may slide, in pixels, and still count as one. An arm in the air trembles most. */
export const slack = () => (useHeadset.getState().on ? 60 : finger ? 16 : 6)

/**
 * Taps on small things that move. What counts is what was nearest when the finger came down, a little way off included:
 * by the time it is lifted, the browser would find something else there, or nothing.
 */
export function useTaps(pick: ((x: number, y: number) => (() => void) | undefined) | undefined) {
  const latest = useRef(pick)
  latest.current = pick
  useEffect(() => {
    const PRESS = 700
    let down: { id: number; x: number; y: number; at: number; act: () => void } | undefined, swallow = 0
    const start = (e: PointerEvent) => {
      const first = e.pointerType === 'touch' && e.isPrimary, on = e.target as Element
      const act = first && (on instanceof HTMLCanvasElement || labels.current?.contains(on)) ? latest.current?.(e.clientX, e.clientY) : undefined
      down = act && { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), act }
      swallow = 0
    }
    const end = (e: PointerEvent) => {
      const d = down
      down = undefined
      if (!d || d.id !== e.pointerId || performance.now() - d.at > PRESS || Math.hypot(e.clientX - d.x, e.clientY - d.y) > slack()) return
      swallow = performance.now() + 500
      d.act()
    }
    const cancel = () => { down = undefined }
    // The click that the browser makes of the same tap comes after, and would choose again.
    const click = (e: MouseEvent) => { if (performance.now() < swallow) { swallow = 0; e.preventDefault(); e.stopPropagation() } }
    addEventListener('pointerdown', start, true); addEventListener('pointerup', end, true); addEventListener('pointercancel', cancel, true); addEventListener('click', click, true)
    return () => { removeEventListener('pointerdown', start, true); removeEventListener('pointerup', end, true); removeEventListener('pointercancel', cancel, true); removeEventListener('click', click, true) }
  }, [])
}

/** Names lie over the scene: a drag, a turn or a zoom that starts on one must still reach it. */
export function passThrough(layer: HTMLElement) {
  const canvas = () => layer.parentElement?.querySelector<HTMLCanvasElement>('.canvas canvas')
  let start = [0, 0], dragged = false
  layer.addEventListener('pointerdown', (e) => {
    start = [e.clientX, e.clientY]
    dragged = false
    canvas()?.dispatchEvent(new PointerEvent('pointerdown', e))
  })
  addEventListener('pointermove', (e) => { if (e.buttons && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > slack()) dragged = true })
  layer.addEventListener('click', (e) => { if (dragged && e.detail) { e.preventDefault(); e.stopPropagation() } }, true)
  layer.addEventListener('contextmenu', (e) => e.preventDefault())
  layer.addEventListener('wheel', (e) => { e.preventDefault(); canvas()?.dispatchEvent(new WheelEvent('wheel', e)) }, { passive: false })
}

/** Pointer events that hit what is seen under the pointer. */
export const pointer = (store: RootStore) => {
  const all = events(store), click = all.handlers!.onClick
  // Fiber lets a click on empty space slide by 2 pixels only. For a finger, a tap within the slack did not slide at all.
  const onClick = (e: Event) => {
    const event = e as MouseEvent
    const { internal } = store.getState(), [x, y] = internal.initialClick
    if ((finger || 'beam' in e) && Math.hypot(event.offsetX - x, event.offsetY - y) < slack()) internal.initialClick = [event.offsetX, event.offsetY]
    click(event)
  }
  return {
    ...all,
    handlers: { ...all.handlers!, onClick },
    filter(all: THREE.Intersection[]) { const hits = all.filter((h) => !cutAway(h.point)); struck.distance = hits[0]?.distance; return useStore.getState().photo === undefined ? hits : [] },
    compute(event: { offsetX: number; offsetY: number }, state: ReturnType<RootStore['getState']>) {
      if ('beam' in event) {
        state.pointer.set(0, 0)
        state.raycaster.ray.copy((event as Beam).beam)
        state.raycaster.camera = state.camera
        return
      }
      state.pointer.set(...unbend((event.offsetX / state.size.width) * 2 - 1, 1 - (event.offsetY / state.size.height) * 2))
      state.raycaster.setFromCamera(state.pointer, state.camera)
    },
  }
}

/** Where cables are plugged in, by `body@board`. */
export const anchors = new Map<string, THREE.Vector3>()
const dummy = new THREE.Object3D()

/** Seconds since the picture was switched on; things arrive in turn. */
export const power = { since: -1 }
export const arrival = (now: number, delay: number, time = 0.7) => {
  if (reducedMotion()) return 1
  const p = THREE.MathUtils.clamp((now - power.since - delay) / time, 0, 1)
  return 1 - (1 - p) ** 3
}

export function Power() {
  const phase = useStore((s) => s.phase)
  const clock = useThree((s) => s.clock)
  useEffect(() => { power.since = phase === 'intro' ? Infinity : clock.elapsedTime + 0.15 }, [phase, clock])
  return null
}

/** A body that serves several machines is only understood with all of them in view. */
export const useWide = () => useStore((s) => {
  const { bodyId } = s.focus
  // A tour stays where the app is, unless it follows the cables.
  if (!bodyId || (s.tour && s.tour.mode !== 'links')) return false
  return new Set([...relatedTo(s.universe, bodyId)].flatMap((id) => s.view.homes.get(id)?.[0] ?? [])).size > 3
})

export interface Framing {
  target: THREE.Vector3
  /** Angle above the horizon. */
  tilt: number
  /** Points that must be inside the free part of the window, relative to the target. */
  points: THREE.Vector3[]
  /** Limits for dragging. */
  reach: THREE.Box3
  /** Dragging up moves along the ground instead of up. */
  ground?: boolean
  /** One is in the middle of it: dragging turns the view, all the way round, and the right button moves it. */
  round?: boolean
  /** The theme turns the view itself, as one that turns the head. */
  free?: boolean
  /** Height that the eye does not pass on its way from one place to the next. */
  lid?: number
  /** And the ground under it, which it keeps above. */
  bed?(x: number, z: number): number
  /** Centre the view on the points instead of the target. */
  centre?: boolean
  /** The world goes on past what is framed, as a sea does. On the table of a headset it ends at the edge. */
  endless?: boolean
  /** In a headset it is as large as in life, and stands on the floor. */
  stand?: Stand
}

const { ACTION } = CameraControlsImpl
const now: View = { target: new THREE.Vector3(), dir: new THREE.Vector3(), d: 1 }
const TOP = 64

/** Frames what is in focus. In a headset the head is the camera, and it is the map that moves. */
export const CameraRig = (props: { frame: Framing; id: string }) => (useHeadset((s) => !!s.on) ? <TableRig {...props} /> : <WindowRig {...props} />)

/** Drag moves the view, right drag or two fingers turn it, the wheel zooms where it points. With `round` it is the other way about. */
function WindowRig({ frame, id }: { frame: Framing; id: string }) {
  const controls = useRef<CameraControls>(null)
  const { width, height } = useThree((s) => s.size)
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const recentre = useStore((s) => s.recentre)
  const placed = useRef(false)
  const shift = useRef({ now: [0, 0] as [number, number], goal: [0, 0] as [number, number] }), room = useStore(roomLeft)
  const flight = useRef<{ way: ReturnType<typeof plan>; seconds: number; land(): void }>(undefined)

  useEffect(() => {
    const c = controls.current
    if (!c) return
    c.mouseButtons.left = frame.free ? ACTION.NONE : frame.round ? ACTION.ROTATE : frame.ground ? ACTION.SCREEN_PAN : ACTION.TRUCK
    c.mouseButtons.right = frame.round ? ACTION.TRUCK : ACTION.ROTATE
    c.mouseButtons.middle = ACTION.ROTATE
    c.touches.one = frame.free ? ACTION.NONE : frame.round ? ACTION.TOUCH_ROTATE : frame.ground ? ACTION.TOUCH_SCREEN_PAN : ACTION.TOUCH_TRUCK
    c.touches.two = frame.round ? ACTION.TOUCH_DOLLY_TRUCK : ACTION.TOUCH_DOLLY_ROTATE
    c.dollyToCursor = true
  }, [frame.ground, frame.round, frame.free])

  useEffect(() => {
    const c = controls.current
    if (!c) return
    const { tilt, reach } = frame, target = frame.target.clone(), points = frame.points.map((p) => p.clone())
    const panel = panelSize(width, height)
    const tan = Math.tan((camera.fov * Math.PI) / 360), tanX = (tan * width) / height
    const freeX = (width - panel.x) / width, freeY = (height - panel.y - TOP) / height
    const dir = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt)), right = new THREE.Vector3(1, 0, 0), up = new THREE.Vector3().crossVectors(dir, right)
    // The closest distance from which every point is in view.
    const distance = () => points.reduce((d, p) => {
      const depth = p.dot(dir)
      return Math.max(d, Math.abs(p.dot(right)) / (tanX * freeX * 0.95) + depth, Math.abs(p.dot(up)) / (tan * freeY * 0.93) + depth)
    }, 4)
    let d = distance()
    // What is near looks larger, so the middle on screen is found step by step.
    for (let i = 0; frame.centre && i < 8; i++) {
      const middle = (axis: THREE.Vector3) => { const at = points.map((p) => p.dot(axis) / (d - p.dot(dir))); return ((Math.min(...at) + Math.max(...at)) / 2) * d }
      const move = new THREE.Vector3(middle(right), 0, -middle(up) / Math.sin(tilt))
      target.add(move)
      points.forEach((p) => p.sub(move))
      d = distance()
    }
    const land = () => {
      flight.current = undefined
      voyage.p = 1
      c.smoothTime = 0.5
      c.setBoundary(frame.free ? undefined : reach)
      c.minDistance = Math.min(8, d * 0.5)
      c.maxDistance = Math.max(160, d * 1.7)
      if (useStore.getState().moving) useStore.setState({ moving: false })
    }
    const here = c.getTarget(new THREE.Vector3(), false), eye = c.getPosition(new THREE.Vector3(), false).sub(here)
    const a: View = { target: here, d: eye.length(), dir: eye.normalize() }, way = plan(a, { target, dir, d })
    if (!placed.current || reducedMotion() || way.length < 0.02) {
      void c.setLookAt(target.x + dir.x * d, target.y + dir.y * d, target.z + dir.z * d, target.x, target.y, target.z, false)
      land()
    } else {
      // No limits on the way: it leads outside of them.
      c.setBoundary()
      c.minDistance = 0.1
      c.maxDistance = Infinity
      voyage.p = 0
      flight.current = { way, seconds: lasting(way.length, !!useStore.getState().tour), land }
      if (!useStore.getState().moving && here.distanceTo(target) > 3) useStore.setState({ moving: true })
    }
    // Centres the picture in the free part of the window without skewing it.
    shift.current.goal = [-panel.x / 2, (panel.y - TOP) / 2]
    if (!placed.current || reducedMotion()) shift.current.now = [...shift.current.goal]
    camera.setViewOffset(width, height, ...shift.current.now, width, height)
    placed.current = true
    // `id` stands for the frame: the same place drawn again must not move the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, recentre, width, height, camera, room])
  // The free part of the window changes when the panel goes: the picture slides over.
  useFrame((_, dt) => {
    const { now, goal } = shift.current
    if (now[0] === goal[0] && now[1] === goal[1]) return
    const k = 1 - Math.exp(-4 * Math.min(dt, 0.05))
    shift.current.now = [0, 1].map((i) => (Math.abs(goal[i] - now[i]) < 0.2 ? goal[i] : now[i] + (goal[i] - now[i]) * k)) as [number, number]
    camera.setViewOffset(width, height, ...shift.current.now, width, height)
  })
  useFrame((_, dt) => {
    const c = controls.current, f = flight.current
    if (!c || !f) return
    // A slow frame delays the flight; it does not make it jump.
    voyage.p = Math.min(1, voyage.p + Math.min(dt, 1 / 24) / f.seconds)
    const { target: t, dir, d } = f.way.at(voyage.p, now)
    const x = t.x + dir.x * d, z = t.z + dir.z * d
    void c.setLookAt(x, Math.min(Math.max(t.y + dir.y * d, frame.bed?.(x, z) ?? -Infinity), frame.lid ?? Infinity), z, t.x, t.y, t.z, false)
    if (voyage.p >= 1) f.land()
  }, -2)
  // Whoever takes the camera has it.
  useEffect(() => {
    const c = controls.current, take = () => flight.current?.land()
    c?.addEventListener('controlstart', take)
    c?.addEventListener('control', take)
    return () => { c?.removeEventListener('controlstart', take); c?.removeEventListener('control', take); take() }
  }, [])
  return <CameraControls ref={controls} makeDefault minPolarAngle={0.1} maxPolarAngle={1.45} minAzimuthAngle={frame.round ? -Infinity : -1.2} maxAzimuthAngle={frame.round ? Infinity : 1.2} azimuthRotateSpeed={frame.round ? 0.6 : 1} polarRotateSpeed={frame.round ? 0.6 : 1} draggingSmoothTime={0.08} dollySpeed={0.6} />
}

/** From the selected block to what it needs, with traffic running along it. */
function Cable({ from, to, color, packets: n }: { from: string; to: string; color: string; packets: number }) {
  const packets = useRef<THREE.InstancedMesh>(null)
  const line = useMemo(() => new THREE.Line(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(41 * 3), 3)),
    new THREE.LineBasicMaterial({ color: color, toneMapped: false, transparent: true, opacity: 0.8 }),
  ), [color])
  useEffect(() => () => { line.geometry.dispose(); line.material.dispose() }, [line])
  const curve = useMemo(() => new THREE.CubicBezierCurve3(), [])
  useFrame(({ clock, camera }) => {
    const a = anchors.get(from), b = anchors.get(to)
    line.visible = !!a && !!b
    if (packets.current) packets.current.visible = line.visible
    if (!a || !b) return
    const rise = 2 + a.distanceTo(b) * 0.22
    curve.v0.copy(a); curve.v3.copy(b)
    curve.v1.copy(a).setY(a.y + rise); curve.v2.copy(b).setY(b.y + rise)
    const p = line.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i <= 40; i++) { curve.getPoint(i / 40, dummy.position); p.setXYZ(i, dummy.position.x, dummy.position.y, dummy.position.z) }
    p.needsUpdate = true
    for (let i = 0; i < n; i++) {
      curve.getPoint(((reducedMotion() ? 0 : clock.elapsedTime * 0.28) + i / n + (hash(to) % 100) / 100) % 1, dummy.position)
      dummy.scale.setScalar(Math.min(1, camera.position.distanceTo(dummy.position) / 60))
      dummy.updateMatrix()
      packets.current?.setMatrixAt(i, dummy.matrix)
    }
    if (packets.current) packets.current.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <primitive object={line} frustumCulled={false} />
      <instancedMesh key={n} ref={packets} args={[undefined, undefined, n]} frustumCulled={false}><boxGeometry args={[0.15, 0.15, 0.15]} /><meshBasicMaterial color={color} toneMapped={false} /></instancedMesh>
    </>
  )
}

/** Dependencies of the selected body, and its copies on other nodes. */
export function Cables({ color }: { color: string }) {
  const { boardId, bodyId } = useStore((s) => s.focus)
  const links = useStore((s) => s.universe!.links)
  const homes = useStore((s) => s.view.homes)
  if (!bodyId || !boardId) return null
  const from = `${bodyId}@${boardId}`
  const ends = new Set((homes.get(bodyId) ?? []).filter((b) => b !== boardId).map((b) => `${bodyId}@${b}`))
  for (const l of links) {
    if (l.kind === 'runs-on') continue
    const other = l.from === bodyId ? l.to : l.to === bodyId ? l.from : undefined
    const home = other && homes.get(other)
    if (home) ends.add(`${other}@${home.includes(boardId) ? boardId : home[0]}`)
  }
  return [...ends].slice(0, 40).map((to) => <Cable key={to} from={from} to={to} color={color} packets={ends.size > 8 ? 2 : 5} />)
}

/** The light of the hour on screen, also while looking back. Every new reading looks at the clock. */
export function useAir<H extends Hours | undefined>(hours: H): H extends Hours ? Air : undefined {
  const minute = useStore((s) => (hours && s.daylight ? minuteOf(time()) : -1))
  return useMemo(() => hours && (minute < 0 ? usualAir(hours) : airAt(hours, minute)), [hours, minute]) as H extends Hours ? Air : undefined
}
