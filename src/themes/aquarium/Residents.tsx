import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { percent } from '../../../shared/rules/format.ts'
import { useSky } from '../../core/sky.ts'
import { reducedMotion, useStore } from '../../core/store.ts'
import { slack } from '../../scene/shared.tsx'
import { glowTexture } from '../planets/materials.ts'
import { bottom, type Bay } from './bay.ts'
import { Leaps } from './Leaps.tsx'
import { grotto } from './course.ts'
import { anemone, crab, dolphin, morayHead, squid, urchin } from './creatures.ts'
import { arm, ARMS, GAZE, head as headOf, LINKS, link, mantle, spread, thick } from './kraken.ts'
import { coil, girth, joint, JOINTS, jaw, reach, roar, skull, SPACE } from './serpent.ts'
import { CAVE, standing } from './solids.ts'
import { chest, GASH } from './props.ts'
import { stroll } from './stroll.ts'
import { additive, bodies, nothing, rocky, useDispose } from './shared.ts'
import { isPink, tides, type Visit, type Visitor } from './tides.ts'
import { skin } from './water.ts'

const smooth = THREE.MathUtils.smoothstep, dummy = new THREE.Object3D(), tint = new THREE.Color(), ball = new THREE.IcosahedronGeometry(1, 1), fleck = new THREE.OctahedronGeometry(1)
/** How long each stays, in seconds. */
const STAY: Record<Visitor, number> = { moray: 14, serpent: 27, kraken: 27, squid: 15, crab: 20, dolphins: 15 }
const say = (text: string) => (e: { stopPropagation(): void; delta: number }) => { if (e.delta < slack()) { e.stopPropagation(); useSky.getState().say(text) } }
const hand = { onPointerOver: () => { document.body.style.cursor = 'pointer' }, onPointerOut: () => { document.body.style.cursor = '' } }

/** The fish make way for `m` as long as it is there. */
const room = (key: string, m: THREE.Object3D, r: number, there: boolean) => { const b = bodies.get(key); if (!there) { if (b) bodies.delete(key) } else if (b) m.getWorldPosition(b.at); else bodies.set(key, { at: m.getWorldPosition(new THREE.Vector3()), r }) }
/** Who is out, and since when. Their own list: the sky shows one thing at a time, and these are small. */
const out = new Map<Visitor, { text: string; at: number; nth: number }>()
let dolphins = 0
const POD = 3
export function call({ kind, text }: Visit) { out.set(kind, { text, at: performance.now(), nth: dolphins }); if (kind === 'dolphins') dolphins += POD; useSky.getState().say(text) }
const since = (kind: Visitor) => { const v = out.get(kind), p = v ? (performance.now() - v.at) / 1000 / STAY[kind] : 2; return p < 1 && !reducedMotion() ? p : undefined }
const texts: Record<Visitor, string> = { moray: 'Something has just broken', serpent: 'A machine has stopped', kraken: 'A machine has stopped', squid: 'The images were looked at for holes', crab: 'A backup is done', dolphins: 'All is well again' }

