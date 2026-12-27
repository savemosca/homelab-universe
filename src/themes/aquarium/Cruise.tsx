import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { useSky } from '../../core/sky.ts'
import { reducedMotion, useStore } from '../../core/store.ts'
import { anchors } from '../../scene/shared.tsx'
import { voyage } from '../../scene/voyage.ts'
import { bottom, type Bay } from './bay.ts'
import { hash } from '../../../shared/rules/random.ts'
import { clear, starts, type Post } from './course.ts'
import { hot } from './Animals.tsx'
import { aimed, bodies, ease, heads, rooms } from './shared.ts'
import { avoid } from './solids.ts'
import { sea } from './water.ts'

const place = new THREE.Vector3(), from = new THREE.Vector3(), way = new THREE.Vector3(), eye = new THREE.Vector3(), look = new THREE.Vector3(), toEye = new THREE.Vector3(), toLook = new THREE.Vector3(), step = new THREE.Vector3()
/** When somebody last did anything. A mouse that lies still over a fish points at nothing. */
let touched = 0
/** Units a second. */
const PACE = 2.3
/** Nearer than this, two shoals make room for one another. Depth counts for less: one in front of the other cannot be read either. */
const NEAR = 24
const around = (from: number, to: number) => { const d = (to - from) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d }

/** Leads every shoal along its route, now faster and now slower, as animals do. They slow down for a hand that points, and for whoever looks closely. */
export function Swim({ bay, posts }: { bay: Bay; posts: Post[] }) {
  const pace = useRef(1), own = useRef(new Map<string, { pace: number; aside: THREE.Vector3 }>())
  const put = (id: string) => { const s = bay.shoals.get(id)!, o = own.current.get(id); const room = bay.routes.get(id)!.at(heads.get(id)!, place, way); rooms.set(id, room); if (o) { from.copy(place); place.addScaledVector(o.aside, THREE.MathUtils.clamp((room - 1.6) / 2, 0, 1)); place.y = Math.min(place.y, bay.tank.top - 4); place.x = THREE.MathUtils.clamp(place.x, -bay.half.x - 4, bay.half.x + 4); avoid(bay, posts, place, 1.3, from) }
    // Head, trunk and tail.
    if (bay.routes.get(id)) [1.7, 0, -1.7].forEach((d, i) => { const key = `${id}/${i}`, b = bodies.get(key) ?? { at: new THREE.Vector3(), r: 1.35 }; b.at.copy(place).addScaledVector(way, d); bodies.set(key, b) })
    s.x = place.x; s.y = place.y; s.z = place.z; s.yaw = Math.atan2(way.x, way.z); s.pitch = -Math.asin(THREE.MathUtils.clamp(way.y, -1, 1)) * 0.8 }
  useEffect(() => () => bodies.clear(), [bay])
  useLayoutEffect(() => { for (const [id, at] of starts(bay.routes)) { heads.set(id, at); own.current.set(id, { pace: 1, aside: new THREE.Vector3() }); put(id) } }, [bay]) // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(({ clock }, dt) => {
    const { focus, view, phase } = useStore.getState(), near = !!focus.boardId && focus.boardId !== view.host?.id, calm = reducedMotion(), t = clock.elapsedTime
    pace.current += (((hot.key || aimed.size) && performance.now() - touched < IDLE * 1000 ? 0.12 : near ? 0.6 : phase === 'intro' ? 1.4 : 1) - pace.current) * ease(1.6, dt)
    const all = [...bay.routes.keys()]
    all.forEach((id, i) => {
      const s = bay.shoals.get(id), o = own.current.get(id), route = bay.routes.get(id)!
      if (!s || !o) return
      const n = hash(id) % 97
      // Each has a rhythm of its own, and at times almost stops to look around.
      let want = 0.95 + 0.4 * Math.sin(t * 0.13 + n) + 0.2 * Math.sin(t * 0.31 + n * 2); step.set(0, 0, 0)
      for (let j = 0; j < all.length; j++) {
        const q = j === i ? undefined : bay.shoals.get(all[j])
        if (!q) continue
        const dx = s.x - q.x, dy = s.y - q.y, dz = (s.z - q.z) * 0.4, d = Math.max(0.5, Math.hypot(dx, dy * 1.2, dz))
        if (d > NEAR) continue
        // They pass at different heights, and the one behind waits.
        const k = 1 - d / NEAR; step.x += (dx / d) * k * 9; step.y += (Math.abs(dy) > 0.4 ? Math.sign(dy) : i < j ? 1 : -1) * k * 7; step.z += (dz / d) * k * 3
        if (Math.sin(s.yaw ?? 0) * dx + Math.cos(s.yaw ?? 0) * dz < 0) want = Math.min(want, d < 6 ? 0.05 : 0.35 + (i < j ? 0.25 : 0))
      }
      // Not in front of the groups on the bottom either: over them, or beside them.
      for (const [other, q] of bay.shoals) { if (bay.routes.has(other)) continue; const dx = s.x - q.x, dy = s.y - q.y, far = Math.hypot(dx, dy * 1.2, (s.z - q.z) * 0.4), reach = q.r + 9; if (far < reach) { const k = 1 - far / reach; step.x += Math.sign(dx) * k * 5; step.y += k * 12 } }
      if (!calm && !s.held) { o.pace += (Math.max(0.05, want) - o.pace) * ease(want < 0.3 ? 2 : 0.7, dt); o.aside.lerp(step, ease(0.6, dt)); heads.set(id, (heads.get(id)! + Math.min(dt, 0.1) * PACE * o.pace * pace.current) % route.length) }
      put(id)
    })
  })
  return null
}

