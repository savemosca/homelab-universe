import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { reducedMotion, useStore } from '../../core/store.ts'
import { voyage } from '../../scene/voyage.ts'
import type { Bay } from './bay.ts'
import { hand, hands, idle } from './hands.ts'
import { afloat, ahead, type Post } from './course.ts'
import { ease } from './shared.ts'

interface Controls { distance: number; minDistance: number; maxDistance: number; infinityDolly: boolean; dolly(by: number, move: boolean): Promise<void>; getTarget(v: THREE.Vector3): THREE.Vector3; getPosition(v: THREE.Vector3): THREE.Vector3; setLookAt(...at: [number, number, number, number, number, number, boolean]): Promise<void> }
const eye = new THREE.Vector3(), look = new THREE.Vector3(), way = new THREE.Vector3(), was = new THREE.Vector3(), round = new THREE.Spherical()
/** What one turns about stays at least so far away: how fast fingers and the right button move the view depends on it. */
const NEAREST = 20

/**
 * The eye of the overview is right at the glass, and what it cannot see lies on the sand below it. So whoever turns round there goes down and a few steps
 * into the tank, and looks down a little; turning on, they are where they were. Not so once they have swum anywhere by themselves: then only they move.
 */
const BOW = 0.3, LOW = 17
/** How much of that is done, from 0 to 1. */
const bowed = (theta: number) => THREE.MathUtils.smoothstep(Math.cos(theta), -0.6, 0.3)

/**
 * In the overview one swims. Dragging turns the head and leaves the eye where it is: turning about the middle of the tank, a hundred units
 * away, would swing the eye through the glass. The wheel swims to where the pointer is and never comes to an end before something.
 * With a shoal in focus the controls turn about it, see `Walls`.
 */