/** Somebody looks out of the dark every `every` seconds for `stay`, first after `first`, and blinks. `nth` counts the times, `p` goes from 0 to 1. */
export function peek(t: number, every: number, stay: number, first: number) {
  if (reducedMotion()) return { on: true, nth: 0, p: 0.5 }
  const at = t - first, nth = Math.floor(at / every), q = at - nth * every
  return { on: at >= 0 && q < stay && !(q > 1 && (q + nth) % 3.1 < 0.17), nth: Math.max(0, nth), p: Math.min(1, Math.max(0, q / stay)) }
}
/** Lives in the gash of the hull, in whose measures it is drawn. Comes far out when something breaks, and keeps an eye on it as long as anything is down. */
export function Moray({ long }: { long: number }) {
  const all = useRef<THREE.Group>(null), eyes = useRef<THREE.Group>(null), open = useRef(0), reach = useRef(0), broken = useStore((s) => (s.impact ? 0 : s.universe?.systems.flatMap((x) => x.bodies).filter((b) => b.status === 'down').length ?? 0)), N = 24
  useFrame(({ clock }, dt) => {
    const g = all.current, p = since('moray'), t = reducedMotion() ? 0 : clock.elapsedTime
    if (!g) return
    const want = p === undefined ? (broken ? 0.24 + Math.sin(t * 0.4) * 0.05 : 0) : 0.24 + 0.76 * smooth(p, 0, 0.12) * (1 - smooth(p, 0.8, 1))
    reach.current += (want - reach.current) * Math.min(1, dt * 2.6); g.visible = reach.current > 0.02
    // At home it only looks out, and nothing of it is seen but two eyes.
    const look = peek(clock.elapsedTime, 31, 7, 12), awake = look.on && !g.visible
    open.current += (Number(awake) - open.current) * Math.min(1, dt * (awake ? 3 : 14))
    if (eyes.current) { eyes.current.visible = open.current > 0.08; eyes.current.scale.set(1, Math.max(0.001, open.current), 1); eyes.current.position.set(-0.05, Math.sin(look.p * 7) * 0.06, [-0.12, 0.2, 0.02][look.nth % 3] + Math.sin(look.p * 5) * 0.08); eyes.current.rotation.y = Math.PI / 2 + Math.sin(look.p * 8) * 0.25 }
    // Straight out of the hole first, and only then along the ship; what is not out yet lies behind the planks.
    const at = (k: number): [number, number, number] => { const q = reach.current * 7.6 - k * 0.33, free = Math.max(0, q), w = 1 - Math.exp(-free / 1.8); return [q < 0 ? q : 2.3 * w, free * 0.13 + Math.sin(free * 0.9 + t * 0.8) * 0.3 * w, -(free - 1.8 * w) * 0.95 + Math.cos(free * 0.8 + t * 0.6) * 0.25 * w] }
    g.children.forEach((m, i) => { const here = at(i), next = at(i + 1); m.visible = reach.current * 7.6 - i * 0.33 > -0.35; m.position.set(...here); dummy.position.set(...here); dummy.lookAt(here[0] * 2 - next[0], here[1] * 2 - next[1], here[2] * 2 - next[2]); m.quaternion.copy(dummy.quaternion) })
    dummy.rotation.set(0, 0, 0)
  })
  return <><group position={GASH} scale={1.5 / long}><group ref={eyes} visible={false}>{[-1, 1].map((q) => <group key={q} position={[q * 0.2, 0, 0]} rotation={[0, 0, q * -0.25]}><mesh geometry={ball} scale={[0.105, 0.085, 0.06]} raycast={nothing}><meshBasicMaterial color="#e8ff7a" fog={false} toneMapped={false} /></mesh><mesh geometry={ball} position={[0, 0, 0.045]} scale={[0.026, 0.07, 0.03]} raycast={nothing}><meshBasicMaterial color="#0a1204" fog={false} /></mesh><sprite scale={0.6} raycast={nothing}><spriteMaterial map={glowTexture()} color="#d2ff5a" opacity={0.3} fog={false} {...additive} /></sprite></group>)}</group></group><group ref={all} position={GASH} scale={1.5 / long} visible={false} onClick={(e) => say(broken ? `${broken} ${broken === 1 ? 'thing is' : 'things are'} down, and it knows` : 'It was here before the ship was.')(e)} {...hand}>{Array.from({ length: N }, (_, i) => <mesh key={i} geometry={i ? ball : morayHead()} material={i ? undefined : rocky} scale={i ? [0.25 * (1 - i / 60), 0.3 * (1 - i / 60), 0.3] : 1.2}>{i > 0 && <meshStandardMaterial color={i % 2 ? '#b8902f' : '#7d5a1e'} flatShading />}</mesh>)}</group></>
}

