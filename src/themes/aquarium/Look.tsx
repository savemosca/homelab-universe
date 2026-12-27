import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useStore } from '../../core/store.ts'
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
 * In the overview one swims. Dragging turns the head and leaves the eye where it is: turning about the middle of the tank, a hundred units
 * away, would swing the eye through the glass. The wheel swims to where the pointer is and never comes to an end before something.
 * With a shoal in focus the controls turn about it, see `Walls`.
 */
export function Look({ bay, posts }: { bay: Bay; posts: Post[] }) {
  const controls = useThree((s) => s.controls) as unknown as Controls | null, camera = useThree((s) => s.camera) as THREE.PerspectiveCamera, gl = useThree((s) => s.gl), size = useThree((s) => s.size)
  const free = useRef(false), turn = useMemo(() => new THREE.Vector2(), []), push = useMemo(() => new THREE.Vector3(), []), front = useRef(0)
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
    if (!free.current) { free.current = true; if (!hands.moved) front.current = Math.max(bay.tank.front - 3, eye.z) }
    c.infinityDolly = true; c.minDistance = Math.min(NEAREST, c.distance)
    way.subVectors(look, eye); let d = way.length(); was.copy(eye); const k = ease(16, dt), glide = ease(7, dt), turns = turn.lengthSq() > 1e-9
    if (turns) {
      round.setFromVector3(way); round.theta += turn.x * k; round.phi = THREE.MathUtils.clamp(round.phi - turn.y * k, 0.35, 2.75); turn.multiplyScalar(1 - k); way.setFromSpherical(round)
    }
    way.normalize(); if (push.lengthSq() > 1e-6) { eye.addScaledVector(push, glide); push.multiplyScalar(1 - glide) }
    afloat(bay, posts, eye, front.current)
    if (!turns && eye.distanceToSquared(was) < 1e-8) return
    if (turns) d = THREE.MathUtils.clamp(ahead(bay.tank, eye, way), NEAREST, Math.max(NEAREST, d))
    look.copy(eye).addScaledVector(way, d); void c.setLookAt(eye.x, eye.y, eye.z, look.x, look.y, look.z, false)
  })
  return null
}