export function Look({ bay, posts }: { bay: Bay; posts: Post[] }) {
  const controls = useThree((s) => s.controls) as unknown as Controls | null, camera = useThree((s) => s.camera) as THREE.PerspectiveCamera, gl = useThree((s) => s.gl), size = useThree((s) => s.size)
  const free = useRef(false), turn = useMemo(() => new THREE.Vector2(), []), push = useMemo(() => new THREE.Vector3(), []), front = useRef(0), /** Where the overview is, for as long as nobody has left it but by turning. */ from = useRef<{ y: number; z: number; phi: number; at: THREE.Vector3 }>(undefined)
  useEffect(() => { front.current = bay.tank.front - 3 }, [bay])
  useEffect(() => {
    const el = gl.domElement, down = new Map<number, { x: number; y: number }>()
    const press = (e: PointerEvent) => { if (e.pointerType === 'mouse' && e.button !== 0) return; down.set(e.pointerId, { x: e.clientX, y: e.clientY }) }
    const move = (e: PointerEvent) => {
      const p = down.get(e.pointerId); if (!p) return
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY
      // Two fingers move and zoom, which the controls do.
      if (!free.current || down.size > 1) return
      const k = ((camera.fov * Math.PI) / 180 / size.height) * (e.pointerType === 'mouse' ? 2.4 : 3.2)
      turn.x += dx * k; turn.y += dy * k; hand()
    }
    const lift = (e: PointerEvent) => { down.delete(e.pointerId) }
    const wheel = (e: WheelEvent) => {
      // Two fingers apart on the pad of a laptop come as a wheel with Ctrl. The controls would change the lens, and nothing would ever change it back.
      const by = THREE.MathUtils.clamp(-e.deltaY * (e.deltaMode ? 16 : 1) * (e.ctrlKey ? 8 : 1), -260, 260)
      if (!free.current) { if (e.ctrlKey && controls) { e.preventDefault(); e.stopImmediatePropagation(); void controls.dolly(by * 0.0016 * controls.distance, true) } return }
      e.preventDefault(); e.stopImmediatePropagation(); hand()
      const box = el.getBoundingClientRect()
      way.set(((e.clientX - box.x) / box.width) * 2 - 1, 1 - ((e.clientY - box.y) / box.height) * 2, 0.5).unproject(camera).sub(camera.position).normalize()
      push.addScaledVector(way, by * 0.05).clampLength(0, 45)
    }
    el.addEventListener('pointerdown', press); addEventListener('pointermove', move); addEventListener('pointerup', lift); addEventListener('pointercancel', lift); el.addEventListener('wheel', wheel, { capture: true, passive: false })
    return () => { el.removeEventListener('pointerdown', press); removeEventListener('pointermove', move); removeEventListener('pointerup', lift); removeEventListener('pointercancel', lift); el.removeEventListener('wheel', wheel, { capture: true }) }
  }, [gl, camera, controls, size.height, turn, push])
  useFrame((_, dt) => {
    const c = controls, s = useStore.getState(); if (!c) return
    const landed = s.phase !== 'intro' && voyage.p >= 1 && !s.moving, on = landed && !s.focus.boardId && !(s.cruise && idle())
    if (!landed) hands.moved = false
    if (!on) { free.current = false; turn.set(0, 0); push.set(0, 0, 0); c.infinityDolly = false; return }
    c.getPosition(eye); c.getTarget(look)
    // On a narrow screen all of the tank is only seen from before the glass: as far as the overview itself goes, one may go.
    if (!free.current) { free.current = true; from.current = undefined; if (!hands.moved) front.current = Math.max(bay.tank.front - 3, eye.z) }
    c.infinityDolly = true; c.minDistance = Math.min(NEAREST, c.distance)
    way.subVectors(look, eye); let d = way.length(); was.copy(eye); if (from.current && from.current.at.distanceToSquared(eye) > 1e-4) from.current = undefined; const k = ease(16, dt), glide = ease(7, dt), turns = turn.lengthSq() > 1e-9
    if (turns) {
      round.setFromVector3(way); round.theta += turn.x * k; // The overview may still have been on its way when it was first there: what counts is where they begin to turn.
      if (!from.current && bay.behind && eye.z > bay.behind - 14 && bowed(round.theta - turn.x * k) === 0 && !reducedMotion()) from.current = { y: eye.y, z: eye.z, phi: round.phi, at: eye.clone() }
      const f = from.current
      if (f) {
        // The narrower the picture, the further away one has to be.
        const low = bowed(round.theta), down = 1 - (1 - low) ** 2, z = bay.behind! - 32 / Math.min(1, Math.max(0.6, camera.aspect))
        f.phi = THREE.MathUtils.clamp(f.phi - turn.y * k, 0.35, 2.75); round.phi = Math.min(2.75, f.phi + down * BOW)
        eye.y = f.y + (Math.min(f.y, LOW) - f.y) * down; // Whoever stood before the glass is inside before they look to the side.
        const inside = Math.min(f.z, bay.behind!), least = Math.min(f.z, z); eye.z = least + (inside - least) * (1 - low) + (f.z - inside) * (1 - low) ** 4
      } else {
        round.phi = THREE.MathUtils.clamp(round.phi - turn.y * k, 0.35, 2.75)
        // Whoever has swum a little first comes down as well, but stays there: only from as far back as the finds, and never up.
        const was0 = bowed(round.theta - turn.x * k), more = (bowed(round.theta) - was0) / Math.max(0.05, 1 - was0)
        if (more > 0 && bay.behind && eye.z > bay.behind - 45 && eye.y > LOW && !reducedMotion()) {
          const u = Math.min(1, 1 - (1 - more) ** 2), z = bay.behind - 32 / Math.min(1, Math.max(0.6, camera.aspect))
          eye.y += (LOW - eye.y) * u; if (eye.z > z) eye.z += (z - eye.z) * Math.min(1, more)
          // Level at least, and a little down: they lie on the sand.
          round.phi = Math.max(round.phi, round.phi + (Math.PI / 2 + BOW - round.phi) * u)
        }
      }
      turn.multiplyScalar(1 - k); way.setFromSpherical(round)
    }
    way.normalize(); if (push.lengthSq() > 1e-6) { from.current = undefined; eye.addScaledVector(push, glide); push.multiplyScalar(1 - glide) }
    afloat(bay, posts, eye, front.current)
    if (!turns && eye.distanceToSquared(was) < 1e-8) return
    if (turns) d = THREE.MathUtils.clamp(ahead(bay.tank, eye, way), NEAREST, Math.max(NEAREST, d))
    from.current?.at.copy(eye); look.copy(eye).addScaledVector(way, d); void c.setLookAt(eye.x, eye.y, eye.z, look.x, look.y, look.z, false)
  })
  return null
}