/** The UPS: as much of it shines as there is charge. It lies on the sand, and is up and sparks while it carries everything. */
function Eel({ bay }: { bay: Bay }) {
  const end = useMemo(() => new THREE.Vector3(), []), eyes = useRef<THREE.Group>(null)
  const power = useStore((s) => s.universe?.power), mesh = useRef<THREE.InstancedMesh>(null), glow = useRef<THREE.SpriteMaterial>(null), lift = useRef(0), N = 30, { x: x0, z: z0 } = standing(bay).eel, charge = power?.charge ?? 1
  useFrame(({ clock }, dt) => {
    if (!mesh.current || !power) return
    const t = reducedMotion() ? 0 : clock.elapsedTime; lift.current += (Number(power.battery) - lift.current) * Math.min(1, dt)
    for (let i = 0; i < N; i++) {
      const q = i / (N - 1), on = i >= N - Math.round(charge * N), x = x0 + q * 9, z = z0 + Math.sin(q * 9 + t * (0.4 + lift.current * 2)) * 0.45, r = 0.27 * (1 - (1 - q) * 0.72)
      const y = bottom(x, z, bay.wreck) + r + lift.current * (1.5 + Math.sin(q * 6 + t * 1.6) * 0.5)
      if (!i) end.set(x - r, y, z)
      dummy.position.copy(end)
      end.set(x, y, z)
      dummy.lookAt(end)
      const length = dummy.position.distanceTo(end)
      dummy.position.lerp(end, 0.5)
      dummy.scale.set(r, r, length * 0.5 + r * 0.66)
      dummy.updateMatrix()
      mesh.current.setMatrixAt(i, dummy.matrix)
      if (i === N - 1 && eyes.current) {
        eyes.current.position.copy(dummy.position)
        eyes.current.quaternion.copy(dummy.quaternion)
      }
      const spark = lift.current * (Math.sin(t * 9 - i * 0.9) > 0.55 ? 1 : 0.15)
      mesh.current.setColorAt(i, tint.set(on ? (power.low ? '#ff6a4a' : '#35c9f2') : '#24424c').multiplyScalar(on ? 0.75 + spark * 1.3 : 1))
    }
    dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); mesh.current.instanceMatrix.needsUpdate = true; if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true
    if (glow.current) glow.current.opacity = lift.current * (0.35 + 0.2 * Math.sin(t * 9))
  })
  if (!power) return null
  return <group onClick={(e) => say(`${power.battery ? 'On battery' : 'The battery'}${power.charge === undefined ? '' : `: ${percent(power.charge)}`}${power.minutes ? `, enough for ${Math.round(power.minutes)} minutes` : ''}`)(e)} {...hand}><instancedMesh ref={mesh} args={[ball, undefined, N]} frustumCulled={false}><meshBasicMaterial toneMapped={false} /></instancedMesh>
    <group ref={eyes}>{[-1, 1].map(side => <mesh key={side} geometry={ball} scale={0.06} position={[side * 0.19, 0.12, 0.15]}><meshBasicMaterial color="#092036" /></mesh>)}</group>
    <sprite position={[x0 + 5, bay.wreck!.y + 2, z0 + 0.5]} scale={[13, 5, 1]} raycast={nothing}><spriteMaterial ref={glow} map={glowTexture()} color="#49d8ff" opacity={0} {...additive} /></sprite></group>
}

/** What lives on the sand before the wreck, all year round: disks, addresses that are kept out, and sources. */
function Bottom({ bay }: { bay: Bay }) {
  const stores = useStore((s) => s.universe?.stores), shield = useStore((s) => s.universe?.shield), sources = useStore((s) => s.universe?.sources), all = useRef<THREE.Group>(null), home = standing(bay)
  const at = ({ x, z }: { x: number; z: number }): [number, number, number] => [x, bottom(x, z, bay.wreck), z], kept = shield?.banned ? Math.min(7, 1 + Math.floor(Math.log2(shield.banned))) : 0
  const pink = useDispose(useMemo(() => new THREE.MeshStandardMaterial({ color: '#ff9fc0', emissive: '#b8456e', emissiveIntensity: 0.35, flatShading: true }), [])), grey = useDispose(useMemo(() => new THREE.MeshStandardMaterial({ color: '#66777a', flatShading: true }), []))
  useFrame(({ clock }) => { const t = reducedMotion() ? 0 : clock.elapsedTime; all.current?.children.forEach((g, i) => { if (g.name === 'crab') { const p = stroll(t, i), h = home.disk(i), x = h.x + p.x, z = h.z + p.z; g.position.set(x, bottom(x, z, bay.wreck) + p.going * Math.abs(Math.sin(t * 8)) * 0.05, z); g.rotation.set(0, p.yaw, p.going * Math.sin(t * 8) * 0.05); return } g.rotation.y = Math.sin(t * 0.5 + i * 2) * 0.3; const crown = g.getObjectByName('crown'); if (crown) crown.rotation.set(Math.sin(t * 0.9 + i) * 0.1, 0, Math.cos(t * 0.7 + i) * 0.1) }) })
  return (
    <group ref={all}>
      {stores?.slice(0, 5).map((s, i) => { const full = s.capacityBytes ? 1 - s.freeBytes / s.capacityBytes : 0; return <group key={s.name} name="crab" position={at(home.disk(i))} scale={1.05} onClick={(e) => say(`${s.name}: ${percent(full)} full`)(e)} {...hand}><mesh geometry={crab()} material={rocky} /><mesh geometry={chest()} material={rocky} position={[0, 0.36, -0.06]} scale={0.95} />{full > 0.85 && <sprite position={[0, 0.8, 0.1]} scale={2} raycast={nothing}><spriteMaterial map={glowTexture()} color="#ffb038" opacity={0.75} {...additive} /></sprite>}</group> })}
      {Array.from({ length: kept }, (_, i) => <mesh key={`u${i}`} geometry={urchin()} material={rocky} position={((p) => [p[0], p[1] + 0.12, p[2]] as [number, number, number])(at(home.urchin(i)))} scale={1 + (i % 3) * 0.18} onClick={(e) => say(`${shield!.banned} addresses are kept out`)(e)} {...hand} />)}
      {sources?.slice(0, 8).map((s, i) => <group key={s.id} position={at(home.source(i))} scale={0.95 + ((i * 7) % 5) * 0.14} onClick={(e) => say(`${s.name}: ${s.ok ? 'answering' : 'not answering'}`)(e)} {...hand}><mesh geometry={anemone.foot()} material={s.ok ? rocky : grey} /><group name="crown" position={[0, 0.44, 0]} scale={s.ok ? 1 : [0.3, 0.35, 0.3]}><mesh geometry={anemone.crown()} material={s.ok ? pink : grey} /></group></group>)}
    </group>
  )
}

