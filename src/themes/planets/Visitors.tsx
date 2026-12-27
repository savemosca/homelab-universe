import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useSky } from '../../core/sky.ts'
import { reducedMotion } from '../../core/store.ts'
import type { Mend } from '../../../shared/rules/mend.ts'
import { cloudTexture, glowTexture } from './materials.ts'

/** Where a planet, and a country on it, are at this moment; undefined while they cannot be seen. */
export interface Whereabouts { planet(id: string): { position: THREE.Vector3; scale: number } | undefined; site(id: string): THREE.Vector3 | undefined; home(bodyId: string): string | undefined }

const UP = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const

/** Attacks that were turned away: they burn up against the air of the planet that keeps the guard. */
function Wards({ where, bodyId, count, age }: { where: Whereabouts; bodyId: string; count: number; age: () => number }) {
  const all = useRef<THREE.Group>(null), tail = useMemo(() => new THREE.CylinderGeometry(0.045, 0.004, 1.1, 6).translate(0, 0.5, 0), [])
  useEffect(() => () => tail.dispose(), [tail])
  // All come from one side, like those of a real shower.
  const ways = useMemo(() => Array.from({ length: count }, (_, i) => new THREE.Vector3(0.75 + Math.sin(i * 2.4) * 0.5, 0.75 + Math.cos(i * 1.7) * 0.35, 0.55 + Math.sin(i * 3.1) * 0.45).normalize()), [count])
  useFrame(() => {
    const home = where.home(bodyId), at = home && where.planet(home)
    if (!all.current) return
    all.current.visible = !!at
    if (!at) return
    all.current.position.copy(at.position); all.current.scale.setScalar(at.scale)
    all.current.children.forEach((g, i) => {
      const t = (age() - 0.4 - i * 0.9) / 0.9, [streak, flash, ring] = g.children as [THREE.Mesh, THREE.Sprite, THREE.Mesh], way = ways[i]
      streak.visible = t > 0 && t < 1
      streak.position.copy(way).multiplyScalar(1.24 + (1 - t) * 2.6)
      streak.quaternion.setFromUnitVectors(UP, way)
      const hit = t - 1
      flash.visible = ring.visible = hit > 0 && hit < 1.3
      flash.position.copy(way).multiplyScalar(1.22); flash.scale.setScalar(0.45 + hit * 0.6); flash.material.opacity = Math.max(0, 1 - hit * 1.6)
      ring.position.copy(way).multiplyScalar(1.2); ring.quaternion.setFromUnitVectors(c.set(0, 0, 1), way); ring.scale.setScalar(0.05 + hit * 0.42); (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - hit * 0.75)
    })
  })
  return <group ref={all} visible={false}>{ways.map((_, i) => (
    <group key={i}>
      <mesh geometry={tail} raycast={() => null}><meshBasicMaterial color="#ff7a4a" toneMapped={false} {...additive} /></mesh>
      <sprite raycast={() => null}><spriteMaterial map={glowTexture()} color="#ffd2a0" {...additive} /></sprite>
      <mesh raycast={() => null}><ringGeometry args={[0.82, 1, 6]} /><meshBasicMaterial color="#7fe0ff" side={THREE.DoubleSide} {...additive} /></mesh>
    </group>
  ))}</group>
}

