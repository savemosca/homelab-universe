import { useFrame, useThree, type RootState } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { drawn } from '../core/drawn.ts'
import { time } from '../../shared/rules/clock.ts'
import { stage, takeOff, useHeadset } from '../core/headset.ts'
import { reducedMotion, useStore } from '../core/store.ts'
import type { Place } from '../themes/types.ts'
import { Case, Console } from './console.ts'
import { cutAway } from './edges.ts'
import { Mirror } from './mirror.ts'
import type { Framing } from './shared.tsx'
import { around, carry, from, layRoom, setTable, yawOf, type Head, type Table } from './table.ts'
import { lasting, plan, voyage, type View } from './voyage.ts'

/** A press by a ray from the room, in the terms of a mouse. */
export type Beam = PointerEvent & { beam: THREE.Ray }

/**
 * Three takes the size of a sprite from the model alone, and forgets a view with a scale of its own, as in a room laid over
 * the map. On a window nothing changes: there the view has none.
 */
THREE.ShaderLib.sprite.vertexShader = THREE.ShaderLib.sprite.vertexShader.replace('length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz )', 'length( modelViewMatrix[ 0 ].xyz ), length( modelViewMatrix[ 1 ].xyz )')

/** The room of whoever wears the headset, in metres, laid over the map. */
const room = new THREE.Group()
const mirrors = new Set<Mirror>()
/** What should be on the table. The scene says it, whether or not a headset is worn. */
let wish: { frame: Framing; again: boolean } | undefined

/** The part of the camera in a headset: it brings what is in focus to the table, and leaves the head alone. */
export function TableRig({ frame, id }: { frame: Framing; id: string }) {
  const recentre = useStore((s) => s.recentre), recall = useHeadset((s) => s.recall), last = useRef({ id: '', recall })
  useEffect(() => {
    const again = last.current.recall !== recall
    // To choose an app on the same machine leaves the map as the viewer has put it.
    if (last.current.id === id && !again) { if (!wish && voyage.p >= 1 && useStore.getState().moving) useStore.setState({ moving: false }); return }
    wish = { frame, again }
    last.current = { id, recall }
    // `id` stands for the frame, as in CameraRig.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, recentre, recall])
  return null
}

/** Radians that a pixel of a name takes: a line of 16 is a little over one degree. */
const PIXEL = 0.0014
const spot = new THREE.Vector3(), headAt = new THREE.Vector3(), headTurn = new THREE.Quaternion(), aside = new THREE.Vector3()

/** The sheet with an HTML label. It turns to the viewer, and looks as large from any distance. */
export function LabelSheet({ html, position }: { html: RefObject<HTMLDivElement | null>; position?: unknown }) {
  const anchor = useRef<THREE.Group>(null)
  const mirror = useMemo(() => new Mirror(50), [])
  useEffect(() => { room.add(mirror.mesh); mirrors.add(mirror); return () => { mirrors.delete(mirror); mirror.dispose() } }, [mirror])
  useFrame(() => {
    const el = html.current?.firstElementChild as HTMLElement | null | undefined
    mirror.show(el ?? undefined)
    if (!el || !anchor.current || !mirror.width) return
    room.worldToLocal(anchor.current.getWorldPosition(spot))
    // What it names is past the edge of the console.
    if (cutAway(anchor.current.getWorldPosition(aside))) { mirror.mesh.scale.setScalar(0); return }
    const far = spot.distanceTo(headAt), k = far * PIXEL, { mesh } = mirror
    // The styles say which side of the place the label is on.
    aside.set(mirror.offset.x * k, -mirror.offset.y * k, 0).applyQuaternion(headTurn)
    mesh.position.copy(spot).add(aside)
    mesh.quaternion.copy(headTurn)
    mesh.scale.set(mirror.width * k, mirror.height * k, 1)
  }, -1)
  return <group ref={anchor} position={position as [number, number, number]} />
}

const WORN = '.ui > .worn', KEYS = '.ui > .keys'
/** Parts of the page round the viewer: where, in degrees to the left, metres up and away, and which edge stays put. */
const SHEETS = [
  { find: '.ui > .panel', left: 40, up: 0.36, far: 1.2, hang: -0.5, size: 0.0013, order: 100 },
  { find: '.ui > .top > .tools', left: 40, up: 0.4, far: 1.2, hang: 0.5, size: 0.0012, order: 100 },
  { find: '.ui > .top > .path', left: 40, up: 0.485, far: 1.2, hang: 0.5, size: 0.0012, order: 100 },
  { find: '.ui > .notices', left: -40, up: 0.3, far: 1.3, hang: -0.5, size: 0.0013, order: 100 },
  // At the height of the eyes, over the map and not before it.
  { find: WORN, left: 0, up: 0.2, far: 1.3, hang: 0, size: 0.0013, order: 100 },
  { find: '.ui > .past, .ui > .tour', left: 0, up: 0.07, far: 1.3, hang: 0, size: 0.0013, order: 100 },
  { find: '.ui > .caption', left: 0, up: 0.38, far: 1.5, hang: 0, size: 0.0014, order: 100 },
  { find: 'dialog.sheet[open]', left: 0, up: 0, far: 1, hang: 0, size: 0.0011, order: 120 },
  { find: KEYS, left: 0, up: -0.55, far: 0.8, hang: 0, size: 0.0011, order: 130 },
]
const MODAL = 120

/** Something that points: a controller, a hand, a gaze or a tap on a phone. */
interface Hand {
  source: XRInputSource
  ray: THREE.Ray
  /** Where it holds things, in metres. */
  grip: THREE.Vector3
  body: THREE.Group
  /** Holds the table. */
  holds: boolean
  /** Under way since the trigger went down. */
  press?: { mirror?: Mirror; el?: HTMLElement; uv: THREE.Vector2; grip: THREE.Vector3; look: THREE.Quaternion; moved: boolean; down: boolean }
}

const line = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -0.04), new THREE.Vector3(0, 0, -1)])
/** Seen on a dark sky and on white paper alike. */
const accent = () => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#ffffff'
const handle = new THREE.CapsuleGeometry(0.014, 0.08, 4, 10).rotateX(Math.PI / 2)
const mouse = (type: string, id: number, [x, y]: [number, number], buttons: number) =>
  Object.defineProperties(new PointerEvent(type, { pointerId: id, pointerType: 'mouse', button: 0, buttons, clientX: x, clientY: y }), { offsetX: { value: x, enumerable: true }, offsetY: { value: y, enumerable: true } })