/** Its lamps go over everybody: the images are being looked at. */
function Squid({ bay }: { bay: Bay }) {
  const all = useRef<THREE.Group>(null), { material, uniforms } = useMemo(skin, [])
  useDispose(material)
  useFrame(({ clock }) => { const p = since('squid'), g = all.current; if (!g) return; g.visible = p !== undefined; room('squid', g, 3, g.visible); if (p === undefined) return; const X = bay.half.x + 14, spurt = p + Math.sin(p * 44) * 0.008; g.position.set((spurt * 2 - 1) * X, bay.high * 0.78 + Math.sin(p * 9) * bay.high * 0.07, -15); g.rotation.set(-Math.cos(p * 9) * 0.35, Math.PI / 2, 0, 'YXZ'); uniforms.uPhase.value = clock.elapsedTime * 7; material.color.set('#ff8f7a'); material.emissive.setScalar(0.35) })
  return <group ref={all} visible={false}><mesh geometry={squid()} material={material} scale={7} onClick={say(texts.squid)} />{[-1, 1].map((s) => <sprite key={s} position={[s * 0.63, 0.14, -0.7]} scale={3.5} raycast={nothing}><spriteMaterial map={glowTexture()} color="#fff0a8" opacity={0.7} {...additive} /></sprite>)}</group>
}

/** A copy is brought to safety, right before the reader's eyes. */
function Porter({ bay }: { bay: Bay }) {
  const all = useRef<THREE.Group>(null)
  useFrame(({ clock }) => { const p = since('crab'), g = all.current; if (!g) return; g.visible = p !== undefined; if (p === undefined) return; const { z, from, to } = standing(bay).carry, x = from + (to - from) * p, dug = 2.6 * (1 - smooth(p, 0, 0.06) * (1 - smooth(p, 0.94, 1))); /* It comes out of the sand, and digs itself in again. */ g.position.set(x, bottom(x, z, bay.wreck) - dug + Math.abs(Math.sin(clock.elapsedTime * 9)) * 0.1, z); g.rotation.z = Math.sin(clock.elapsedTime * 9) * 0.07 })
  return <group ref={all} visible={false} scale={2} onClick={say(texts.crab)}><mesh geometry={crab()} material={rocky} /><mesh geometry={ball} position={[0, 0.72, 0]} scale={0.3} raycast={nothing}><meshStandardMaterial color="#f4fbff" emissive="#7fe0ff" emissiveIntensity={0.8} roughness={0.2} /></mesh><sprite position={[0, 0.72, 0]} scale={2} raycast={nothing}><spriteMaterial map={glowTexture()} color="#7fe0ff" opacity={0.6} {...additive} /></sprite></group>
}