const hull = (() => {
  const part = (g: THREE.BufferGeometry, color: string) => { const n = g.index ? g.toNonIndexed() : g, col = new THREE.Color(color), count = n.getAttribute('position').count; return n.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: count }, () => col.toArray()).flat()), 3)) }
  return mergeGeometries([
    part(new THREE.BoxGeometry(0.26, 0.05, 0.12), '#dfe6ec'), part(new THREE.BoxGeometry(0.07, 0.07, 0.1).translate(0.14, 0.05, 0), '#ffffff'),
    ...['#3f86c8', '#e8b23c', '#4a9a6a'].map((color, i) => part(new THREE.BoxGeometry(0.06, 0.07, 0.1).translate(-0.09 + i * 0.066, 0.06, 0), color)),
    ...[-0.1, 0.1].flatMap((x) => [-0.07, 0.07].map((z) => part(new THREE.CylinderGeometry(0.018, 0.026, 0.05, 6).translate(x, -0.04, z), '#59616c'))),
  ])!
})()
/** A new version arrives: a freighter comes down on the land of its app, unloads and leaves. */
function Cargo({ where, bodyId, age }: { where: Whereabouts; bodyId: string; age: () => number }) {
  const ship = useRef<THREE.Group>(null), fire = useRef<THREE.Group>(null)
  useFrame(() => {
    const g = ship.current, home = where.home(bodyId), planet = home && where.planet(home), site = where.site(bodyId)
    if (!g) return
    g.visible = !!planet && !!site
    if (!planet || !site) return
    const t = age(), out = a.subVectors(site, planet.position).normalize(), smooth = THREE.MathUtils.smootherstep
    // Down for five seconds, three on the ground, and up again.
    const high = t < 5 ? 1 - smooth(t, 0, 5) : t < 8 ? 0 : smooth(t, 8, 12) * 1.15
    b.copy(out).multiplyScalar(planet.scale * (0.1 + high * 1.6)).addScaledVector(c.set(-out.z, 0.4, out.x), high * high * planet.scale * 1.2)
    g.position.copy(site).add(b)
    g.quaternion.setFromUnitVectors(UP, out)
    g.scale.setScalar(planet.scale * 1.15 * (1 - smooth(high, 0.85, 1.15)))
    fire.current?.children.forEach((s, i) => { const on = t < 5 || t > 8; (s as THREE.Sprite).material.opacity = on ? 0.8 : 0; s.scale.setScalar(0.09 + 0.025 * Math.sin(t * 40 + i)) })
  })
  return (
    <group ref={ship} visible={false}>
      <mesh geometry={hull} raycast={() => null}><meshStandardMaterial vertexColors flatShading roughness={0.7} emissive="#ffffff" emissiveIntensity={0.12} /></mesh>
      <group ref={fire}>{[-0.1, 0.1].flatMap((x) => [-0.07, 0.07].map((z) => <sprite key={`${x}${z}`} position={[x, -0.08, z]} raycast={() => null}><spriteMaterial map={glowTexture()} color="#7fd0ff" {...additive} /></sprite>))}</group>
    </group>
  )
}

/** What comes to a planet from outside, one at a time. */
export function Visitors({ where }: { where: Whereabouts }) {
  const event = useSky((s) => s.event), start = useRef({ id: 0, at: 0 })
  if (event && start.current.id !== event.id) start.current = { id: event.id, at: performance.now() }
  const age = () => (performance.now() - start.current.at) / 1000
  if (!event?.bodyId || reducedMotion()) return null
  if (event.kind === 'ward') return <Wards key={event.id} where={where} bodyId={event.bodyId} count={Math.min(5, event.count ?? 1)} age={age} />
  return event.kind === 'cargo' ? <Cargo key={event.id} where={where} bodyId={event.bodyId} age={age} /> : null
}

const dome = new THREE.SphereGeometry(1, 20, 7, 0, Math.PI * 2, 0, Math.PI / 2)
/** Over a machine that has a copy elsewhere. A shield with holes protects nothing. */
export function Shield({ good, size }: { good: boolean; size: number }) {
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uGood: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vP,vN,vV;void main(){vP=position;vN=normalize(normalMatrix*normal);vec4 m=modelViewMatrix*vec4(position,1.);vV=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
    fragmentShader: `uniform float uTime,uGood;varying vec3 vP,vN,vV;
      float h(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.71)))*43758.54);}
      void main(){float a=atan(vP.z,vP.x),rim=pow(max(0.,1.-abs(dot(vN,vV))),2.);
        float gx=abs(fract(a*2.5465)-.5),gy=abs(fract(vP.y*5.)-.5),grid=smoothstep(.44,.5,max(gx,gy));
        float cell=h(floor(vec3(a*2.5465,vP.y*5.,1.))),hole=step(.42,cell),wave=.5+.5*sin(vP.y*9.-uTime*1.6);
        vec3 c=uGood>.5?vec3(.35,.95,1.):vec3(1.,.45,.2);float body=uGood>.5?1.:hole*(.75+.25*sin(uTime*7.+cell*30.));
        gl_FragColor=vec4(c*(rim*1.2+grid*.9+.06+wave*.12*uGood)*body,1.);
#include <colorspace_fragment>
}` }), [])
  useEffect(() => () => material.dispose(), [material])
  useFrame(({ clock }) => { material.uniforms.uGood.value = Number(good); if (!reducedMotion()) material.uniforms.uTime.value = clock.elapsedTime })
  return <mesh geometry={dome} material={material} scale={size} raycast={() => null} />
}