const POINTER = 7001

/**
 * For points of light whose size is given in pixels of the window: how many there are to one of those. A headset sees much
 * wider than the window, so what covers the same part of a planet is fewer pixels.
 */
export function dotScale(gl: THREE.WebGLRenderer) {
  const eye = gl.xr.isPresenting ? gl.xr.getCamera().cameras[0] : undefined
  // Pixels to a radian, here and on a window 900 high with a lens of 26 degrees.
  return eye?.viewport ? (eye.projectionMatrix.elements[5] * eye.viewport.height) / 2 / 1949 : gl.getPixelRatio() * drawn.scale
}

/** How far the scene is along the last ray, in units of the map. The events of the scene say it, see `pointer` in shared.tsx. */
export const struck: { distance?: number } = {}

/** Everything that only exists while a headset is worn. */
class Worn {
  private hands = new Map<XRInputSource, Hand>()
  private active?: Hand
  private sheets = SHEETS.map((s) => ({ ...s, mirror: new Mirror(s.order, true) }))
  private eye = new THREE.PerspectiveCamera()
  private dot = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: accent(), depthTest: false, transparent: true, toneMapped: false }))
  private caster = new THREE.Raycaster()
  private seat?: Head
  private table?: Table
  /** The size at which the thing in focus was put down: hands stretch it within reason. */
  private size = 1
  /** What the viewer has moved, kept from one place to the next. */
  private moved = { at: new THREE.Vector3(), turn: 0 }
  private flight?: { way: ReturnType<typeof plan>; seconds: number; at: [THREE.Vector3, THREE.Vector3]; turn: [number, number]; tip: [THREE.Quaternion, THREE.Quaternion] }
  private held: { hands: Hand[]; at: THREE.Vector3[] } = { hands: [], at: [] }
  private aimed = { at: 0, dir: new THREE.Vector3(), on: undefined as Mirror | undefined, far: undefined as number | undefined }
  private searched = 0
  /** What the map was last framed by. */
  private frame?: Framing
  private console?: Console
  /** How high the floor is, for headsets that know. */
  private floor?: number
  private ground?: XRReferenceSpace
  private cases: Case[] = []
  private stop: () => void
  private get: () => RootState
  private session: XRSession
  private home?: Place

  constructor(get: () => RootState, session: XRSession, home?: Place) {
    this.get = get
    this.home = home
    this.session = session
    room.add(this.eye, this.dot, ...this.sheets.map((s) => s.mirror.mesh))
    get().scene.add(room)
    for (const s of this.sheets) mirrors.add(s.mirror)
    this.dot.renderOrder = 200
    // In metres, whatever the size of the map: from a hand before the eyes to the sky.
    this.eye.near = 0.05; this.eye.far = 4000; this.eye.layers.mask = get().camera.layers.mask
    const on = (name: string, act: (hand: Hand) => void) => {
      const heard = (e: Event) => {
        const { inputSource, frame } = e as XRInputSourceEvent, hand = this.handOf(inputSource)
        // Some devices exist only while they are pressed: their place comes with the event.
        this.place(hand, frame)
        act(hand)
      }
      session.addEventListener(name, heard)
      return () => session.removeEventListener(name, heard)
    }
    const off = [
      on('selectstart', (h) => { this.active = h; this.aim(h, true); this.press(h) }),
      on('select', (h) => this.release(h, h.body.visible)),
      on('selectend', (h) => this.release(h, false)),
      on('squeezestart', (h) => { h.holds = true }),
      on('squeezeend', (h) => { h.holds = false }),
    ]
    this.stop = () => off.forEach((f) => f())
    void session.requestReferenceSpace('local-floor').then((s) => { this.ground = s }, () => {})
  }

  private handOf(source: XRInputSource) {
    let hand = this.hands.get(source)
    if (!hand) {
      const body = new THREE.Group(), tracked = source.targetRayMode === 'tracked-pointer'
      if (tracked) body.add(new THREE.Line(line, new THREE.LineBasicMaterial({ color: accent(), transparent: true, opacity: 0.7, toneMapped: false })))
      // The same plain handle for every make: models of real ones would come from another server.
      if (tracked && !source.hand) body.add(new THREE.Mesh(handle, new THREE.MeshBasicMaterial({ color: '#8d97a8', toneMapped: false })))
      room.add(body)
      hand = { source, ray: new THREE.Ray(), grip: new THREE.Vector3(), body, holds: false }
      this.hands.set(source, hand)
    }
    return hand
  }
  private drop(hand: Hand) {
    this.release(hand, false)
    hand.body.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Line) (o.material as THREE.Material).dispose() })
    hand.body.removeFromParent()
    this.hands.delete(hand.source)
    if (this.active === hand) this.active = undefined
  }
  /** Reads where a hand is. */
  private place(hand: Hand, frame: XRFrame) {
    const space = this.get().gl.xr.getReferenceSpace()
    const ray = space && frame.getPose(hand.source.targetRaySpace, space)
    hand.body.visible = !!ray
    if (!ray) return false
    const { position: p, orientation: o } = ray.transform
    hand.body.position.set(p.x, p.y, p.z); hand.body.quaternion.set(o.x, o.y, o.z, o.w)
    hand.ray.origin.copy(hand.body.position); hand.ray.direction.set(0, 0, -1).applyQuaternion(hand.body.quaternion)
    const grip = hand.source.gripSpace && frame.getPose(hand.source.gripSpace, space)
    if (grip) hand.grip.set(grip.transform.position.x, grip.transform.position.y, grip.transform.position.z)
    // Without a hand, as with a tap on a phone, it is the point aimed at that moves.
    else hand.grip.copy(hand.ray.origin).addScaledVector(hand.ray.direction, 1)
    return true
  }

  /** Where a direction would be on the window: whatever is dragged in the scene counts in its pixels. */
  private onWindow(hand: Hand): [number, number] {
    const { size, camera } = this.get(), look = hand.press?.look ?? headTurn
    const d = aside.copy(hand.ray.direction).applyQuaternion(turned.copy(look).invert()), k = size.height / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)) / Math.max(0.1, -d.z)
    return [size.width / 2 + d.x * k, size.height / 2 - d.y * k]
  }
  private send(name: 'onPointerMove' | 'onPointerDown' | 'onPointerUp' | 'onClick', hand: Hand, buttons = 0) {
    const e = mouse(name.slice(2).toLowerCase(), POINTER, this.onWindow(hand), buttons) as Beam
    e.beam = hand.ray.clone().applyMatrix4(room.matrixWorld)
    e.beam.direction.normalize()
    this.get().events.handlers?.[name](e)
  }

  /** Finds what the ray is on: first the sheets, that lie over all else as on the page, then the map. */
  private aim(hand: Hand, now = false) {
    const { caster } = this, { events, internal } = this.get()
    caster.ray.copy(hand.ray).applyMatrix4(room.matrixWorld)
    caster.ray.direction.normalize()
    let best: { mirror: Mirror; hit: THREE.Intersection } | undefined
    const modal = this.sheets.some((s) => s.order === MODAL && s.mirror.mesh.visible)
    for (const mirror of mirrors) {
      const { mesh } = mirror, order = mesh.renderOrder
      if (!mesh.visible || (modal && order < MODAL) || (best && order < best.mirror.mesh.renderOrder)) continue
      const hit = caster.intersectObject(mesh, false)[0]
      if (hit && (!best || order > best.mirror.mesh.renderOrder || hit.distance < best.hit.distance)) best = { mirror, hit }
    }
    // Names are only in the way where they can be pressed.
    if (best && best.mirror.mesh.renderOrder < 100 && !best.mirror.at(best.hit.uv!)) best = undefined
    for (const mirror of mirrors) mirror.hover(best?.mirror === mirror ? mirror.at(best.hit.uv!) : undefined)
    let distance = best && best.hit.distance / room.scale.x
    if (best || modal) {
      if (this.aimed.on === undefined) events.handlers?.onPointerLeave({} as PointerEvent)
      // Or the scene would go on asking what lies behind the sheet.
      internal.lastEvent.current = null
      this.aimed.at = 0
    } else {
      // Rays through all the land of a planet are dear: some twenty a second are enough.
      const at = performance.now()
      if (now || at - this.aimed.at > 50) { this.aimed.at = at; this.send('onPointerMove', hand); this.aimed.far = struck.distance }
      if (this.aimed.far !== undefined) distance = this.aimed.far / room.scale.x
    }
    this.aimed.on = best?.mirror
    // Whoever moves is there: the page counts on it to show its controls, and planets to wait.
    if (this.aimed.dir.angleTo(hand.ray.direction) > 0.012) { this.aimed.dir.copy(hand.ray.direction); dispatchEvent(mouse('pointermove', POINTER, this.onWindow(hand), hand.press ? 1 : 0)) }
    // On the thing itself: anywhere else the two eyes would see two of them. On nothing, none.
    this.dot.visible = distance !== undefined && hand.source.targetRayMode !== 'screen'
    distance ??= 1.5
    this.dot.position.copy(hand.ray.origin).addScaledVector(hand.ray.direction, distance)
    this.dot.scale.setScalar(this.dot.position.distanceTo(headAt) * 0.004)
    for (const h of this.hands.values()) h.body.children[0]?.scale.set(1, 1, h === hand ? distance : 0.15)
    return best
  }

  /** Nobody points at anything. */
  private pointAway() {
    const { events, internal } = this.get()
    this.dot.visible = false
    this.aimed.on = undefined
    for (const mirror of mirrors) mirror.hover(undefined)
    internal.lastEvent.current = null
    events.handlers?.onPointerLeave({} as PointerEvent)
  }

  /** Whoever takes hold of the scene wants to look around: a tour waits. */
  private take() {
    const { tour, pauseTour } = useStore.getState()
    if (tour && !tour.paused) pauseTour(true)
  }

  private press(hand: Hand) {
    const best = this.aim(hand, true)
    const uv = best?.hit.uv?.clone() ?? new THREE.Vector2()
    hand.press = { mirror: best?.mirror, el: best?.mirror.at(uv), uv, grip: hand.grip.clone(), look: headTurn.clone(), moved: false, down: !best && !this.modal() }
    if (hand.press.down) { this.take(); this.send('onPointerDown', hand, 1) }
  }
  private modal() { return this.sheets.some((s) => s.order === MODAL && s.mirror.mesh.visible) }

  private drag(hand: Hand) {
    const { press } = hand
    if (!press) return
    if (press.mirror) {
      this.caster.ray.copy(hand.ray).applyMatrix4(room.matrixWorld)
      const uv = this.caster.intersectObject(press.mirror.mesh, false)[0]?.uv
      if (!uv) return
      if (press.el instanceof HTMLInputElement && press.el.type === 'range') { press.moved = true; press.mirror.slide(press.el, uv); return }
      const by = (uv.y - press.uv.y) * press.mirror.height
      if (press.moved || Math.abs(by) > 24) { press.moved = true; press.mirror.scroll(by); press.uv.copy(uv) }
    // Without a grip, a pinch that travels takes the table. Bare hands may list buttons too, that nobody can press.
    } else if (press.down && (hand.source.hand || !hand.source.gamepad?.buttons[1]) && !press.moved && press.grip.distanceTo(hand.grip) > 0.05) { press.moved = hand.holds = true; this.lift(hand) }
  }
  /** The press is over for the scene. */
  private lift(hand: Hand) {
    const { press } = hand
    if (!press?.down) return
    press.down = false
    this.send('onPointerUp', hand)
    dispatchEvent(mouse('pointerup', POINTER, this.onWindow(hand), 0))
  }
  private release(hand: Hand, meant: boolean) {
    const { press } = hand
    if (!press) return
    const click = meant && !press.moved, onScene = press.down
    press.mirror?.letGo()
    this.lift(hand)
    if (press.moved && !press.mirror) hand.holds = false
    if (click && onScene) this.send('onClick', hand)
    if (click && press.el?.isConnected) {
      if (press.el instanceof HTMLInputElement || press.el instanceof HTMLTextAreaElement) press.el.focus()
      else press.el.click()
    }
    hand.press = undefined
  }

  /** Sticks and pads: up and down for size, left and right to turn; over a list, up and down roll it. */
  private stick(hand: Hand, dt: number) {
    const pad = hand.source.gamepad, { table } = this
    if (!pad || !table) return
    let [x = 0, y = 0] = pad.axes.slice(2, 4)
    // A thumb that rests on a pad says nothing until it presses.
    if (!x && !y && pad.buttons[2]?.pressed) [x = 0, y = 0] = pad.axes
    const strong = (n: number) => (Math.abs(n) < 0.25 ? 0 : (n - Math.sign(n) * 0.25) / 0.75)
    if (Math.abs(x) > Math.abs(y)) y = 0; else x = 0
    x = strong(x); y = strong(y)
    if (!x && !y) return
    if (hand === this.active && this.aimed.on && this.aimed.on.mesh.renderOrder >= 100) { this.aimed.on.scroll(y * dt * 900); return }
    if (this.fast) return
    this.take()
    this.settle()
    table.size = THREE.MathUtils.clamp(table.size * Math.exp(y * dt * 0.7), ...this.limits())
    table.turn -= x * dt * 0.8
    this.moved.turn -= x * dt * 0.8
  }
  /** How far the floor is below the eyes. Not every headset knows, and some have it wrong. */
  private get down() { return THREE.MathUtils.clamp(this.floor === undefined || !this.seat ? 1.4 : this.seat.at.y - this.floor, 1.05, 2.1) }
  /** A house does not follow a hand. In a real room one puts the thing where there is a table for it. */
  private get fast() { return !!this.frame?.stand && useHeadset.getState().on === 'vr' }
  private limits(): [number, number] { return [this.size / 6, this.size * 3] }

  private holding() {
    const { table, held } = this, hands = [...this.hands.values()].filter((h) => h.holds && h.body.visible).slice(0, 2)
    if (!table || this.fast) return
    if (hands.length && hands.length === held.hands.length && hands.every((h, i) => h === held.hands[i])) {
      const at = table.at.clone(), { turn } = table
      carry(table, held.at, hands.map((h) => h.grip), this.limits())
      this.moved.at.add(table.at).sub(at); this.moved.turn += table.turn - turn
    } else if (hands.length) { this.take(); this.settle() }
    this.held = { hands, at: hands.map((h) => h.grip.clone()) }
  }

  /** Whoever takes the table has it: a flight ends where it is. */
  private settle() {
    if (!this.flight) return
    this.flight = undefined
    voyage.p = 1
    if (useStore.getState().moving) useStore.setState({ moving: false })
  }

  private bring(head: Head) {
    if (!wish) return
    const { frame, again } = wish
    wish = undefined
    // What was moved in one place means nothing in another.
    if (!frame.stand !== !this.frame?.stand) { this.moved.at.set(0, 0, 0); this.moved.turn = 0 }
    this.frame = frame
    if (!this.seat || again) { this.seat = { at: head.at.clone(), yaw: head.yaw }; this.moved.at.set(0, 0, 0); this.moved.turn = 0; this.sit() }
    const goal = setTable(this.seat, frame, !!this.console, this.down), was = this.table
    this.size = goal.size
    goal.at.add(this.moved.at); goal.turn += this.moved.turn
    const view = (t: Table): View => ({ target: t.target.clone(), dir: new THREE.Vector3(0, 0, 1), d: t.size * 1.3 })
    const way = was && plan(view(was), view(goal))
    this.flight = undefined
    if (!was || !way || reducedMotion() || way.length < 0.02) {
      this.table = goal
      voyage.p = 1
      if (useStore.getState().moving) useStore.setState({ moving: false })
      return
    }
    voyage.p = 0
    this.flight = { way, seconds: Math.min(lasting(way.length, false), useStore.getState().tour ? 2 : 1.2), tip: [was.tip.clone(), goal.tip], at: [was.at.clone(), goal.at], turn: [was.turn, was.turn + around(goal.turn - was.turn)] }
  }
  private fly(dt: number) {
    const { flight: f, table } = this
    if (!f || !table) return
    voyage.p = Math.min(1, voyage.p + Math.min(dt, 1 / 24) / f.seconds)
    const k = THREE.MathUtils.smootherstep(voyage.p, 0, 1), { target, d } = f.way.at(voyage.p, now)
    table.target.copy(target); table.size = d / 1.3
    table.at.lerpVectors(...f.at, k)
    table.turn = THREE.MathUtils.lerp(...f.turn, k)
    table.tip.slerpQuaternions(...f.tip, k)
    if (voyage.p >= 1) this.settle()
  }

  /** Puts the console there or takes it away, round the same map. */
  private furnish(on: boolean) {
    if (on === !!this.console) return
    document.documentElement.toggleAttribute('data-console', on)
    this.get().gl.localClippingEnabled = on
    if (on) {
      const c = (this.console = new Console(this.home!))
      room.add(c.group)
      for (const k of c.keys) mirrors.add(k.label)
      this.cases = this.sheets.map((s) => new Case(s.order, this.home?.frames))
      room.add(...this.cases.map((c) => c.mesh))
    } else this.clear()
    for (const { mirror } of this.sheets) { mirror.lined = on; mirror.redraw() }
    this.searched = 0
    this.moved.at.set(0, 0, 0); this.moved.turn = 0
    if (this.seat) this.sit()
    if (this.frame) wish ??= { frame: this.frame, again: false }
  }
  private clear() {
    for (const k of this.console?.keys ?? []) mirrors.delete(k.label)
    this.console?.dispose()
    this.console = undefined
    for (const c of this.cases) c.dispose()
    this.cases = []
  }

  /** Hangs the sheets round the seat. */
  private sit() {
    this.console?.lay(this.seat!, this.down, useHeadset.getState().on === 'vr')
    for (const { mirror: { mesh }, left, up, far } of this.sheets) {
      const a = (left * Math.PI) / 180, seat = this.seat!
      mesh.position.copy(from({ at: seat.at, yaw: seat.yaw + a }, 0, up, -far))
      mesh.quaternion.setFromEuler(new THREE.Euler(Math.abs(up) > 0.5 ? Math.atan2(up, far) : 0, seat.yaw + a, 0, 'YXZ'))
    }
  }
  private look() {
    const at = performance.now()
    if (at - this.searched > 150) { this.searched = at; for (const s of this.sheets) s.mirror.show(this.console && s.find === WORN ? undefined : document.querySelector<HTMLElement>(s.find) ?? undefined) }
    for (const { mirror, size, hang, up } of this.sheets) {
      mirror.mesh.scale.set(Math.max(1, mirror.width) * size, Math.max(1, mirror.height) * size, 1)
      if (this.seat && hang) mirror.mesh.position.y = this.seat.at.y + up + hang * mirror.height * size
    }
    this.cases.forEach((c, i) => c.round(this.sheets[i].mirror.mesh))
    // Drawing a sheet takes a moment, and a late picture is felt: one or two at a time.
    let left = 2
    for (const m of mirrors) if (left && m.refresh()) { left--; mirrors.delete(m); mirrors.add(m) }
  }

  /** Once for each picture, before anything else moves. */
  before(dt: number, frame?: XRFrame) {
    const { gl, camera } = this.get(), space = gl.xr.getReferenceSpace(), viewer = gl.xr.isPresenting && space && frame?.getViewerPose(space)
    if (!viewer || !frame) return
    const { position: p, orientation: o } = viewer.transform
    headAt.set(p.x, p.y, p.z); headTurn.set(o.x, o.y, o.z, o.w)
    const sources = new Set(this.session.inputSources)
    for (const hand of [...this.hands.values()]) if (!sources.has(hand.source)) this.drop(hand)
    for (const source of sources) this.place(this.handOf(source), frame)
    const under = this.ground && this.floor === undefined && frame.getPose(this.ground, space)
    if (under) { this.floor = under.transform.position.y; if (this.seat) this.sit(); if (this.frame?.stand) wish ??= { frame: this.frame, again: false } }
    this.furnish(useStore.getState().placed && !!this.home?.hall)
    this.bring({ at: headAt, yaw: yawOf(headTurn) })
    this.fly(dt)
    if (!this.table) return
    // One out of sight of the headset does nothing until it is back.
    for (const hand of this.hands.values()) if (hand.body.visible) { this.drag(hand); this.stick(hand, dt) }
    this.holding()
    layRoom(room, this.table)
    this.console?.trim(this.get().scene, room, this.frame?.endless)
    // The eyes are in the room. The camera of the scene goes where the head is, so all that follows it need not know.
    gl.xr.updateCamera(this.eye)
    this.eye.matrixWorld.decompose(camera.position, camera.quaternion, aside)
    camera.projectionMatrix.copy(this.eye.projectionMatrix); camera.projectionMatrixInverse.copy(this.eye.projectionMatrixInverse)
    camera.updateMatrixWorld(true)
    const { bodies, connection, past, impact, universe } = useStore.getState()
    this.console?.update(dt, this.active?.press?.mirror, !!this.sheets.find((s) => s.find === KEYS)?.mirror.mesh.visible, { bodies, title: universe?.title ?? '', live: connection === 'open' && !past && !impact, at: time() })
    this.look()
    if (!this.active?.body.visible || !this.hands.has(this.active.source)) this.active = [...this.hands.values()].find((h) => h.body.visible)
    if (this.active && !this.active.press?.mirror) this.aim(this.active)
    if (!this.active && this.dot.visible) this.pointAway()
  }
  render() {
    const { gl, scene, camera } = this.get()
    // Set by the glow, which has gone: the colours stay as they are on the window.
    gl.autoClear = true
    gl.toneMapping = THREE.NoToneMapping
    gl.render(scene, gl.xr.isPresenting && this.table ? this.eye : camera)
  }

  dispose() {
    this.stop()
    this.clear()
    document.documentElement.removeAttribute('data-console')
    this.get().gl.localClippingEnabled = false
    for (const hand of [...this.hands.values()]) this.drop(hand)
    for (const { mirror } of this.sheets) { mirrors.delete(mirror); mirror.dispose() }
    this.dot.geometry.dispose(); this.dot.material.dispose()
    room.remove(this.eye, this.dot)
    room.removeFromParent()
    this.settle()
  }
}
const turned = new THREE.Quaternion()
const now: View = { target: new THREE.Vector3(), dir: new THREE.Vector3(), d: 1 }

function Wearing({ session, place }: { session: XRSession; place?: Place }) {
  const get = useThree((s) => s.get), worn = useRef<Worn>(undefined)
  useEffect(() => {
    const { gl } = get(), tone = gl.toneMapping
    const w = (worn.current = new Worn(get, session, place))
    document.documentElement.setAttribute('data-headset', '')
    return () => { worn.current = undefined; w.dispose(); gl.toneMapping = tone; document.documentElement.removeAttribute('data-headset') }
  }, [get, session, place])
  useFrame((_, dt, frame) => worn.current?.before(dt, frame as XRFrame | undefined), -4)
  useFrame(() => worn.current?.render(), 1)
  return null
}

/** Lets the page find the renderer, and draws for two eyes while a headset is worn. */
export function Headset({ place }: { place?: Place }) {
  const gl = useThree((s) => s.gl), session = useHeadset((s) => s.session), intro = useStore((s) => s.phase === 'intro')
  useEffect(() => {
    stage.gl = gl
    return () => { if (stage.gl === gl) stage.gl = undefined; takeOff() }
  }, [gl])
  // The intro is a film for a window.
  useEffect(() => { if (intro) takeOff() }, [intro])
  return session ? <Wearing key="worn" session={session} place={place} /> : null
}