function Dolphins({ bay }: { bay: Bay }) {
  const all = useRef<THREE.Group>(null), skins = useMemo(() => Array.from({ length: POD }, skin), [])
  useEffect(() => () => skins.forEach((s) => s.material.dispose()), [skins])
  useFrame(({ clock }) => {
    const p = since('dolphins'), g = all.current, nth = out.get('dolphins')?.nth ?? 0
    if (!g) return
    g.visible = p !== undefined; g.children.forEach((m, i) => room(`dolphin/${i}`, m, 2.2, g.visible))
    if (p === undefined) return
    // Over the shoals in long leaps, one after the other.
    g.children.forEach((m, i) => { const q = p * 1.25 - i * 0.1, a = q * Math.PI * 5, X = bay.half.x + 9; m.position.set((q * 2 - 1) * X, bay.high * 0.77 + Math.sin(a) * bay.high * 0.11 - i * 0.9, 5 - i * 3); m.rotation.set(-Math.atan2(Math.cos(a) * bay.high * 0.11 * Math.PI * 5, X * 2), Math.PI / 2, 0, 'YXZ'); const { material, uniforms } = skins[i], pink = isPink(nth + i); material.color.set(pink ? '#ff8fc4' : '#8fb6d0'); material.emissive.setScalar(pink ? 0.4 : 0.22); uniforms.uPhase.value = clock.elapsedTime * 8 + i })
  })
  return <group ref={all} visible={false}>{skins.map((s, i) => <mesh key={i} geometry={dolphin()} material={s.material} scale={5 - i * 0.5} frustumCulled={false} onClick={say(texts.dolphins)} />)}</group>
}

