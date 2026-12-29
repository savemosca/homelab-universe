import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { placeOf } from '../../../shared/rules/places.ts'
import { hourAt } from '../../../shared/rules/sun.ts'
import { useStore } from '../../core/store.ts'
import { time } from '../../../shared/rules/clock.ts'
import { glowTexture } from '../planets/materials.ts'
import type { Bay } from './bay.ts'
import { buildLanterns, lanterns, lanternsBehind } from './lanterns.ts'
import { additive, ease, nothing, rocky, useDispose } from './shared.ts'
import { HAZE, sea } from './water.ts'

const DAY = { haze: new THREE.Color(HAZE), above: new THREE.Color('#a9f0f5'), sun: new THREE.Color('#f2fff4') }, LOW = { haze: new THREE.Color('#6c4744'), above: new THREE.Color('#d9d6d8'), sun: new THREE.Color('#ffc08a') }, MOON = { haze: new THREE.Color('#062a48'), above: new THREE.Color('#8fb4e6'), sun: new THREE.Color('#ffd9ae') }
/** By day the light falls into the tank from above. At night it is the lamp on the table before it, to the left, see `buildRoom`. */
const HIGH = new THREE.Vector3(-18, 40, 24), TABLE = new THREE.Vector3(-26, 26, 36)
const here = placeOf(Intl.DateTimeFormat().resolvedOptions().timeZone)
export const hourHere = () => hourAt(time(), here)
const DARK = new THREE.Color('#55686a'), FLAME = new THREE.Color('#ffc27a')
/**
 * The light of the hour. The tank stands in a house: outside of its windows the sun rises and sets when it does in the city of the time zone of whoever looks.
 * It is scenery: a machine that has stopped, or runs on its battery, shows it at any hour, and then the lanterns go out or burn low.
 */
export function Night({ bay, indoors }: { bay: Bay; indoors: boolean }) {
  const scene = useThree((s) => s.scene), above = useRef<THREE.HemisphereLight>(null), sun = useRef<THREE.DirectionalLight>(null), halos = useRef<THREE.Group>(null), begun = useRef(false), turned = useRef(0), facing = useMemo(() => new THREE.Vector3(), [])
  const front = useMemo(() => lanterns(bay), [bay]), back = useMemo(() => lanternsBehind(bay), [bay]), at = useMemo(() => [...front, ...back], [front, back]), parts = useMemo(() => buildLanterns(at), [at]), glass = useDispose(useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), []))
  useDispose(parts.posts); useDispose(parts.panes)
  useFrame(({ clock, camera }, dt) => {
    // Whoever turns round among the lanterns has none of the front ones before them: the same few lights then stand behind, and the light from above comes over their shoulder there too.
    const round = back.length && camera.position.z > Math.max(18, bay.behind! - 56) && camera.getWorldDirection(facing).z > -0.25 ? 1 : 0
    turned.current = begun.current ? THREE.MathUtils.clamp(turned.current + Math.sign(round - turned.current) * Math.min(Math.abs(round - turned.current), dt * 3), 0, 1) : round
    const t = turned.current, set = t > 0.5 ? back : front, side = 1 - 2 * THREE.MathUtils.smoothstep(t, 0, 1)
    sea.lamps.value.forEach((v, i) => { const p = set[i]; if (p && !indoors) v.set(p.x, p.y + 2.6, p.z, Math.abs(side)); else v.set(0, -999, 0, 0) })
    const { daylight, view, universe } = useStore.getState(), hour = daylight && !indoors ? hourHere() : { night: 0, glow: 0 }, k = begun.current ? ease(1.4, dt) : 1
    begun.current = true
    sea.night.value += (hour.night - sea.night.value) * k; sea.glow.value += (hour.glow - sea.glow.value) * k
    const night = sea.night.value, glow = sea.glow.value, power = view.host?.status === 'down' ? 0 : universe?.power?.battery ? 0.3 : 1
    sea.lit.value += (hour.night * power - sea.lit.value) * k
    const lit = sea.lit.value, mix = (out: THREE.Color, what: keyof typeof DAY) => out.copy(DAY[what]).lerp(LOW[what], glow).lerp(MOON[what], night)
    if (scene.fog) mix(scene.fog.color, 'haze')
    if (above.current) { mix(above.current.color, 'above'); above.current.intensity = 1.5 - 0.45 * night }
    if (sun.current) { mix(sun.current.color, 'sun'); sun.current.position.lerpVectors(HIGH, TABLE, night); sun.current.position.z *= side; sun.current.intensity = 2.2 - 0.9 * night }
    glass.color.copy(DARK).lerp(FLAME, lit).multiplyScalar(1 + lit * 0.6)
    halos.current?.children.forEach((s, i) => { (s as THREE.Sprite).material.opacity = lit * (0.5 + 0.05 * Math.sin(clock.elapsedTime * 3 + i * 2.1)); s.visible = lit > 0.01 })
  })
  return (
    <>
      <hemisphereLight ref={above} args={['#a9f0f5', '#16434f', 1.5]} /><directionalLight ref={sun} intensity={2.2} color="#f2fff4" position={[-18, 40, 24]} />
      {!indoors && <><mesh geometry={parts.posts} material={rocky} raycast={nothing} /><mesh geometry={parts.panes} material={glass} raycast={nothing} />
        <group ref={halos}>{at.map((p, i) => <sprite key={i} position={[p.x, p.y + 2.6, p.z]} scale={5} raycast={nothing}><spriteMaterial map={glowTexture()} color="#ffb765" {...additive} /></sprite>)}</group></>}
    </>
  )
}