const curtain = new THREE.CylinderGeometry(1, 1.12, 1, 40, 1, true).translate(0, 0.5, 0)
/** Over an app that sends a lot, a film for example: taller with more. */
export function Curtain({ bytes, size }: { bytes: number; size: number }) {
  const mesh = useRef<THREE.Mesh>(null), force = useRef(0)
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPower: { value: 0 } }, side: THREE.DoubleSide, ...additive,
    vertexShader: 'varying vec3 vP;uniform float uTime;void main(){vP=position;float a=atan(position.z,position.x);vec3 p=position;p.xz*=1.+.16*sin(a*3.+uTime*.7)+.07*sin(a*7.-uTime);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
    fragmentShader: `uniform float uTime,uPower;varying vec3 vP;void main(){float a=atan(vP.z,vP.x),y=vP.y;
      float rays=.45+.55*sin(a*22.+sin(a*4.+uTime)*3.+uTime*.6);vec3 c=mix(vec3(.2,1.,.65),vec3(.7,.35,1.),smoothstep(.2,.9,y));
      gl_FragColor=vec4(c*rays*smoothstep(0.,.08,y)*pow(max(0.,1.-y),1.5)*uPower,1.);
#include <colorspace_fragment>
}` }), [])
  useEffect(() => () => material.dispose(), [material])
  useFrame(({ clock }, dt) => {
    // 1 MB/s is a song or two, 30 MB/s the film of a cinema.
    const want = THREE.MathUtils.clamp((Math.log10(Math.max(1, bytes)) - 5.9) / 1.6, 0.15, 1)
    force.current += (want - force.current) * Math.min(1, dt)
    mesh.current?.scale.set(size, 0.12 + force.current * 0.36, size)
    material.uniforms.uPower.value = 0.5 + force.current * 0.7
    if (!reducedMotion()) material.uniforms.uTime.value = clock.elapsedTime
  })
  return <mesh ref={mesh} geometry={curtain} material={material} raycast={() => null} />
}

const PEAK = new THREE.Vector3(0.32, 0.86, 0.4).normalize()
const cone = new THREE.CylinderGeometry(0.035, 0.15, 0.17, 9, 1).translate(0, 0.05, 0)
/** On a machine with a GPU: it smokes and glows as that works. */
export function Volcano({ load }: { load: number }) {
  const lava = useRef<THREE.Sprite>(null), smoke = useRef<THREE.Group>(null), heat = useRef(0)
  const turn = useMemo(() => new THREE.Quaternion().setFromUnitVectors(UP, PEAK), [])
  useFrame(({ clock }, dt) => {
    heat.current += (load - heat.current) * Math.min(1, dt * 0.8)
    const t = reducedMotion() ? 0 : clock.elapsedTime, h = THREE.MathUtils.smoothstep(heat.current, 0.02, 0.6)
    if (lava.current) { lava.current.scale.setScalar(0.1 + h * 0.34 + Math.sin(t * 5) * 0.02 * h); lava.current.material.opacity = 0.12 + h * 0.88 }
    smoke.current?.children.forEach((s, i) => {
      const q = (t * (0.12 + h * 0.2) + i / 6) % 1, m = (s as THREE.Sprite).material
      s.position.set(Math.sin(i * 2.4 + q * 2) * 0.05 * q, 0.14 + q * (0.18 + h * 0.4), Math.cos(i * 2.4) * 0.05 * q)
      s.scale.setScalar(0.04 + q * 0.2); m.opacity = Math.sin(q * Math.PI) * h * 0.85; m.color.set(q < 0.25 ? '#ff8a4a' : '#8d8482')
    })
  })
  return (
    <group position={PEAK} quaternion={turn}>
      <mesh geometry={cone} raycast={() => null}><meshStandardMaterial color="#5a463f" flatShading roughness={1} /></mesh>
      <sprite ref={lava} position={[0, 0.15, 0]} raycast={() => null}><spriteMaterial map={glowTexture()} color="#ff5a1e" {...additive} /></sprite>
      <group ref={smoke}>{[0, 1, 2, 3, 4, 5].map((i) => <sprite key={i} raycast={() => null}><spriteMaterial map={cloudTexture()} transparent depthWrite={false} /></sprite>)}</group>
    </group>
  )
}