/** A machine has stopped, and it comes out of the grotto: first its lamp in the dark, then all of it. It looks at whoever watches, roars, and goes back. */
export const grottoOut = () => since('serpent') !== undefined || since('kraken') !== undefined
function Serpent({ bay }: { bay: Bay }) {
  const spot = useMemo(() => new THREE.Object3D(), [])
  const all = useRef<THREE.Group>(null), head = useRef<THREE.Group>(null), mouth = useRef<THREE.Mesh>(null), body = useRef<THREE.InstancedMesh>(null), spots = useRef<THREE.InstancedMesh>(null), glow = useRef<THREE.SpriteMaterial>(null)
  const { x, z, way } = grotto(bay.half.x), y = bottom(x, 0, bay.wreck) + CAVE.up, here = useMemo(() => new THREE.Vector3(), []), eye = useMemo(() => new THREE.Vector3(), []), at = useMemo(() => Array.from({ length: 6 }, () => ({ at: new THREE.Vector3(), r: 3 })), [])
  useEffect(() => () => at.forEach((_, i) => bodies.delete(`den/s${i}`)), [at])
  useFrame(({ clock, camera }) => {
    const g = all.current, p = since('serpent'); if (!g || !head.current || !mouth.current || !body.current || !spots.current) return
    g.visible = p !== undefined; if (p === undefined) { at.forEach((_, i) => bodies.delete(`den/s${i}`)); return }
    const t = clock.elapsedTime, far = reach(p), loud = roar(p)
    for (let i = 0; i < JOINTS; i++) {
      const q = far - 1.4 - i * SPACE, r = q < 0 ? 0 : girth(i)
      // Fit each scale between successive points, including the steepest turn outside the cave.
      here.set(...coil(q, t))
      eye.set(...coil(q + SPACE, t))
      dummy.position.copy(eye)
      const length = dummy.position.distanceTo(here)
      dummy.position.lerp(here, 0.5)
      dummy.lookAt(eye)
      dummy.scale.set(r, r, r ? Math.max(0.73, length * 1.1) : 0)
      dummy.updateMatrix()
      body.current.setMatrixAt(i, dummy.matrix)
      // Black as the grotto itself until it is out of it.
      const out = smooth(here.z, 7, 14); body.current.setColorAt(i, tint.setScalar(0.04 + 0.96 * out))
      spot.scale.setScalar(r * (0.1 + 0.05 * Math.sin(t * 3 - i * 0.6)))
      for (let side = 0; side < 2; side++) {
        spot.position.set(side ? 0.96 : -0.96, 0.12, 0).applyMatrix4(dummy.matrix)
        spot.updateMatrix()
        spots.current.setMatrixAt(i * 2 + side, spot.matrix)
      }
      if (i % 7 === 0 && i / 7 < at.length) { const b = at[i / 7]; if (q > 11) { g.localToWorld(b.at.copy(here)); bodies.set(`den/s${i / 7}`, b) } else bodies.delete(`den/s${i / 7}`) }
    }
    body.current.instanceMatrix.needsUpdate = spots.current.instanceMatrix.needsUpdate = true; if (body.current.instanceColor) body.current.instanceColor.needsUpdate = true
    // Pivot at the neck. The head can follow the viewer without turning back through the body.
    here.set(...coil(far - 1.4, t))
    eye.set(...coil(far + 0.6, t))
    dummy.position.copy(here)
    dummy.lookAt(eye)
    head.current.quaternion.copy(dummy.quaternion)
    dummy.lookAt(g.worldToLocal(eye.copy(camera.position)))
    const attention = smooth(p, 0.4, 0.52) * (1 - smooth(p, 0.7, 0.8))
    head.current.quaternion.rotateTowards(dummy.quaternion, attention * 0.68)
    head.current.position.copy(here)
    head.current.translateZ(1.55)
    head.current.rotateZ(Math.sin(t * 9) * 0.05 * loud); mouth.current.rotation.x = 0.14 + Math.sin(t * 1.4) * 0.05 + loud * 0.62; if (glow.current) glow.current.opacity = smooth(p, 0, 0.06) * (0.75 + 0.2 * Math.sin(t * 5.3) * Math.sin(t * 2.1))
    dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1)
  })
  return <group ref={all} visible={false} position={[x, y, z]} rotation={[0, Math.atan2(way.x, way.z), 0]} onClick={say(texts.serpent)}>
    <instancedMesh ref={body} args={[joint(), rocky, JOINTS]} frustumCulled={false} /><instancedMesh ref={spots} args={[fleck, undefined, JOINTS * 2]} frustumCulled={false} raycast={nothing}><meshBasicMaterial color="#5ff0d8" toneMapped={false} /></instancedMesh>
    <group ref={head} scale={1.55}><mesh geometry={skull()} material={rocky} frustumCulled={false} /><mesh ref={mouth} geometry={jaw()} material={rocky} position={[0, -0.12, -0.2]} frustumCulled={false} />
      {[-1, 1].map((s) => <mesh key={s} geometry={ball} position={[s * 0.82, 0.72, 0.745]} scale={[0.17, 0.2, 0.255]} raycast={nothing}><meshBasicMaterial color="#ffb52e" fog={false} toneMapped={false} /></mesh>)}
      <mesh geometry={ball} position={[0, 1.8, 3.05]} scale={0.2} raycast={nothing}><meshBasicMaterial color="#d6fff4" fog={false} toneMapped={false} /></mesh><sprite position={[0, 1.8, 3.05]} scale={5} raycast={nothing}><spriteMaterial ref={glow} map={glowTexture()} color="#7dffe2" fog={false} {...additive} /></sprite></group>
  </group>
}