/** The middle of a shoal: a little behind its leader. */
function middle(bay: Bay, id: string, to: THREE.Vector3) { const s = bay.shoals.get(id)!; bay.routes.get(id)!.at((heads.get(id) ?? 0) - 2.6, to); to.x = (to.x + s.x) / 2; to.y = (to.y + s.y) / 2; to.z = (to.z + s.z) / 2 }
interface Controls { distance: number; minDistance: number; maxDistance: number; setBoundary(b?: THREE.Box3): void; getTarget(v: THREE.Vector3, end?: boolean): THREE.Vector3; getPosition(v: THREE.Vector3, end?: boolean): THREE.Vector3; setLookAt(...at: [number, number, number, number, number, number, boolean]): Promise<void>; addEventListener(k: string, f: () => void): void; removeEventListener(k: string, f: () => void): void }
/** Seconds without a hand on anything before the eye goes on by itself, and how long it stays with each. */
const IDLE = 9, SHOT = 15, INPUTS = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart']

/**
 * The eye swims along. With a shoal or an app in focus it keeps at its side; in the overview, when nobody touches anything, it goes from
 * one shoal to the next, back for a look at everything, and to whatever happens. A hand takes over at any time.
 */
export function Cruise({ bay, posts }: { bay: Bay; posts: Post[] }) {
  const controls = useThree((s) => s.controls) as unknown as Controls | null, held = useRef(-1e9), shot = useRef({ n: 0, since: 0, id: undefined as string | undefined, on: false, seen: 0 }), want = useRef({ key: '', d: 18, since: 0 })
  useEffect(() => { const f = () => { touched = performance.now() }; f(); for (const k of INPUTS) addEventListener(k, f, { passive: true }); return () => { for (const k of INPUTS) removeEventListener(k, f) } }, [])
  useEffect(() => { if (!controls) return; const f = () => { held.current = performance.now() }; for (const k of ['controlstart', 'control', 'controlend']) controls.addEventListener(k, f); return () => { for (const k of ['controlstart', 'control', 'controlend']) controls.removeEventListener(k, f) } }, [controls])
  useFrame((_, dt) => {
    const s = useStore.getState(), c = controls, now = performance.now()
    // What stands before a shoal in view gives way, see `CUT`.
    const w = sea.watch.value, following = !!c && s.phase !== 'intro' && (s.focus.boardId ? !!bay.shoals.get(s.focus.boardId)?.roams : shot.current.on && !!shot.current.id)
    w.w += (Number(following) - w.w) * ease(2.5, dt)
    if (c && following) { c.getTarget(look, false); w.set(look.x, look.y, look.z, w.w) }
    if (!c || reducedMotion() || s.phase === 'intro' || voyage.p < 1 || s.moving) { shot.current.on = false; return }
    const board = s.focus.boardId, spot = board ? bay.shoals.get(board) : undefined, hand = (now - held.current) / 1000
    c.getTarget(look, false); c.getPosition(eye, false)
    if (board) {
      shot.current.on = false
      if (!spot?.roams) return
      const key = `${board}/${s.focus.bodyId}`, last = want.current, body = s.focus.bodyId && anchors.get(`${s.focus.bodyId}@${board}`)
      if (last.key !== key) { const was = last.key.split('/')[0] === board; last.key = key; last.since = now; if (!was) last.d = eye.distanceTo(look) }
      if (hand < 1) last.d = eye.distanceTo(look) / (body ? 0.72 : 1)
      const soft = ease(2.4 * THREE.MathUtils.smoothstep((now - last.since) / 1000, 0, 1.4), dt)
      if (body) toLook.copy(body); else { middle(bay, board, toLook) }
      step.subVectors(toLook, look).multiplyScalar(soft); look.add(step); eye.add(step)
      if (hand > 7) {
        // At its side and a little ahead, so that one sees faces and what they pass.
        const d = last.d * (body ? 0.72 : 1), side = around(spot.yaw ?? 0, Math.atan2(eye.x - look.x, eye.z - look.z)) < 0 ? -1 : 1, a = (spot.yaw ?? 0) + side * 1.15
        toEye.set(look.x + Math.sin(a) * d * 0.97, look.y + d * 0.2, look.z + Math.cos(a) * d * 0.97); toEye.lerpVectors(look, toEye, Math.max(0.4, clear(look, toEye, posts)))
        const q = ease(0.55, dt), flat = Math.hypot(eye.x - look.x, eye.z - look.z), from = Math.atan2(eye.x - look.x, eye.z - look.z), to = from + around(from, Math.atan2(toEye.x - look.x, toEye.z - look.z)) * q, r = flat + (Math.hypot(toEye.x - look.x, toEye.z - look.z) - flat) * q
        eye.set(look.x + Math.sin(to) * r, eye.y + (toEye.y - eye.y) * q, look.z + Math.cos(to) * r)
      }
    } else {
      const o = shot.current, free = s.cruise && !s.panel && !s.filter && !s.impact && !s.past && !s.tour && !document.querySelector('.ask[open], dialog[open]') && (now - touched) / 1000 > IDLE
      if (!free) { o.on = false; return }
      const ids = [...bay.shoals].filter(([, x]) => x.roams && !x.held).map(([id]) => id), event = useSky.getState().event
      if (!ids.length) return
      const pick = (n: number) => { o.n = n; o.since = now; o.id = n % 3 === 2 ? undefined : ids[(n - Math.floor(n / 3)) % ids.length] }
      if (!o.on) { o.on = true; pick(o.n); c.setBoundary(); c.minDistance = 1; c.maxDistance = Infinity }
      else if (event?.bodyId && event.id !== o.seen) { o.seen = event.id; const home = s.view.homes.get(event.bodyId)?.[0]; if (home && ids.includes(home)) { o.id = home; o.since = now } }
      else if ((now - o.since) / 1000 > SHOT) pick(o.n + 1)
      const t = (now - o.since) / 1000, x = o.id ? bay.shoals.get(o.id) : undefined, turn = Math.sin(now / 21000)
      if (x) {
        // Alternately from either side, first from the front and then falling back.
        const d = 17 + x.r * 1.5, a = (x.yaw ?? 0) + (o.n % 2 ? 1 : -1) * (0.75 + (t / SHOT) * 1.1)
        middle(bay, o.id!, toLook); toEye.set(toLook.x + Math.sin(a) * d, Math.min(bay.tank.top - 3, Math.max(3, toLook.y + d * 0.16 + turn * 1.5)), toLook.z + Math.cos(a) * d); toEye.lerpVectors(toLook, toEye, Math.max(0.45, clear(toLook, toEye, posts)))
      } else { toLook.set(turn * 4, bay.high * 0.42, -6); toEye.set(Math.sin(turn * 0.5) * bay.eye * 0.8, bay.high * 0.55, Math.cos(turn * 0.5) * bay.eye * 0.92) }
      const k = ease(1.5 * THREE.MathUtils.smoothstep(t, 0, 3.5) + 0.05, dt); look.lerp(toLook, k); eye.lerp(toEye, k * 0.75)
    }
    // Inside the glass, above the sand.
    eye.x = THREE.MathUtils.clamp(eye.x, 2 - bay.tank.x, bay.tank.x - 2); eye.z = THREE.MathUtils.clamp(eye.z, bay.tank.back + 3, bay.tank.front - 3); eye.y = THREE.MathUtils.clamp(eye.y, bottom(eye.x, eye.z, bay.wreck) + 1.4, bay.tank.top - 2)
    void c.setLookAt(eye.x, eye.y, eye.z, look.x, look.y, look.z, false)
  })
  return null
}