const HOT = new THREE.Color('#ff4a1c'), COLD = new THREE.Color('#2b1a18'), MENDED = new THREE.Color('#7fe8a4')
/** How long a crack takes to close, in seconds. */
const CLOSING = 2.4
/**
 * A fissure in the land of an app with a hole that matters. It lies still: only its glow breathes.
 * It goes dark while a new image waits for the scan, and draws together, with a green flash, once that finds nothing.
 */
export function Crack({ size, seed, mend }: { size: number; seed: number; mend?: Mend }) {
  const material = useRef<THREE.MeshBasicMaterial>(null), mesh = useRef<THREE.Mesh>(null), flash = useRef<THREE.Sprite>(null), heat = useRef(mend ? 0 : 1)
  const geometry = useMemo(() => {
    // Three arms from the middle, each a strip that bends at every step and ends in a point.
    const at: number[] = [], noise = (n: number) => Math.sin(seed * 0.37 + n * 12.9) * 0.5
    for (let arm = 0; arm < 3; arm++) {
      let x = 0, z = 0, turn = (arm * Math.PI * 2) / 3 + noise(arm)
      for (let i = 0, width = 0.17; i < 4; i++) {
        turn += (i % 2 ? 1 : -1) * (0.45 + noise(arm * 7 + i) * 0.5)
        const nx = x + Math.cos(turn) * 0.32, nz = z + Math.sin(turn) * 0.32, next = i === 3 ? 0 : width * 0.75, sx = -Math.sin(turn), sz = Math.cos(turn)
        at.push(x + sx * width, 0, z + sz * width, x - sx * width, 0, z - sz * width, nx + sx * next, 0, nz + sz * next, x - sx * width, 0, z - sz * width, nx - sx * next, 0, nz - sz * next, nx + sx * next, 0, nz + sz * next)
        x = nx; z = nz; width = next
      }
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  }, [seed])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ clock, camera }, dt) => {
    // Drawn over the hills it runs through, so it has to know by itself when it is behind the planet.
    if (mesh.current) { mesh.current.getWorldPosition(a); b.setFromMatrixColumn(mesh.current.matrixWorld, 1).normalize(); mesh.current.visible = b.dot(c.subVectors(camera.position, a).normalize()) > 0.2 }
    if (!mesh.current || !material.current || !flash.current) return
    const still = reducedMotion(), closing = mend?.phase !== 'closed' ? 0 : still ? 1 : Math.min(1, (performance.now() - mend.at) / 1000 / CLOSING)
    heat.current = still ? Number(!mend) : THREE.MathUtils.damp(heat.current, Number(!mend), 1.6, dt)
    material.current.color.copy(COLD).lerp(HOT, heat.current).lerp(MENDED, Math.min(1, closing * 4))
    material.current.opacity = 0.8 + (still ? 0.2 : 0.2 * Math.sin(clock.elapsedTime * 1.3 + seed) * heat.current)
    const left = size * (1 - THREE.MathUtils.smootherstep(closing, 0.1, 0.8))
    mesh.current.scale.set(left, 1, left)
    // It flares up as the last of the crack goes.
    const flare = Math.sin(THREE.MathUtils.clamp((closing - 0.45) / 0.55, 0, 1) * Math.PI)
    flash.current.visible = flare > 0.001 && mesh.current.visible
    flash.current.scale.setScalar(size * (0.6 + flare * 1.8)); flash.current.material.opacity = flare
    if (closing === 1) mesh.current.visible = false
  })
  return (
    <>
      <mesh ref={mesh} geometry={geometry} position-y={0.03} raycast={() => null}><meshBasicMaterial ref={material} transparent side={THREE.DoubleSide} toneMapped={false} depthWrite={false} depthTest={false} /></mesh>
      <sprite ref={flash} visible={false} position-y={0.06} raycast={() => null}><spriteMaterial map={glowTexture()} color={MENDED} toneMapped={false} {...additive} /></sprite>
    </>
  )
}

/** An update waits for an app here: one freighter holds in orbit, however many there are. */
export function Waiting() {
  const orbit = useRef<THREE.Group>(null)
  useFrame(({ clock }) => { if (orbit.current && !reducedMotion()) orbit.current.rotation.y = clock.elapsedTime * 0.12 })
  return <group rotation={[0.42, 0, -0.3]}><group ref={orbit}><mesh geometry={hull} position={[0, 0, 1.42]} scale={0.62} raycast={() => null}><meshStandardMaterial vertexColors flatShading roughness={0.7} emissive="#ffffff" emissiveIntensity={0.12} /></mesh></group></group>
}