/** It shares the grotto with the serpent, and they take turns. */
function Kraken({ bay }: { bay: Bay }) {
  const all = useRef<THREE.Group>(null), arms = useRef<THREE.InstancedMesh>(null), body = useRef<THREE.InstancedMesh>(null), eyes = useRef<THREE.Group>(null), light = useRef<THREE.SpriteMaterial[]>([])
  const { x, z, way } = grotto(bay.half.x), y = bottom(x, 0, bay.wreck) + CAVE.up, here = useMemo(() => new THREE.Vector3(), []), next = useMemo(() => new THREE.Vector3(), []), at = useMemo(() => Array.from({ length: 5 }, (_, i) => ({ at: new THREE.Vector3(), r: i ? 2.5 : 5 })), [])
  const clear = () => at.forEach((b, i) => { if (bodies.get(`den/k${i}`) === b) bodies.delete(`den/k${i}`) })
  useEffect(() => clear, []) // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(({ clock }) => {
    const g = all.current, p = since('kraken'); if (!g || !arms.current || !body.current || !eyes.current) return
    g.visible = p !== undefined; if (p === undefined) { clear(); return }
    const t = clock.elapsedTime, open = spread(p)
    // Black as the grotto itself until it is out of it, as the serpent is.
    const shade = (z: number) => tint.setScalar(0.04 + 0.96 * smooth(z, 7, 14))
    for (let i = 0; i < ARMS; i++) for (let k = 0; k < LINKS; k++) {
      here.set(...arm(i, k / LINKS, p, t)); next.set(...arm(i, (k + 1) / LINKS, p, t)); const long = here.distanceTo(next), r = thick(k / LINKS)
      dummy.position.lerpVectors(here, next, 0.5); dummy.lookAt(next); dummy.scale.set(r, r, long < 0.02 ? 0 : long * 0.95); dummy.updateMatrix()
      arms.current.setMatrixAt(i * LINKS + k, dummy.matrix); arms.current.setColorAt(i * LINKS + k, shade(here.z))
    }
    // Its body stands up behind its eyes once there is room above it.
    here.set(...headOf(p)); dummy.position.copy(here); dummy.rotation.set(open * 0.62 + Math.sin(t * 0.8) * 0.05, Math.sin(t * 0.5) * 0.16 * open, Math.sin(t * 0.6) * 0.07); const swell = 1 + Math.sin(t * 1.9) * 0.035; dummy.scale.set(1.18 * swell, 1.18 * swell, 1.18); dummy.updateMatrix()
    body.current.setMatrixAt(0, dummy.matrix); body.current.setColorAt(0, shade(here.z)); dummy.matrix.decompose(eyes.current.position, eyes.current.quaternion, eyes.current.scale)
    for (const m of [arms.current, body.current]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true }
    for (const m of light.current) m.opacity = smooth(p, 0, 0.06) * (0.4 + 0.08 * Math.sin(t * 3.1))
    at.forEach((b, i) => { const far = i ? next.set(...arm(i * 2 - 1, 0.6, p, t)) : here; if (far.z > 11) { g.localToWorld(b.at.copy(far)); bodies.set(`den/k${i}`, b) } else if (bodies.get(`den/k${i}`) === b) bodies.delete(`den/k${i}`) })
    dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1)
  })
  return <group ref={all} visible={false} position={[x, y, z]} rotation={[0, Math.atan2(way.x, way.z), 0]} onClick={say(texts.kraken)}>
    <instancedMesh ref={arms} args={[link(), rocky, ARMS * LINKS]} frustumCulled={false} /><instancedMesh ref={body} args={[mantle(), rocky, 1]} frustumCulled={false} />
    <group ref={eyes}>{[-1, 1].map((q, i) => <group key={q} position={[q * GAZE[0], GAZE[1], GAZE[2]]} rotation={[-0.35, q * 0.5, 0]}><mesh geometry={ball} scale={[0.52, 0.5, 0.3]} raycast={nothing}><meshBasicMaterial color="#ffd34d" fog={false} toneMapped={false} /></mesh><mesh geometry={ball} position={[0, 0, 0.2]} scale={[0.36, 0.1, 0.14]} raycast={nothing}><meshBasicMaterial color="#160508" fog={false} /></mesh><sprite scale={3.4} raycast={nothing}><spriteMaterial ref={(m) => { if (m) light.current[i] = m }} map={glowTexture()} color="#ffb43a" opacity={0} fog={false} {...additive} /></sprite></group>)}</group>
  </group>
}
/** Whose turn it is changes with every visit, and with the day: a machine stops so seldom that one would only ever meet the first of them. */
let turns = Math.floor(Date.now() / 864e5)
const asked = new URLSearchParams(location.search).get('sky')
/** Animals that are no fish. Those that stay show a state; those that come and go follow an event, see `tides`. */
export function Residents({ bay }: { bay: Bay }) {
  useEffect(() => useStore.subscribe((now, was) => { if (now.universe !== was.universe && now.universe && was.universe && !now.past && !was.past && !now.impact && !was.impact && now.phase !== 'intro') tides(was.universe, now.universe).forEach((v) => call(v.kind === 'serpent' ? { ...v, kind: turns++ % 2 ? 'kraken' : 'serpent' } : v)) }), [])
  useEffect(() => { if (!asked || !(asked in STAY)) return; const id = setTimeout(() => call({ kind: asked as Visitor, text: texts[asked as Visitor] }), 5000); return () => clearTimeout(id) }, [])
  return <>{bay.wreck && <><Eel bay={bay} /><Bottom bay={bay} /></>}<Squid bay={bay} /><Porter bay={bay} /><Dolphins bay={bay} /><Serpent bay={bay} /><Kraken bay={bay} /><Leaps bay={bay} /></>
}
