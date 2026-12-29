import { useFrame, useThree } from '@react-three/fiber'
import { MODELS } from '../../../shared/models.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { percent } from '../../../shared/rules/format.ts'
import { seeded } from '../../../shared/rules/random.ts'
import type { ModelName } from '../../../shared/models.ts'
import { detail } from '../../core/detail.ts'
import { birthdays, lasts, showerOn, useSky, type SkyKind } from '../../core/sky.ts'
import { boardInFocus, reducedMotion, useStore } from '../../core/store.ts'
import { anchors, Label, slack } from '../../scene/shared.tsx'
import { dotScale } from '../../scene/Headset.tsx'
import { usePlace } from '../../core/headset.ts'
import { cloudTexture, glowTexture } from '../planets/materials.ts'
import { shapeOf, shark } from './animals.ts'
import { bottom, type Bay, type Spot } from './bay.ts'
import { diver, JOINTS, lamps, footing } from './diver.ts'
import { Model, Piece, useSwap } from '../../scene/swap.tsx'
import { bronzes, temple } from './bronzes.ts'
import { choreAt } from './stroll.ts'
import { girl } from './girl.ts'
import { BRIM, LAMP, bathysphere, buildCity, garden, titan, buildSigns, buildWalls, picturesOf, signsOf, type Front, type Stack, type Wall, buildRocks, buildFloor, buildWreck, crate, onHull, radio, FACES, ROW, sandAt, starfish, submarine } from './props.ts'
import { LIES, furnish, relics, standing, TURNS, type Place, type Relic } from './solids.ts'
import { heads, probe, sailor, shellHouse, sunken, treasure, vending, type Shape } from './relics.ts'
import { Moray, peek, grottoOut } from './Residents.tsx'
import { extent } from './neon.ts'
import { shaded, type P } from './solid.ts'
import { CUT, glassMaterial, glowMaterial, sea, shaftMaterial, surfaceMaterial, surfMaterial } from './water.ts'
import { additive, air, bodies, bubble, cliff, cliffs, ease, hiding, leafy, metal, nothing, places, plane, reef, reefs, rocky, useDispose } from './shared.ts'
import { Stone } from './Stone.tsx'

const dummy = new THREE.Object3D(), a = new THREE.Vector3(), b = new THREE.Vector3(), smooth = THREE.MathUtils.smoothstep
const say = (text: string) => (e: { stopPropagation(): void; delta: number }) => { if (e.delta < slack()) { e.stopPropagation(); useSky.getState().say(text) } }

/** Glass, sand, weeds, the light from above and what floats in it. */
export function Water({ bay }: { bay: Bay }) {
  const { tank } = bay, high = tank.top - tank.floor, deep = tank.front - tank.back, mid = (tank.front + tank.back) / 2
  // On a narrow screen the overview is taken from before the front glass. The water goes on to there, or one would see where it ends.
  const place = usePlace(), on = useStore((s) => s.phase !== 'intro') && !place ? 260 : 0
  const parts = useMemo(() => buildFloor(bay), [bay])
  useEffect(() => () => { parts.floor.dispose(); parts.cut.dispose(); parts.weeds.dispose(); parts.stones.dispose(); parts.garden.dispose() }, [parts])
  const glass = useDispose(useMemo(() => glassMaterial(tank.floor, tank.top), [tank.floor, tank.top])), top = useDispose(useMemo(surfaceMaterial, [])), shaft = useDispose(useMemo(shaftMaterial, []))
  const snow = useDispose(useMemo(() => { const r = seeded(3), n = detail.light ? 350 : 1100, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([(r() * 2 - 1) * tank.x * 0.8, r() * tank.top, -bay.half.z - 15 + r() * (bay.half.z * 2 + 70)], i * 3); return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)) }, [bay, tank]))
  const flakes = useDispose(useMemo(() => new THREE.ShaderMaterial({ ...additive, uniforms: { uTime: sea.time, uScale: { value: 1 }, uTop: { value: 1 } },
    vertexShader: 'uniform float uTime,uScale,uTop;varying float vA;void main(){vec3 p=position;p.y=mod(p.y-uTime*(.12+fract(p.x*7.)*.2),uTop);p.x+=sin(uTime*.3+p.z)*.8;vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;vA=smoothstep(2.,12.,-m.z)*(1.-smoothstep(50.,110.,-m.z));gl_PointSize=uScale*min(5.,70./-m.z)*(.6+fract(p.z*13.));}',
    fragmentShader: 'varying float vA;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(.5,.85,.85)*vA*.4*(1.-smoothstep(.3,1.,r)),1.);\n#include <colorspace_fragment>\n}' }), []))
  flakes.uniforms.uTop.value = tank.top
  // The ceiling of the water hides the room behind it, but not the lighthouse, which is drawn after it: so it leaves no depth. The walls do, on the way in, because the room is behind them.
  const cap = useDispose(useMemo(() => { const m = glassMaterial(tank.floor, tank.top); m.transparent = true; m.depthWrite = false; return m }, [tank.floor, tank.top])), waves = useRef<THREE.Mesh>(null)
  glass.depthWrite = !!place || !on
  useFrame(({ gl, camera }) => {
    flakes.uniforms.uScale.value = dotScale(gl)
    // From above, as on a table, the waves cover what is under them. From below one looks through them.
    if (waves.current?.parent) top.depthWrite = waves.current.parent.worldToLocal(camera.getWorldPosition(b)).y > tank.top - BRIM
  })
  const shafts = useMemo(() => { const r = seeded(11); const span = tank.x > bay.half.x + 20 ? bay.half.x * 2.6 : tank.x * 2 - 46; const n = detail.light ? 4 : 9; return Array.from({ length: n }, (_, i) => ({ x: (i / (n - 1) - 0.5) * span + r() * 6, z: -bay.half.z - 8 + r() * (bay.half.z * 2 + 14), w: 14 + r() * 16, lean: 0.25 + r() * 0.12 })) }, [bay])
  return (
    <>
      <mesh material={[glass, glass, cap, glass, glass, glass]} renderOrder={-3} position={[0, (tank.top + tank.floor) / 2, mid + on / 2]} scale={[tank.x * 2, high, deep + on]} raycast={nothing}><boxGeometry /></mesh>
      <mesh ref={waves} material={top} renderOrder={-2} position={[0, tank.top - BRIM, mid + on / 2]} rotation={[Math.PI / 2, 0, 0]} scale={[tank.x * 2, deep + on, 1]} geometry={plane} raycast={nothing} />
      <Stone geometry={parts.floor} material={rocky} raycast={nothing} /><mesh geometry={parts.cut} raycast={nothing}><meshBasicMaterial vertexColors fog={false} color="#8fa3a0" /></mesh><mesh geometry={parts.stones} material={rocky} raycast={nothing} /><Stone geometry={parts.garden} material={reef} halves={reefs} raycast={nothing} /><mesh geometry={parts.weeds} material={leafy} raycast={nothing} frustumCulled={false} />
      {shafts.map((s, i) => <mesh key={i} geometry={plane} material={shaft} position={[s.x, tank.top * 0.44, s.z]} rotation={[0, 0.15, s.lean]} scale={[s.w, tank.top * 1.2, 1]} raycast={nothing} renderOrder={3} />)}
      <points geometry={snow} material={flakes} raycast={nothing} frustumCulled={false} />
    </>
  )
}

/** Aft and forward of where the hull is broken. */
const star = (i: number) => { const [x, y, z] = onHull(0.145 - (i % 2) * 0.07, i < 4 ? -0.36 + i * 0.036 : 0.02 + (i - 4) * 0.055); return new THREE.Vector3(x + 0.004, y, z) }
/** The physical machine. Everything that swims above it stops with it. */
export function Wreck({ spot }: { spot: Spot }) {
  const host = useStore((s) => s.view.host)!, mains = useStore((s) => s.universe?.power), away = useStore((s) => !!boardInFocus(s)), clear = useStore((s) => s.phase !== 'intro'), stars = useStore((s) => Math.min(10, Math.floor((s.universe?.streakDays ?? 0) / 10)))
  const dead = host.status === 'down', battery = !!mains?.battery, { hull, ports } = useMemo(buildWreck, []), lamps = useRef<THREE.Group>(null), long = spot.r * 2.1
  useDispose(hull)
  useFrame(({ clock }) => { const t = reducedMotion() ? 0 : clock.elapsedTime; lamps.current?.children.forEach((s, i) => { (s as THREE.Sprite).material.opacity = dead ? 0 : battery ? 0.45 + 0.3 * Math.sin(t * 1.4) : 0.8 + 0.12 * Math.sin(t * 7 + i * 3) }) })
  const go = () => useStore.getState().travel({ boardId: host.id })
  return (
    <>
      <group position={[spot.x, spot.y - 0.5, spot.z]} rotation={[0.03, -Math.PI / 2 - 0.12, 0]}>
        <group rotation={[0, 0, 0.17]} scale={long}>
          <Stone geometry={hull} material={cliff} halves={cliffs} grow={long} onClick={(e) => { if (e.delta < slack()) { e.stopPropagation(); go() } }} onPointerOver={() => { document.body.style.cursor = 'pointer' }} onPointerOut={() => { document.body.style.cursor = '' }} />
          <Moray long={long} />
          <group ref={lamps}>{ports.map(([x, y, z], i) => <sprite key={i} position={[x + 0.012, y, z]} scale={0.085} raycast={nothing}><spriteMaterial map={glowTexture()} color={battery ? '#ff2f14' : '#ffc35c'} {...additive} /></sprite>)}</group>
          {/* A starfish for every ten days without a gap in the readings. */}
          {Array.from({ length: stars }, (_, i) => <mesh key={i} geometry={starfish()} material={rocky} position={star(i)} rotation={[0, Math.PI / 2, i]} scale={0.021} raycast={nothing} />)}
        </group>
        {clear && !away && <Label center position={[6, 0.4, 0]} zIndexRange={[9, 0]}><button className="board-label host aq-host" data-board={host.id} data-dead={dead} onClick={go}><b>{host.name}</b><small>{dead ? 'stopped' : battery ? `on battery${mains?.charge !== undefined ? ` ${percent(mains.charge)}` : ''}` : 'one physical machine'}</small></button></Label>}
      </group>
    </>
  )
}
/** It lives in the wreck, and looks out more often when the nodes work harder. */

/** Attacks that were turned away: sharks that run into the guard. */
function Sharks({ id, count, age }: { id: string; count: number; age: () => number }) {
  const all = useRef<THREE.Group>(null), shape = useDispose(useMemo(shark, [])), material = useDispose(useMemo(() => new THREE.MeshStandardMaterial({ color: '#4d5a6a', vertexColors: true, flatShading: true, side: THREE.DoubleSide }), []))
  useFrame(() => {
    const at = places.get(id)
    if (!all.current) return
    all.current.visible = !!at
    if (!at) return
    all.current.position.copy(at.position); all.current.scale.setScalar(at.scale)
    all.current.children.forEach((g, i) => {
      const [fish, flash, ring] = g.children as [THREE.Mesh, THREE.Sprite, THREE.Mesh], t = (age() - i * 0.8) / 1.5, w = 0.9 + i * 1.15, hit = t - 1
      const d = t < 1 ? 1.75 + (1 - Math.max(0, t)) * 4 : 1.75 + hit * 4.5
      a.set(Math.cos(w), 0.45, Math.sin(w)).normalize()
      fish.visible = t > 0 && t < 2.4; fish.position.copy(a).multiplyScalar(d); fish.lookAt(at.position); if (hit > 0) fish.rotateY(Math.PI * smooth(hit, 0, 0.25))
      fish.scale.setScalar(1.5 * (1 - smooth(t, 1.9, 2.4)) + 1e-4)
      flash.visible = ring.visible = hit > 0 && hit < 0.9
      flash.position.copy(a).multiplyScalar(1.6); flash.scale.setScalar(0.5 + hit); flash.material.opacity = Math.max(0, 1 - hit * 1.4)
      ring.position.copy(flash.position); ring.quaternion.setFromUnitVectors(b.set(0, 0, 1), a); ring.scale.setScalar(0.1 + hit * 0.9); (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - hit)
    })
  })
  return <group ref={all}>{Array.from({ length: count }, (_, i) => <group key={i}><mesh geometry={shape} material={material} raycast={nothing} /><sprite raycast={nothing}><spriteMaterial map={glowTexture()} color="#9ff0ff" {...additive} /></sprite><mesh raycast={nothing}><ringGeometry args={[0.85, 1, 6]} /><meshBasicMaterial color="#7fe0ff" side={THREE.DoubleSide} {...additive} /></mesh></group>)}</group>
}
/** A new version arrives: the boat comes down to its app, leaves a crate and goes. */
function Delivery({ bodyId, home, age }: { bodyId: string; home: string; age: () => number }) {
  const boat = useRef<THREE.Group>(null), box = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const at = anchors.get(`${bodyId}@${home}`), t = age(), g = boat.current
    if (!g || !box.current) return
    g.visible = box.current.visible = !!at
    if (!at) return
    const inn = 1 - THREE.MathUtils.smootherstep(t, 0, 5), out = THREE.MathUtils.smootherstep(t, 8, 12.8), d = inn + out
    g.position.set(at.x - inn * 22 + out * 24, at.y + 2 + d * d * 9, at.z + 1 + d * 3); g.rotation.set(-out * 0.3 + inn * 0.3, Math.PI / 2, 0); g.scale.setScalar(2.1)
    const fall = smooth(t, 5.2, 7.6); box.current.position.set(at.x, at.y + 1.6 - fall * 2, at.z + 1); box.current.rotation.y = fall * 1.4; box.current.visible = t > 4.6; box.current.scale.setScalar(1.3 * (1 - smooth(t, 11.6, 12.8)))
  })
  return <><group ref={boat}><Model name="delivery" skins={STONE}><mesh geometry={submarine()} material={rocky} raycast={nothing} /></Model><sprite position={[0, 0, 0.75]} scale={1.2} raycast={nothing}><spriteMaterial map={glowTexture()} color="#fff0b0" {...additive} /></sprite></group><mesh ref={box} geometry={crate()} material={rocky} raycast={nothing} /></>
}
/** A dragon of light, once a day at most: a daily job is done. */
function Dragon({ bay, age }: { bay: Bay; age: () => number }) {
  const mesh = useRef<THREE.InstancedMesh>(null), N = 90, head = useRef<THREE.Sprite>(null), way = useMemo(() => (Math.random() < 0.5 ? 1 : -1), [])
  useEffect(() => { const c = new THREE.Color(); for (let i = 0; i < N; i++) mesh.current?.setColorAt(i, c.setHSL(0.47 + (i / N) * 0.33, 0.95, 0.62)) }, [])
  useFrame(() => {
    const t = age(), p = t / lasts.comet, X = bay.half.x + 22
    for (let i = 0; i < N; i++) {
      const s = p * 1.45 - i * 0.0052, x = way * (s * 2 - 1) * X, y = bay.high * 0.52 + Math.sin(s * 13) * 2.6, z = 8 + Math.cos(s * 10) * 4.5, size = (i < 3 ? 0.85 : 0.72 * (1 - i / N)) * smooth(p, 0, 0.06) * (1 - smooth(p, 0.92, 1))
      dummy.position.set(x, y, z); dummy.rotation.set(0, Math.atan2(way * 2 * X, -45 * Math.sin(s * 10)), i * 0.3)
      dummy.scale.set(size, i % 6 ? size : size * 2.1, size * Math.max(1, X * 0.015)); dummy.updateMatrix(); mesh.current?.setMatrixAt(i, dummy.matrix)
      if (!i && head.current) { head.current.position.set(x, y, z); head.current.material.opacity = size }
    }
    dummy.rotation.set(0, 0, 0)
    dummy.scale.setScalar(1)
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true
  })
  return <><instancedMesh ref={mesh} args={[undefined, undefined, N]} frustumCulled={false} raycast={nothing}><octahedronGeometry args={[1, 0]} /><meshBasicMaterial toneMapped={false} fog={false} /></instancedMesh><sprite ref={head} scale={7} raycast={nothing}><spriteMaterial map={glowTexture()} color="#6ff0ff" {...additive} fog={false} /></sprite></>
}
const BLOOM = `float r=length(vP),t=uTime,q=atan(vP.y,vP.x);float flash=exp(-t*.42)*smoothstep(0.,.5,t);c+=mix(vec3(1.),uColor,.5)*(exp(-r*30.)*3.+exp(-r*7.)*.6)*flash;
  float R=.1+.62*(1.-exp(-t*.2));float petals=.6+.4*cos(q*8.+t*.3);float body=(1.-smoothstep(.55,1.,r/max(.01,R*petals)))*smoothstep(0.,.3,r/max(.01,R*petals));c+=uColor*body*.3*exp(-t*.18);float shell=exp(-sq((r-R*petals)/(.03+R*.09)));c+=mix(uColor,vec3(.3,1.,.9),smoothstep(.2,.7,r))*shell*(.45+.55*n2(vec2(q*7.,r*12.)))*exp(-t*.18)*1.1*(1.-smoothstep(.85,1.,r));`
/** Something begins, or is well again: a flower of light opens over it. */
function Bloom({ bodyId, color, bay, age }: { bodyId?: string; color: string; bay: Bay; age: () => number }) {
  const mesh = useRef<THREE.Mesh>(null), material = useDispose(useMemo(() => glowMaterial(BLOOM), []))
  useFrame(({ camera }) => { const home = bodyId && useStore.getState().view.homes.get(bodyId)?.[0], at = home && anchors.get(`${bodyId}@${home}`), t = age(); if (!mesh.current) return; if (at) mesh.current.position.copy(at).setY(at.y + 5); else mesh.current.position.set(0, 14, -bay.half.z * 0.3); mesh.current.quaternion.copy(camera.quaternion); material.uniforms.uTime.value = t; material.uniforms.uColor.value.set(color); material.uniforms.uPower.value = 1 - smooth(t, lasts.nova - 3, lasts.nova) })
  return <mesh ref={mesh} geometry={plane} material={material} scale={24} raycast={nothing} frustumCulled={false} />
}
/** Light that rains from the surface: now and then a drop, and many on the nights of the real showers. */
function Rain({ bay, often }: { bay: Bay; often: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null), drops = useMemo(() => Array.from({ length: 14 }, () => ({ at: -1, x: 0, z: 0 })), [])
  useFrame(({ clock }) => {
    const now = clock.elapsedTime
    drops.forEach((d, i) => { if (d.at < 0) d.at = now + Math.random() * often * 14; const t = (now - d.at) / 5; if (t > 1) { d.at = now + Math.random() * often * 22; d.x = (Math.random() * 2 - 1) * (bay.half.x + 12); d.z = (Math.random() * 2 - 1.2) * bay.half.z } const on = t > 0 && t < 1 && d.x; dummy.position.set(d.x + Math.sin(t * 6 + i) * 0.7, bay.tank.top * (1 - t * 0.85), d.z); dummy.scale.set(0.09, 0.5, 0.09).multiplyScalar(on ? Math.sin(t * Math.PI) * 1.7 : 1e-4); dummy.updateMatrix(); mesh.current?.setMatrixAt(i, dummy.matrix) })
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[bubble, undefined, 14]} frustumCulled={false} raycast={nothing}><meshBasicMaterial color="#bdfcff" toneMapped={false} fog={false} /></instancedMesh>
}
/** Something large, far off, above the towers. Nobody has seen all of it. */
function Leviathan({ bay, age }: { bay: Bay; age: () => number }) {
  const all = useRef<THREE.Group>(null), way = useMemo(() => (Math.random() < 0.5 ? 1 : -1), []), breathes = useMemo(() => Math.random() < 0.5, []), shape = useDispose(useMemo(() => shaded(shapeOf('plesiosaur').clone()), []))
  // So much water lies between that little of its colours arrives. The paddles beat slowly.
  const { skin, beat } = useMemo(() => { const beat = { value: 0 }, skin = new THREE.MeshBasicMaterial({ vertexColors: true, color: '#86aab4', transparent: true, fog: false, side: THREE.DoubleSide }); skin.onBeforeCompile = (s) => { s.uniforms.uBeat = beat; s.vertexShader = `attribute vec3 sway;uniform float uBeat;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed+=sway*uBeat;') }; return { skin, beat } }, [])
  useDispose(skin)
  useFrame(() => { const p = age() / lasts.probe; if (!all.current) return; beat.value = reducedMotion() ? 0 : Math.sin(age() * 1.3) * 1.2; // It has lungs: on some of its rounds it puts its head out, and no more than that, for a few breaths.
    const up = breathes ? smooth(p, 0.33, 0.43) * (1 - smooth(p, 0.57, 0.67)) : 0
    all.current.position.set(way * (p * 2 - 1) * bay.tank.x * 0.92, bay.tank.top - 12 + Math.sin(p * 5) + up * 1.2, bay.tank.back + 19); all.current.rotation.set(-0.2 * up, way * Math.PI / 2, Math.sin(age() * 0.4) * 0.05, 'YXZ'); all.current.children.forEach((m, i) => { if (i) m.position.y = 9.7 + beat.value * 0.72; if (m instanceof THREE.Mesh) (m.material as THREE.Material).opacity = Math.min(1, Math.max(0, Math.sin(p * Math.PI)) ** 0.4 * 1.25) }) })
  return <group ref={all}><mesh geometry={shape} material={skin} scale={34} onClick={say('It did not look at you. That is good.')} />{[-1, 1].map(side => <mesh key={side} position={[side * 1.85, 9.7, 21.35]} geometry={bubble} scale={0.34} raycast={nothing}><meshBasicMaterial color="#e8d9a0" transparent fog={false} /></mesh>)}</group>
}
/** Somebody looks in from the room. */
function Cat({ bay, age }: { bay: Bay; age: () => number }) {
  const all = useRef<THREE.Group>(null), shape = useDispose(useMemo(() => { const s = new THREE.Shape(); s.moveTo(-1, -1.4); s.quadraticCurveTo(-1.25, 0.1, -0.92, 0.55); s.lineTo(-0.86, 1.35); s.lineTo(-0.36, 0.86); s.quadraticCurveTo(0, 0.95, 0.36, 0.86); s.lineTo(0.86, 1.35); s.lineTo(0.92, 0.55); s.quadraticCurveTo(1.25, 0.1, 1, -1.4); return new THREE.ShapeGeometry(s) }, []))
  useFrame(() => { const t = age(), p = t / lasts.probe, up = smooth(p, 0, 0.12) * (1 - smooth(p, 0.88, 1)); if (!all.current) return; all.current.position.set(bay.half.x * 0.42, bay.high * 0.62 - 32 + up * 32, bay.tank.back + 1.5); const [, l, r, x, y] = all.current.children, blink = t % 7 < 0.16 ? 0.05 : 1, look = Math.sin(t * 0.35) * 0.09; l.scale.set(0.2, 0.15 * blink, 1); r.scale.set(0.2, 0.15 * blink, 1); x.position.x = -0.42 + look; y.position.x = 0.42 + look; x.scale.y = y.scale.y = 0.14 * blink })
  return <group ref={all} scale={11}><mesh geometry={shape} onClick={say('It has been there for hours. It wants the whale.')}><meshBasicMaterial color="#02151f" fog={false} side={THREE.DoubleSide} /></mesh>{[-0.42, 0.42].map((x) => <mesh key={x} position={[x, 0.22, 0.02]} raycast={nothing}><circleGeometry args={[1, 24]} /><meshBasicMaterial color="#d8f04a" fog={false} toneMapped={false} /></mesh>)}{[-0.42, 0.42].map((x) => <mesh key={`p${x}`} position={[x, 0.22, 0.03]} scale={[0.04, 0.14, 1]} raycast={nothing}><circleGeometry args={[1, 16]} /><meshBasicMaterial color="#04100a" fog={false} /></mesh>)}</group>
}

/** What the drill throws up: a cloud that hangs over the hole and drifts off, and grains that fall back. `at.w` is how hard it digs. */
function Dust({ at }: { at: THREE.Vector4 }) {
  const puffs = useRef<THREE.Group>(null), grains = useRef<THREE.InstancedMesh>(null), born = useRef(Array.from({ length: 22 }, () => ({ age: 9, k: 0, x: 0, y: 0, z: 0 }))), next = useRef({ n: 0, wait: 0 }), N = 18
  useFrame(({ clock }, dt) => {
    const d = Math.min(dt, 0.1), t = clock.elapsedTime, q = next.current; q.wait -= d
    if (at.w > 0.6 && q.wait < 0) { const p = born.current[q.n++ % 22]; p.age = 0; p.k = at.w; p.x = at.x; p.y = at.y; p.z = at.z; q.wait = 0.19 }
    puffs.current?.children.forEach((m, i) => { const p = born.current[i], k = p.age / 4.2, s = m as THREE.Sprite; p.age += d; s.visible = k < 1; if (!s.visible) return; const a = i * 2.4; s.position.set(p.x + Math.cos(a) * (0.2 + k * 1.3) + k * 0.7, p.y + 0.15 + (1 - (1 - k) ** 2) * 1.5, p.z + Math.sin(a) * (0.2 + k * 1.1)); s.scale.setScalar(1.2 + k * 3); s.material.opacity = Math.min(1, k * 7) * (1 - k) * (i % 2 ? 1 : 0.5) * p.k })
    const m = grains.current; if (!m) return
    m.visible = at.w > 0.6; if (m.visible) { for (let i = 0; i < N; i++) { const k = (t * 1.1 + i / N) % 1, a = i * 2.4 + Math.floor(t * 1.1 + i / N) * 1.7, r = 0.15 + k * (0.7 + (i % 4) * 0.2); dummy.position.set(at.x + Math.cos(a) * r, at.y + Math.sin(k * Math.PI) * (0.5 + (i % 3) * 0.25), at.z + Math.sin(a) * r); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(0.06 + (i % 3) * 0.025); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix) } dummy.scale.setScalar(1); m.instanceMatrix.needsUpdate = true }
  })
  return <><group ref={puffs}>{born.current.map((_, i) => <sprite key={i} visible={false} raycast={nothing}><spriteMaterial map={i % 2 ? cloudTexture() : glowTexture()} color="#cfc09a" transparent depthWrite={false} opacity={0} /></sprite>)}</group><instancedMesh ref={grains} args={[bubble, undefined, N]} visible={false} frustumCulled={false} raycast={nothing}><meshStandardMaterial color="#a4966f" flatShading /></instancedMesh></>
}

/**
 * Sand that a boot throws up where it comes down: a low ring of cloud, and some grains. It stays under the knee and hides nobody.
 * `at`: a place for each of the two feet, of which `w` says how hard it has just come down. One mesh, moved by the graphics card, and drawn only while there is sand in the water.
 */
const RING = 9, GRAINS = 10
const seats = () => {
  const g = new THREE.InstancedBufferGeometry(); g.index = plane.index; g.setAttribute('position', plane.getAttribute('position')); g.setAttribute('uv', plane.getAttribute('uv'))
  g.setAttribute('seat', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: 2 * (RING + GRAINS) }, (_, i) => [Math.floor(i / (RING + GRAINS)), i % (RING + GRAINS)]).flat()), 2))
  return g
}
function Steps({ at }: { at: THREE.Vector4[] }) {
  const mesh = useRef<THREE.Mesh>(null), shape = useDispose(useMemo(seats, [])), sand = useDispose(useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uMap: { value: cloudTexture() }, uLight: sea.light, /** Where, and since when. */ uFoot: { value: [new THREE.Vector4(0, 0, 0, 9), new THREE.Vector4(0, 0, 0, 9)] }, uHard: { value: [0, 0] } },
    vertexShader: `attribute vec2 seat;uniform vec4 uFoot[2];uniform float uHard[2];varying vec2 vUv;varying float vA,vGrain;
      void main(){int f=int(seat.x+.5);float n=seat.y,age=uFoot[f].w,k,size,a,away;vec3 p=uFoot[f].xyz;vUv=uv;vGrain=step(${RING}.-.5,n);
        if(vGrain<.5){k=age/(1.7+mod(n,3.)*.35);size=.8+k*1.1;a=n/${RING}.*6.2832+mod(n,2.)*.3;away=.4+(1.-(1.-k)*(1.-k))*(.6+mod(n,3.)*.2);p.y+=size*.34;vA=min(1.,k*9.)*(1.-k)*uHard[f];}
        else{k=age/.8;size=.07+mod(n,3.)*.025;a=n*2.4+seat.x;away=.35+k*(.5+mod(n,4.)*.15);p.y+=sin(k*3.1416)*(.25+mod(n,3.)*.12);vA=1.;}
        if(k>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
        p.xz+=vec2(cos(a),sin(a))*away;vec4 m=modelViewMatrix*vec4(p,1.);m.xy+=position.xy*size*length(modelViewMatrix[0].xyz);gl_Position=projectionMatrix*m;}`,
    fragmentShader: `uniform sampler2D uMap;uniform float uLight;varying vec2 vUv;varying float vA,vGrain;
      void main(){float a=vA;vec3 c=vec3(.79,.67,.41);if(vGrain>.5){if(abs(vUv.x-.5)+abs(vUv.y-.5)>.5)discard;c=vec3(.42,.34,.18)*(.7+.6*vUv.y);}else a*=texture2D(uMap,vUv).a;
        gl_FragColor=vec4(c*(.25+.75*uLight),a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
  }), []))
  useFrame((_, dt) => {
    const { uFoot: { value: feet }, uHard: { value: hard } } = sand.uniforms
    at.forEach((p, f) => { feet[f].w += Math.min(dt, 0.1); if (p.w > 0.3) { feet[f].set(p.x, p.y, p.z, 0); hard[f] = p.w }; p.w = 0 })
    if (mesh.current) mesh.current.visible = Math.min(feet[0].w, feet[1].w) < 2.4
  })
  return <mesh ref={mesh} geometry={shape} material={sand} visible={false} frustumCulled={false} raycast={nothing} />
}

/** Yellow eyes: all is well. Red: somebody is attacking. Green: it has noticed you, and does not mind. */
/** It has a day of its own, see `CHORES`: some heavy steps along its round, then it bores into the sand, looks about, sees to its drill, or stares back. */
function Guardian({ bay }: { bay: Bay }) {
  const all = useRef<THREE.Group>(null), trunk = useRef<THREE.Group>(null), legs = useRef<(THREE.Group | null)[]>([]), arm = useRef<THREE.Group>(null), sleeve = useRef<THREE.Group>(null), drill = useRef<THREE.Group>(null), glass = useDispose(useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffd23f', toneMapped: false }), [])), glow = useRef<THREE.SpriteMaterial>(null)
  const swap = useSwap('diver'), joints = { hip: swap?.at.leg ?? JOINTS.hip, shoulder: swap?.at.arm ?? JOINTS.shoulder, sleeve: swap?.at.sleeve ?? [-JOINTS.shoulder[0], JOINTS.shoulder[1], JOINTS.shoulder[2]] as const, drill: swap?.at.drill ?? JOINTS.drill, glow: swap?.at.glow ?? JOINTS.glow }, hip = joints.hip[1], skins = useMemo(() => ({ theme: rocky, lamp: glass }), [glass])
  const sole = useMemo(() => { const leg = swap?.parts.leg; return leg ? new THREE.Box3().setFromObject(leg) : new THREE.Box3().setFromBufferAttribute(diver.leg().getAttribute('position') as THREE.BufferAttribute) }, [swap])
  const near = useRef(false), color = useMemo(() => new THREE.Color(), []), go = useRef({ a: 2.2, pace: 1, step: 0, yaw: 0, spin: 0, day: 0, dig: 0, check: 0, bore: 0 }), SIZE = 1.45, dust = useMemo(() => new THREE.Vector4(), []), prints = useMemo(() => [new THREE.Vector4(), new THREE.Vector4()], []), aloft = useRef([false, false])
  const shape = useMemo(() => ({ at: new THREE.Vector3(), r: 2.1 }), [])
  useEffect(() => { bodies.set('diver', shape); return () => { bodies.delete('diver') } }, [shape, bay])
  useFrame(({ clock, camera }, dt) => {
    const g = all.current, s = go.current, calm = reducedMotion(), t = calm ? 0 : clock.elapsedTime, d = calm ? 0 : Math.min(dt, 0.1), angry = useSky.getState().event?.kind === 'ward', { x: mx, z: mz, rx, rz } = standing(bay).walk
    if (!g) return
    // Whoever disturbs it finds it where it was, and it goes on from there.
    const stop = near.current || angry; if (!stop) s.day += d
    const { kind, since } = choreAt(s.day), does = stop ? 'watch' : kind
    s.pace += (Number(does === 'walk') - s.pace) * ease(does === 'walk' ? 0.9 : 1.6, dt); s.dig += (Number(does === 'drill') - s.dig) * ease(1.1, dt); s.check += (Number(does === 'check') - s.check) * ease(1.3, dt)
    // The same length of step everywhere on the oval.
    const speed = Math.hypot(Math.sin(s.a) * rx, Math.cos(s.a) * rz), v = 0.46 * s.pace * (0.55 + 0.9 * Math.sin(s.step) ** 2); s.a += (v / speed) * d; s.step += 0.46 * s.pace * d * 2.5
    const x = mx + Math.cos(s.a) * rx, z = mz + Math.sin(s.a) * rz, ahead = Math.atan2(-Math.sin(s.a) * rx, Math.cos(s.a) * rz), to = does === 'watch' ? Math.atan2(camera.position.x - x, camera.position.z - z) : does === 'look' ? ahead + Math.sin(since * 1.05) * 0.9 : ahead
    let turn = (to - s.yaw) % (Math.PI * 2); if (turn > Math.PI) turn -= Math.PI * 2; else if (turn < -Math.PI) turn += Math.PI * 2
    s.yaw += turn * ease(0.9, dt)
    // It turns only once the point is on the sand, and stutters where the ground is hard.
    s.bore += (Number(angry || (s.dig > 0.85 && does === 'drill') || (s.check > 0.8 && since % 2.2 < 0.7)) - s.bore) * ease(3, dt); s.spin += d * s.bore * (angry ? 26 : 17 + Math.sin(t * 5) * 4)
    const w = Math.sin(s.step), k = s.pace, SIN = Math.sin(s.yaw), COS = Math.cos(s.yaw), sand = (q: number, p: number) => sandAt(bay, x + (q * COS + p * SIN) * SIZE, z + (p * COS - q * SIN) * SIZE)
    // Each foot stands on the sand that is under it, see `footing`. The end of the boot that reaches lowest looks for the ground.
    const feet = [0, 1].map((i) => { const q = (i ? w : -w) * 0.5 * k, { up, z: reach } = footing(q, hip, sole.min.z, sole.max.z); return { x: (i ? -1 : 1) * joints.hip[0], z: joints.hip[2] + reach, up } }), under = feet.map((f) => sand(f.x, f.z)), mean = (under[0] + under[1]) / 2
    g.position.set(x, mean, z); g.rotation.y = s.yaw; shape.at.set(x, g.position.y + 2, z)
    legs.current.forEach((l, i) => { if (!l) return; const q = i ? -w : w, up = Math.max(0, i ? -Math.cos(s.step) : Math.cos(s.step)); l.rotation.x = -q * 0.5 * k; if (up > 0) aloft.current[i] = true; else if (aloft.current[i]) { aloft.current[i] = false; const f = feet[i]; prints[i].set(x + (f.x * COS + f.z * SIN) * SIZE, under[i], z + (f.z * COS - f.x * SIN) * SIZE, calm ? 0 : k) }; l.position.y = feet[i].up + up * 0.13 * k + (under[i] - mean) / SIZE })
    // It rolls from one foot to the other, and breathes.
    trunk.current?.position.set(0, Math.abs(w) * -0.05 * k + Math.sin(t * 1.3) * 0.012, 0); const shake = s.dig * s.bore
    trunk.current?.rotation.set(0.1 + (angry ? 0.12 : 0) + s.dig * 0.27 + shake * (Math.sin(t * 31) * 0.006 + Math.sin(t * 1.7) * 0.025), w * 0.09 * k + s.check * 0.22, Math.cos(s.step) * 0.055 * k + shake * Math.sin(t * 27) * 0.006)
    if (arm.current) arm.current.rotation.set(w * 0.4 * k - s.dig * 0.5 - s.check * 1.0, 0, 0.16 - s.check * 0.3)
    if (sleeve.current) sleeve.current.rotation.set((angry ? -0.75 : -0.12) * (1 - s.dig) - w * 0.22 * k + s.dig * 0.8 - s.check * 0.75, s.check * 0.35, -0.14)
    if (drill.current) { drill.current.rotation.z = s.spin; a.set(0, 0, 1.25); drill.current.localToWorld(a); dust.set(a.x, sandAt(bay, a.x, a.z), a.z, calm ? 0 : shake) }
    color.set(angry ? '#ff2a12' : near.current ? '#5dff8a' : '#ffd23f'); glass.color.lerp(color, ease(6, dt)); glow.current?.color.copy(glass.color)
  })
  return <><Dust at={dust} /><Steps at={prints} /><group ref={all} scale={SIZE} onClick={say('The caretaker. The glass does not clean itself.')} onPointerOver={() => { near.current = true }} onPointerOut={() => { near.current = false }}>
    {[1, -1].map((x, i) => <group key={x} ref={(g) => { legs.current[i] = g }} position={[x * joints.hip[0], hip, joints.hip[2]]}><Piece swap={swap} part="leg" skins={skins}><mesh geometry={diver.leg()} material={rocky} /></Piece></group>)}
    <group ref={trunk}>
      <Piece swap={swap} part="body" skins={skins}><mesh geometry={diver.body()} material={rocky} /><mesh geometry={lamps()} material={glass} raycast={nothing} /></Piece>
      <group ref={arm} position={joints.shoulder}><Piece swap={swap} part="arm" skins={skins}><mesh geometry={diver.arm()} material={rocky} /></Piece></group>
      <group ref={sleeve} position={joints.sleeve}><Piece swap={swap} part="sleeve" skins={skins}><mesh geometry={diver.sleeve()} material={rocky} /></Piece><group ref={drill} position={joints.drill}><Piece swap={swap} part="drill" skins={skins}><mesh geometry={diver.drill()} material={rocky} /></Piece></group></group>
      <sprite position={joints.glow} scale={1.6} raycast={nothing}><spriteMaterial ref={glow} map={glowTexture()} color="#ffd23f" opacity={0.28} {...additive} /></sprite>
    </group>
  </group></>
}

/** What lives in the grotto comes almost to its mouth once in a while, now on one side and now on the other, shows its eyes, looks, and is gone. */
function Dweller({ x, y, z, way }: { x: number; y: number; z: number; way: THREE.Vector3 }) {
  const eyes = useRef<THREE.Group>(null), open = useRef(0), slit = useRef<THREE.Mesh[]>([])
  useFrame(({ clock }, dt) => {
    const { on, nth, p } = peek(clock.elapsedTime, 37, 9, 21), awake = on && !grottoOut(), side = [-0.9, 1.3, 0.2, -1.6][nth % 4], out = 5.6 + smooth(p, 0, 0.5) * 0.9
    open.current += (Number(awake) - open.current) * ease(awake ? 2.4 : 14, dt)
    if (!eyes.current) return
    eyes.current.visible = open.current > 0.08
    // The two who live there take turns: the slits of the serpent stand up, and those of the kraken lie, in larger eyes.
    const big = nth % 2 ? 1.45 : 1
    for (const m of slit.current) m.scale.set(nth % 2 ? 0.3 : 0.09, nth % 2 ? 0.07 : 0.25, 0.1)
    eyes.current.scale.set(big, Math.max(0.001, open.current) * big, big)
    eyes.current.position.set(x + way.x * out + way.z * side, y - 0.7 + (nth % 3) * 0.5 + Math.sin(p * 9) * 0.1, z + way.z * out - way.x * side)
    eyes.current.rotation.y = Math.atan2(way.x, way.z) + Math.sin(p * 6) * 0.22
  })
  return <group ref={eyes} visible={false}>{[-1, 1].map((q) => <group key={q} position={[q * 0.95, 0, 0]} rotation={[0, 0, q * 0.35]}><mesh scale={[0.46, 0.3, 0.2]} geometry={bubble} raycast={nothing}><meshBasicMaterial color="#ffb03a" fog={false} toneMapped={false} /></mesh><mesh ref={(m) => { if (m) slit.current[(q + 1) / 2] = m }} position={[0, 0, 0.14]} scale={[0.09, 0.25, 0.1]} geometry={bubble} raycast={nothing}><meshBasicMaterial color="#120802" fog={false} /></mesh><sprite scale={2.4} raycast={nothing}><spriteMaterial map={glowTexture()} color="#ff9a2a" opacity={0.28} fog={false} {...additive} /></sprite></group>)}</group>
}

/** Its beam goes round, and into the water. */
/** A searchlight. */
const BEAM = { long: 74, wide: 5.2 }
const beam = (() => {
  // A flat fan, bright along its middle, and gone at its edges and at its end; two of them crossed, so that it is seen from every side.
  const p: number[] = [], k: number[] = [], N = 8
  const corner = (flat: boolean, t: number, q: number) => { const w = (0.35 + t * BEAM.wide) * q, light = q ? 0 : (1 - t) ** 1.4; p.push(flat ? w : 0, flat ? 0 : w, t * BEAM.long); k.push(light, light, light) }
  for (const flat of [true, false]) for (let i = 0; i < N; i++) for (const side of [-1, 1]) for (const [t, q] of [[i, 0], [i, side], [i + 1, side], [i, 0], [i + 1, side], [i + 1, 0]]) corner(flat, t / N, q)
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('color', new THREE.Float32BufferAttribute(k, 3))
})()
/**
 * What is above the waves, for an eye that is under them: it sways with the water one looks through, and pales into it far away.
 * In a real sea one would not see it at all from so far off, since the surface is a mirror there. Here it may always be seen.
 */
/** Its height is in its corners, so that it sways with the mast it sits on. */
const globe = bubble.clone().scale(0.5, 0.5, 0.5).translate(0, LAMP, 0)
/** The same as in `throughWaves`. */
const sway = (y: number, t: number): [number, number] => [Math.sin(y * 1.7 + t * 1.3) * 0.07 + Math.sin(y * 3.3 - t * 0.9) * 0.035, Math.sin(y * 2.1 + t * 1.1) * 0.05]
const throughWaves = <T extends THREE.Material>(m: T, pale: number): T => {
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = sea.time; s.uniforms.uLight = sea.light
    s.vertexShader = `uniform float uTime;varying float vPale;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 foot=(modelMatrix*vec4(0.,-${BRIM.toFixed(2)},0.,1.)).xyz;float under=step(cameraPosition.y,foot.y),high=under*smoothstep(0.,2.5,transformed.y);
      transformed.x+=high*(sin(transformed.y*1.7+uTime*1.3)*.07+sin(transformed.y*3.3-uTime*.9)*.035);transformed.z+=high*sin(transformed.y*2.1+uTime*1.1)*.05;
      vPale=under*smoothstep(15.,150.,distance(cameraPosition.xz,foot.xz))*${pale.toFixed(2)};`)
    s.fragmentShader = `uniform float uLight;varying float vPale;\n${s.fragmentShader}`.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.02,.33,.42)*(.25+.75*uLight),vPale);')
  }
  m.customProgramCacheKey = () => `waves${pale}`
  return m
}
/** Drawn right after the surface, so that it is seen through it and yet behind rings and bubbles, and lit by no lamp of the sea: its light and shade are in its colours. */
const skins = { theme: throughWaves(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, color: '#b4d8da', fog: false }), 0.24), lamp: throughWaves(new THREE.MeshBasicMaterial({ transparent: true, color: '#c4fbf6', fog: false, toneMapped: false }), 0.1) }
const slits = throughWaves(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, fog: false, toneMapped: false }), 0.3)
/** What its lamp sheds on the shaft below the water: strongest at the surface, and gone a dozen metres down. As wide as 1, its upper end at 0. */
const shed = (() => { const g = new THREE.CylinderGeometry(0.82, 0.85, 13, 8, 6, true).rotateY(Math.PI / 8).translate(0, -6.5, 0), p = g.getAttribute('position'), color = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) color.fill((1 + p.getY(i) / 13) ** 2, i * 3, i * 3 + 3); return g.setAttribute('color', new THREE.BufferAttribute(color, 3)) })()
/** What `surfMaterial` moves: water around the foot, `y` being how far it is from the wall, and a skirt on the wall itself, which has eight sides. For a tower one wide. */
const surf = (() => {
  const p: number[] = [], w: number[] = [], N = detail.light ? 48 : 96, rings = detail.light ? [0, 0.5, 1.1, 1.9, 3, 4.6, 8] : [0, 0.35, 0.75, 1.2, 1.7, 2.3, 3, 3.8, 4.8, 6.2, 8], up = [-1, -0.4, 0, 0.35, 0.7, 1]
  const wall = (a: number) => Math.cos(Math.PI / 8) / Math.cos(((a + Math.PI / 8) % (Math.PI / 4)) - Math.PI / 8)
  const put = (i: number, out: number, y: number, on: number, h: number) => { const a = (i / N) * Math.PI * 2, r = wall(a) * out; p.push(Math.cos(a) * r, y, Math.sin(a) * r); w.push(on, h) }
  const two = [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]
  for (let i = 0; i < N; i++) {
    for (let k = 0; k + 1 < rings.length; k++) for (const [a, b] of two) put(i + a, 0.98, rings[k + b], 0, 0)
    for (let k = 0; k + 1 < up.length; k++) for (const [a, b] of two) put(i + a, 1.02, 0, 1, up[k + b])
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('wash', new THREE.Float32BufferAttribute(w, 2))
})()
/** How wide a tower of someone else's is where the water meets it, at a corner: the middle one of eight looks at its sides, so that a flight of steps does not count. */
const FOOT = 2.1
const footOf = (whole: THREE.Object3D) => {
  const ray = new THREE.Raycaster(), wide: number[] = []; whole.updateMatrixWorld(true); const to = whole.parent?.matrixWorld ?? new THREE.Matrix4()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, from = new THREE.Vector3(Math.cos(a) * 9, -BRIM, Math.sin(a) * 9), hits: THREE.Intersection[] = []
    ray.set(from.clone().applyMatrix4(to), new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a)).transformDirection(to)); whole.traverse((o) => { if (o instanceof THREE.Mesh) THREE.Mesh.prototype.raycast.call(o, ray, hits) })
    if (hits.length) wide.push(9 - Math.min(...hits.map((h) => h.distance)))
  }
  return wide.length < 5 ? FOOT : wide.sort((a, b) => a - b)[wide.length >> 1] / Math.cos(Math.PI / 8)
}
/** What shines on the tower that goes through the surface, the water around it, and its globe. When the host has stopped it stands there, dark. */
function Lighthouse({ at: { x, z, r }, tank, beacon, on }: { on: boolean; at: Stack; tank: Bay['tank']; beacon: ReturnType<typeof buildCity>['beacon'] }) {
  const top = tank.top
  useDispose(beacon.stone); useDispose(beacon.glow)
  const found = useSwap('lighthouse'), swap = useMemo(() => { found?.whole.traverse((o) => { if (o instanceof THREE.Mesh) o.renderOrder = -1; o.raycast = nothing }); return found }, [found])
  const foam = useDispose(useMemo(surfMaterial, []))
  foam.uniforms.uFoot.value = useMemo(() => (swap ? footOf(swap.whole) : FOOT), [swap])
  const shine = useRef<THREE.Group>(null), halo = useRef<THREE.SpriteMaterial>(null), pool = useRef<THREE.MeshBasicMaterial>(null), sheen = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(({ clock, camera }) => {
    skins.lamp.color.set(on ? '#c4fbf6' : '#1c363b'); skins.theme.color.set(on ? '#b4d8da' : '#4a6468')
    // Its shine goes with the globe, which sways for an eye under the water.
    if (shine.current?.parent) { const [gx, gy, gz] = swap?.at.glow ?? [0, LAMP, 0], under = shine.current.parent.worldToLocal(camera.getWorldPosition(b)).y < -BRIM, [dx, dz] = under ? sway(gy, sea.time.value) : [0, 0]; shine.current.position.set(gx + dx, gy, gz + dz) }
    const t = reducedMotion() ? 2.2 : clock.elapsedTime, night = sea.lit.value
    if (halo.current) halo.current.opacity = 0.3 + night * 0.15 + Math.sin(t * 0.5) * 0.05
    if (pool.current) pool.current.opacity = 0.34 + night * 0.3
  })
  // Asked of whichever eye draws the picture: seen from above, the water lies over this light and takes nearly all of it away.
  const shedding: THREE.Object3D['onBeforeRender'] = (_, __, eye) => { if (sheen.current) sheen.current.opacity = (0.05 + sea.lit.value * 0.4) * THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(eye.matrixWorld.elements[13] - (top - BRIM), -1, 1), -1, 1, 1, 0.08) }
  return <>
    <group position={[x, top, z]}>
      <Piece swap={swap} skins={skins}>
        <mesh geometry={beacon.stone} material={skins.theme} raycast={nothing} renderOrder={-1} />{on && <mesh geometry={beacon.glow} material={slits} raycast={nothing} renderOrder={-1} />}
        <mesh renderOrder={-1} geometry={globe} material={skins.lamp} raycast={nothing} />
      </Piece>
      {/* A globe like a moon: bright close to it, and a wide soft haze. */}
      <group ref={shine} visible={on}>
        <sprite renderOrder={3} scale={3.2} raycast={nothing}><spriteMaterial map={glowTexture()} color="#8ff0ea" opacity={0.7} fog={false} {...additive} /></sprite>
        <sprite renderOrder={3} scale={14} raycast={nothing}><spriteMaterial ref={halo} map={glowTexture()} color="#6fd0e0" fog={false} {...additive} /></sprite>
      </group>
    </group>
    <mesh geometry={surf} material={foam} position={[x, top - BRIM, z]} frustumCulled={false} raycast={nothing} />
    <mesh geometry={shed} position={[x, top - BRIM, z]} scale={[r, 1, r]} visible={on} renderOrder={-1} raycast={nothing} onBeforeRender={shedding}><meshBasicMaterial ref={sheen} vertexColors color="#5fb8b0" fog={false} {...additive} /></mesh>
    {/* Its light, spread out on the water: flat, so that it is right from every side. */}
    <mesh position={[x, top - BRIM - 0.06, z]} rotation={[Math.PI / 2, 0, 0]} scale={26} geometry={plane} visible={on} renderOrder={-1} raycast={nothing}><meshBasicMaterial ref={pool} map={glowTexture()} color="#9dffd8" side={THREE.DoubleSide} fog={false} {...additive} /></mesh>
  </>
}

/**
 * The walls of the city: a grid of small windows, of which some are lit, a stairwell on one tower in seven, and light that climbs up from below.
 * They mean nothing; the rows of amber ones that count the apps stand before them. Far off, where a window is smaller than a pixel, only their mean is left, or they would flicker.
 */
const facades = () => new THREE.ShaderMaterial({
  ...additive, side: THREE.DoubleSide, uniforms: { uPower: { value: 1 }, uTime: sea.time, uWatch: sea.watch },
  vertexShader: 'attribute vec2 size;attribute vec4 look;varying vec2 vUv,vSize;varying vec4 vLook;varying vec3 vAt,vSea;void main(){vUv=uv;vSize=size;vLook=look;vSea=(modelMatrix*vec4(position,1.)).xyz;vec4 m=modelViewMatrix*vec4(position,1.);vAt=m.xyz;gl_Position=projectionMatrix*m;}',
  fragmentShader: `uniform float uPower,uTime;uniform vec4 uWatch;varying vec2 vUv,vSize;varying vec4 vLook;varying vec3 vAt,vSea;
    float h2(vec2 p){p=fract(p*vec2(.1031,.1030)+vLook.x*.137);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);}
    // From 1 down to 0 between a and b.
    float ebb(float a,float b,float x){return 1.-smoothstep(a,b,x);}
    void main(){
      ${CUT}
      vec3 green=vec3(.06,.52,.37),pale=vec3(.30,.62,.50),ember=vec3(1.4,.33,.04),c;float up=vUv.y/vSize.y;
      if(vLook.w>1.5){
        // Seen along the street, or from above, there is no sheet of light, and none right before the eye.
        vec3 n=viewMatrix[2].xyz,way=vAt/max(length(vAt),1e-5);float facing=smoothstep(.15,.7,abs(dot(n,way)))*ebb(.1,.42,abs(dot(way,viewMatrix[1].xyz)));
        float x=vUv.x,s=vLook.x*3.;float pool=.5+.5*sin(x*.19+s),patchy=(.12+.88*pool*pool)*(.85+.15*sin(x*.43-s+uTime*.05));
        float e=max(0.,1.-up);c=vec3(.03,.27,.21)*e*e*e*smoothstep(0.,.12,up)*patchy*facing*smoothstep(5.,18.,abs(dot(n,vAt)))*ebb(.42,.5,abs(vUv.x)/vSize.x);
      }else{
        vec2 cell=vec2(.34,.56);float n=max(1.,floor((vSize.x-.42)/cell.x));vec2 g=vec2(vUv.x/cell.x+n*.5,(vUv.y-.35)/cell.y),id=floor(g),q=abs(fract(g)-.5);
        vec2 px=max(fwidth(vUv/cell),1e-4),edge=1.-smoothstep(vec2(.24,.29)-px*.5,vec2(.24,.29)+px*.5,q);
        float in_=smoothstep(-px.x,px.x,min(g.x,n-g.x))*smoothstep(-px.y,px.y,min(g.y,(vSize.y-.25-vUv.y)/cell.y));float far=smoothstep(.35,.9,max(px.x,px.y));
        // Whole floors and corners are dark, others are busy.
        float busy=.05+.55*pow(h2(floor(id/vec2(3.,4.))+17.),1.7),a=h2(id),lit=step(1.-busy,a)*(.45+.55*h2(id+41.));
        float pane=edge.x*edge.y*lit,wx=max(fwidth(vUv.x),1e-4),stairs=step(.1,fract(vLook.w));
        // No window beside it is cut in half.
        float line=stairs*ebb(.055-wx*.5,.055+wx*.5,abs(vUv.x))*.6*(1.-up*.5);pane*=1.-stairs*ebb(.29,.3,abs((id.x+.5-n*.5)*cell.x));
        float kind=h2(id+7.);vec3 lamp=vLook.w>.5?ember*(1.+.3*a):kind>.88?vec3(.62,.33,.16):kind>.72?pale:green*1.45;
        // Amber belongs to the apps: what is warm here is dull and small.
        c=mix(lamp*pane+(vLook.w>.5?ember:green)*line,(vLook.w>.5?ember:green)*(.05+.07*fract(vLook.x*.37)),far)*in_;
        // Lamps on the ledge below: a bright point each, and a cone that widens and runs into the next.
        float m=max(2.,floor(vSize.x/.85+.5)),w=vSize.x*.84/m,lx=(fract(vUv.x/w+m*.5)-.5)*w,y=max(0.,vUv.y),reach=.6+vSize.y*.24;
        float cone=mix(exp(-lx*lx/(.012+y*y*.09)),.6,smoothstep(.2,.8,px.x)),e=exp(-y/reach)*(.35+.65*cone)+1.1*exp(-(lx*lx+y*y)/.03)*(1.-smoothstep(.2,.8,px.x));
        c+=(vLook.w>.5?ember*.8:mix(green,vec3(.35,.85,.62),exp(-y*1.6)*.7))*e*vLook.z*(vLook.w>.5?.62:.46);
        // Every corner stays dark, as the light of two walls does not meet there.
        c*=ebb(.02,.16,abs(vUv.x)-vSize.x*.5+.18);
      }
      gl_FragColor=vec4(c*vLook.y*uPower,1.);
      #include <colorspace_fragment>
    }`,
})

/** Light that climbs the towers from their ledges, and searchlights from the roofs, which lean slowly from side to side. */
function Floods({ walls, roofs }: { walls: Wall[]; roofs: P[] }) {
  const glow = useMemo(() => buildWalls(walls), [walls]), all = useRef<THREE.Group>(null)
  const wall = useDispose(useMemo(facades, [])), rays = useDispose(useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, forceSinglePass: true, fog: false, toneMapped: false, ...additive }), []))
  useDispose(glow)
  useFrame(({ clock }) => {
    const t = reducedMotion() ? 0 : clock.elapsedTime, k = 0.55 + sea.lit.value * 0.75
    wall.uniforms.uPower.value = k; rays.color.set('#6fe0b8').multiplyScalar(k * 0.32)
    all.current?.children.forEach((g, i) => { g.rotation.set(-Math.PI / 2 + 0.1 + Math.sin(t * 0.11 + i * 2) * 0.12, 0, 0); g.rotation.y = Math.sin(t * 0.17 + i * 1.7) * 0.42 })
  })
  return <><mesh geometry={glow} material={wall} raycast={nothing} renderOrder={1} /><group ref={all}>{roofs.slice(0, 4).map((at, i) => <group key={i} position={at}><mesh geometry={beam} material={rays} scale={[0.5, 0.5, 0.42]} raycast={nothing} renderOrder={4} /></group>)}</group></>
}

/** The names of the groups of apps, in light. One tube flickers, as one always does. */
function Signs({ fronts }: { fronts: Front[] }) {
  const groups = useStore((s) => s.view.purposes), key = groups.map((g) => `${g.name}${g.color}`).join('|')
  const signs = useMemo(() => signsOf(fronts, groups), [fronts, key]) // eslint-disable-line react-hooks/exhaustive-deps
  // Pictures in light hang where no name does. Until it is known whether there are others, none.
  const swap = useSwap('neon'), pictures = useMemo(() => picturesOf(fronts, signs), [fronts, signs])
  const steady = useMemo(() => buildSigns(signs.slice(0, -1), swap === undefined ? pictures : []), [signs, pictures, swap]), loose = useMemo(() => buildSigns(signs.slice(-1)), [signs])
  useDispose(steady.back); useDispose(steady.glow); useDispose(loose.back); useDispose(loose.glow)
  const lit = useDispose(useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), [])), weak = useDispose(useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), [])), halos = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const k = 1.15 + sea.lit.value * 0.7, t = reducedMotion() ? 0 : clock.elapsedTime % 11, off = t > 7 && (t < 7.09 || (t > 7.2 && t < 7.26) || (t > 7.9 && t < 8.02))
    lit.color.setScalar(k); weak.color.setScalar(off ? 0.22 : k)
    halos.current?.children.forEach((h, i) => { (h as THREE.Sprite).material.opacity = (i === signs.length - 1 && off ? 0.03 : 0.2) + sea.lit.value * 0.12 })
  })
  const bright = useMemo(() => ({ theme: rocky, lamp: lit }), [lit])
  return <>{swap && pictures.map((p, i) => <Piece key={i} swap={swap} part={MODELS.neon.parts[i]} skins={bright} position={[p.x, p.y, p.z]} scale={p.size}>{null}</Piece>)}{[steady.back, loose.back].map((g, i) => <mesh key={i} geometry={g} material={rocky} raycast={nothing} />)}<mesh geometry={steady.glow} material={lit} raycast={nothing} /><mesh geometry={loose.glow} material={weak} raycast={nothing} />
    <group ref={halos}>{signs.map((s) => { const { w, h } = extent(s.text.length, s.size, s.upright); return <sprite key={s.text + s.x} position={[s.x, s.y, s.z + 0.4]} scale={[w * 2.6 + 1, h * 1.7 + 1, 1]} raycast={nothing}><spriteMaterial map={glowTexture()} color={s.color} {...additive} /></sprite> })}</group></>
}

/** Far off in the haze, a city that cannot be there. A window is lit for every app that runs. */
export function City({ bay, city: { towers, lights, windows, fronts, tower, beacon, rooftop, giants, walls, roofs, weeds } }: { bay: Bay; city: ReturnType<typeof buildCity> }) {
  const on = useStore((s) => s.view.host?.status !== 'down'), mesh = useRef<THREE.InstancedMesh>(null), stone = useMemo(() => buildRocks(bay), [bay])
  useDispose(towers); useDispose(lights); useDispose(weeds); useDispose(stone.rocks); useDispose(stone.hill); useDispose(stone.weeds); useDispose(stone.den); useDispose(stone.shade)
  const lit = useStore((s) => { const on = new Set<string>(); if (s.view.host?.status !== 'down') for (const b of s.view.boards) if (b.kind !== 'stranded' && b.machine?.status !== 'down') for (const t of b.tiles) if (t.body.kind === 'app' && t.body.status !== 'down' && t.body.status !== 'dormant') on.add(t.body.id); return Math.min(windows.length, on.size * ROW) })
  useEffect(() => { if (!mesh.current) return; for (let i = 0; i < windows.length; i++) { dummy.position.set(...windows[i]); dummy.rotation.set(0, 0, 0); if (i % ROW < FACES) dummy.scale.set(0.26, 0.62, 0.1); else dummy.scale.set(0.1, 0.62, 0.26); dummy.updateMatrix(); mesh.current.setMatrixAt(i, dummy.matrix) } mesh.current.instanceMatrix.needsUpdate = true }, [windows])
  const strips = useDispose(useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), []))
  // The same windows at every hour, as they count the apps; at night they are brighter.
  useFrame(() => { const k = 1 + sea.lit.value * 0.9; strips.color.setScalar(k); if (mesh.current) { mesh.current.count = lit; (mesh.current.material as THREE.MeshBasicMaterial).color.set('#ffc56a').multiplyScalar(k) } })
  return <><Stone geometry={towers} material={cliff} halves={cliffs} raycast={nothing} /><mesh geometry={weeds} material={leafy} raycast={nothing} />{on && <><Stone geometry={lights} material={strips} raycast={nothing} /><Signs fronts={fronts} /><Floods walls={walls} roofs={roofs} /></>}{giants.map((at, i) => <group key={i} position={at} scale={0.72}><Model name="giant" skins={LIT}><mesh geometry={titan()} material={rocky} raycast={nothing} /></Model></group>)}{rooftop && <group position={rooftop.at} scale={rooftop.scale}><Model name="rooftop" skins={LIT}><mesh geometry={garden().stone} material={rocky} raycast={nothing} /><mesh geometry={garden().glow} material={shine} raycast={nothing} /></Model></group>}<Lighthouse at={tower} tank={bay.tank} beacon={beacon} on={on} /><instancedMesh ref={mesh} args={[undefined, undefined, windows.length]} frustumCulled={false} raycast={nothing}><boxGeometry /><meshBasicMaterial color="#ffc56a" toneMapped={false} /></instancedMesh>
    <Stone geometry={stone.rocks} material={cliff} halves={cliffs} raycast={nothing} />{/* The rock of the grotto never dissolves, or one would look into it. */}<Stone geometry={stone.hill} material={rocky} raycast={nothing} /><mesh geometry={stone.den} raycast={nothing}><meshBasicMaterial vertexColors fog={false} /></mesh><mesh geometry={stone.shade} raycast={nothing}><meshBasicMaterial vertexColors transparent depthWrite={false} fog={false} side={THREE.DoubleSide} /></mesh><mesh geometry={stone.weeds} material={hiding} raycast={nothing} /><Dweller x={stone.grotto.x} y={stone.grotto.y} z={stone.grotto.z} way={stone.grotto.way} /></>
}

/** The wall behind the keeper, by day and by the light of her lamp. */
const CABIN = { day: new THREE.Color('#251c24'), lit: new THREE.Color('#4a2c1a') }
const STONE = { theme: rocky }, BRONZE = { theme: metal }
/** Windows and signs, which shine by themselves, and hardly at all once the power is gone. */
const shine = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), LIT = { theme: rocky, lamp: shine }
/** How deep the sand has them. */
const SINKS: Partial<Record<Relic, number>> = { submarine: 0.75, chest: 0.3, statue: 0.2, vending: 0.35, house: 0.1, computer: 0.12 }
/** One of those that lie behind the eye. */
function Find({ name, shape, at, turn, scale = 1, text }: { name: ModelName; shape: () => Shape; at: [number, number, number]; turn: [number, number, number]; scale?: number; text: string }) {
  const { body, lit } = shape()
  return <group position={at} rotation={turn} scale={scale} onClick={say(text)}><Model name={name} skins={LIT}><mesh geometry={body} material={rocky} />{lit && <mesh geometry={lit} material={shine} />}</Model></group>
}
/** Things that somebody lost, or that were never here. They mean nothing at all, and are in no legend. */
function Lost({ bay }: { bay: Bay }) {
  const [nth, next] = useState(0), seen = useRef(false), view = useMemo(() => ({ all: new THREE.Frustum(), m: new THREE.Matrix4(), way: new THREE.Vector3(), ball: new THREE.Sphere() }), [])
  // The way in passes over them, and from the room they would stand before everything else.
  const inside = useStore((s) => s.phase !== 'intro') || !bay.behind, posts = useMemo(() => furnish(bay, nth), [bay, nth])
  // Once somebody has looked and nothing of them is in the picture any more, others take their places.
  useFrame(({ camera }) => {
    if (!inside || !bay.behind) return
    view.all.setFromProjectionMatrix(view.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const there = posts.some(({ x, z, r, top }) => { view.ball.center.set(x, top - 3, z); view.ball.radius = r + 4; return view.all.intersectsSphere(view.ball) })
    const { z: way } = camera.getWorldDirection(view.way)
    if (there) { if (way > -0.5) seen.current = true } else if (seen.current && way < -0.5) { seen.current = false; next((n) => (n + 1) % TURNS) }
  })
  const { half, tank } = bay, duck = useRef<THREE.Group>(null), keeper = useRef<THREE.Group>(null), gold = useRef<THREE.Group>(null), cabin = useRef<THREE.PointLight>(null), wall = useRef<THREE.MeshBasicMaterial>(null)
  // Dim, and lit with the lanterns outside: a real light, since a model that replaces ours has materials of its own. It reaches no further than the window. Light detail does without, as every surface would have to reckon with it.
  useFrame(() => { if (cabin.current) cabin.current.intensity = sea.lit.value * 0.45; wall.current?.color.lerpColors(CABIN.day, CABIN.lit, Math.min(1, sea.lit.value)) })
  const spots = useMemo(() => { const at = ({ x, z }: { x: number; z: number }, down = 0): [number, number, number] => [x, bottom(x, z, bay.wreck) - down, z]; return { box: at(standing(bay).box), ...Object.fromEntries((Object.entries(relics(bay, nth)) as [Relic, Place][]).map(([name, p]) => [name, at(p, SINKS[name])])) as Partial<Record<Relic, [number, number, number]>> } }, [bay, nth])
  // Before the tank at home everything looks to the front; elsewhere at whoever turns round.
  const back = bay.behind !== undefined, turns = useMemo(() => relics(bay, nth), [bay, nth]), to = (name: Relic) => turns[name]?.turn ?? 0, large = back ? 1.75 : 0.8, pond = back ? bay.behind! - 14 : -half.z * 0.8
  useFrame(() => shine.color.setScalar(0.12 + 0.88 * Math.min(1, sea.light.value)))
  useFrame(({ clock }) => { const t = reducedMotion() ? 0 : clock.elapsedTime; keeper.current?.rotation.set(Math.sin(t * 0.5) * 0.032, Math.sin(t * 0.37) * 0.23, Math.sin(t * 0.8) * 0.04); duck.current?.position.set(-half.x * 0.3 + Math.sin(t * 0.03) * half.x * 0.6, tank.top - 0.5 + Math.sin(t) * 0.12, pond + Math.cos(t * 0.021) * 5); duck.current?.rotation.set(Math.sin(t * 1.1) * 0.08, t * 0.1, Math.cos(t * 0.9) * 0.08); if (gold.current) { gold.current.position.set(Math.sin(t * 0.7) * 0.36, 1.62 + Math.sin(t * 1.9) * 0.07, 1.01); gold.current.rotation.y = Math.cos(t * 0.7) > 0 ? Math.PI / 2 : -Math.PI / 2 } })
  const M = (p: { color: string; glow?: string }) => <meshStandardMaterial color={p.color} emissive={p.glow ?? '#000'} flatShading roughness={0.7} />
  return (
    <>
      <group visible={inside}>{spots.temple && <><Model name="temple" skins={STONE} position={spots.temple} rotation={[0, to('temple'), 0]} onClick={say('They waited two thousand years for somebody to find them.')}><mesh geometry={temple()} material={rocky} /></Model><Model name="bronzes" skins={BRONZE} position={spots.temple} rotation={[0, to('temple'), 0]} onClick={say('They waited two thousand years for somebody to find them.')}><mesh geometry={bronzes()} material={metal} /></Model></>}
      {spots.submarine && <Find name="submarine" shape={sunken} at={spots.submarine} turn={[0.05, to('submarine') + LIES.yaw, 0.16]} text="It has air for one more day, and has had it for a hundred years." />}
      {spots.chest && <Find name="chest" shape={treasure} at={spots.chest} turn={[0.04, to('chest') - 0.35, 0.07]} scale={1.25} text="No map leads here. You only had to turn round." />}
      {spots.statue && <Find name="statue" shape={sailor} at={spots.statue} turn={[-0.04, to('statue') + 0.2, -0.06]} scale={1.15} text="He still looks out for his ship. It is behind you." />}
      {spots.heads && <group position={spots.heads} rotation={[0, to('heads') - 0.2, 0]} onClick={say('They heard you turn round.')}><mesh geometry={heads().body} material={rocky} /></group>}
      {spots.house && <Find name="house" shape={shellHouse} at={spots.house} turn={[0, to('house') + 0.3, 0]} text="Somebody is at home. The rent is low, and so is the light." />}
      {spots.vending && <Find name="vending" shape={vending} at={spots.vending} turn={[0.03, to('vending') + 0.5, -0.05]} scale={1.2} text="Out of order since the flood. It kept the coin." />}
      {/* An old computer, with a goldfish where the desktop was. */}
      {spots.computer && <group position={spots.computer} rotation={back ? [-0.03, to('computer') + 0.4, -0.05] : [0.08, 0.6, -0.12]} scale={back ? 1.7 : 1} onClick={say('Hello again. The fish came with it.')}><Model name="computer" skins={LIT}><mesh position={[0, 1.2, 0]}><boxGeometry args={[1.9, 2.5, 1.7]} /><M color="#d9cfb2" /></mesh><mesh position={[0, 1.6, 0.8]}><boxGeometry args={[1.45, 1.1, 0.16]} /><M color="#0e6a86" glow="#0a5a78" /></mesh><mesh position={[0.35, 0.65, 0.86]}><boxGeometry args={[0.7, 0.07, 0.03]} /><M color="#4a4436" /></mesh><mesh position={[0, 0.02, 0.05]}><boxGeometry args={[1.7, 0.2, 1.72]} /><M color="#a89f86" /></mesh><group position={[0, 0.34, 1.6]} rotation={[0.3, 0, 0]}><mesh><boxGeometry args={[2.1, 0.16, 0.8]} /><M color="#d9cfb2" /></mesh>{[0, 1, 2, 3].map((i) => <mesh key={i} position={[0, 0.1, -0.27 + i * 0.17]}><boxGeometry args={[i === 3 ? 1 : 1.9, 0.06, 0.13]} /><M color="#8f8468" /></mesh>)}</group></Model><group ref={gold}><mesh geometry={shapeOf('clown')} scale={0.4}><meshStandardMaterial color="#ff8a1e" emissive="#a03c00" vertexColors flatShading side={THREE.DoubleSide} /></mesh></group></group>}
      {spots.probe && <group position={spots.probe} rotation={[0, to('probe'), 0]} scale={back ? 2.9 : 1.6} onClick={say('It went the wrong way at Neptune.')}><mesh geometry={probe().body} material={rocky} position={[0, 0.35, 0]} rotation={[0.75, 0.5, 0.3]} /></group>}</group>
      {/* From a city where nobody was to tell anybody what to do. */}
      <group position={spots.box} rotation={[0.05, 0.7, 0.07]} scale={0.95} onClick={say('She keeps the lighthouse, and waves at every fish.')}>
        <Model name="bathysphere" skins={LIT}><mesh geometry={bathysphere()} material={rocky} /></Model>
        <mesh position={[0, 1.55, 0.19]}>
          <circleGeometry args={[0.98, 20]} />
          <meshBasicMaterial ref={wall} color={CABIN.day} />
        </mesh>
        {!detail.light && <pointLight ref={cabin} position={[0.25, 2.05, 1.05]} color="#ffb867" intensity={0} distance={2.2} decay={1.5} />}
        <group ref={keeper} position={[0, 1.54, 0.56]}>
          <Model name="keeper" skins={STONE}><mesh geometry={girl()} material={rocky} position={[0, 0.04, 0]} scale={0.74} /></Model>
        </group>
        <mesh position={[0, 1.55, 1.08]} rotation={[Math.PI / 2, 0, 0]} material={air} raycast={nothing} renderOrder={3}>
          <sphereGeometry args={[0.66, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
        <sprite position={[0, 1.55, 1.75]} scale={3} raycast={nothing}>
          <spriteMaterial map={glowTexture()} color="#ffc060" opacity={0.08} {...additive} />
        </sprite>
      </group>
      {spots.radio && <group visible={inside} position={spots.radio} rotation={[0.1, to('radio') + 0.35, -0.12]} scale={large} onClick={say('The forecast for tonight: wet.')}><Model name="radio" skins={STONE}><mesh geometry={radio()} material={rocky} /></Model></group>}
      <Guardian bay={bay} />
      <group ref={duck} onClick={say('Quack.')}><mesh scale={[0.75, 0.55, 1]}><sphereGeometry args={[1, 10, 7]} /><M color="#ffd52e" glow="#6a4a00" /></mesh><mesh position={[0, 0.75, 0.6]}><sphereGeometry args={[0.48, 9, 7]} /><M color="#ffd52e" glow="#6a4a00" /></mesh>{[-1, 1].map(side => <mesh key={side} geometry={bubble} position={[side * 0.29, 0.85, 0.94]} scale={0.075}><M color="#172334" /></mesh>)}<mesh position={[0, 0.7, 1.12]} scale={[1, 0.4, 1]}><sphereGeometry args={[0.22, 7, 5]} /><M color="#ff7a1e" /></mesh></group>
    </>
  )
}

const asked = new URLSearchParams(location.search).get('sky')
/** Everything rare, one at a time. `?sky=comet` (or nova, probe, cat, shower, ward, cargo) shows it at once. */
export function Wonders({ bay }: { bay: Bay }) {
  const event = useSky((s) => s.event), { add, end } = useSky.getState(), clock = useThree((s) => s.clock), calm = useStore((s) => s.phase !== 'intro' && !s.impact), overview = useStore((s) => !s.focus.boardId)
  const start = useRef(0), id = useRef(0), next = useRef({ far: -1, ask: 4, party: 40, cat: asked === 'cat' })
  if (event && id.current !== event.id) { id.current = event.id; start.current = clock.elapsedTime }
  const age = () => clock.elapsedTime - start.current
  useEffect(() => () => useSky.setState({ event: undefined, queue: [] }), [])
  const shower = useMemo(() => showerOn(new Date()), [])
  useFrame(() => {
    const now = clock.elapsedTime, n = next.current, s = useStore.getState()
    if (event && age() > lasts[event.kind]) end(event.id)
    if (reducedMotion() || !calm) return
    if (n.far < 0) { n.far = now + 420 + Math.random() * 600; if (asked) n.ask = now + 2 }
    const visit = () => add({ kind: 'probe', text: n.cat ? 'Somebody looks in' : 'Something large passes, far off' })
    if (asked && n.ask && now > n.ask) {
      n.ask = 0
      if (asked === 'cat' || asked === 'probe') visit()
      else if (asked in lasts && asked !== 'alignment') { const b = s.view.boards.find((x) => x.id === s.focus.boardId) ?? s.view.boards.find((x) => x.kind === 'node' && x.tiles.length); add({ kind: asked as SkyKind, color: '#ffd9a0', count: 3, text: { comet: 'A dragon of light', nova: 'Bloom', shower: 'Rain of light', ward: '3 attacks turned away', cargo: 'A new version arrives' }[asked] ?? 'Hello', bodyId: asked === 'ward' ? s.universe?.shield?.bodyId : asked === 'cargo' || asked === 'nova' ? b?.tiles[0]?.body.id : undefined }) }
    }
    if (event || !overview) return
    if (n.party && now > n.party) { n.party = 0; for (const { body, years } of s.universe ? birthdays(s.universe, new Date()).slice(0, 2) : []) add({ kind: 'nova', color: '#ff9ade', bodyId: body.id, text: `${body.name} is ${years} ${years === 1 ? 'year' : 'years'} old today` }); return }
    if (now > n.far) { n.far = now + 900 + Math.random() * 900; n.cat = !n.cat; visit() }
  })
  if (reducedMotion()) return <Lost bay={bay} />
  const home = event?.bodyId && useStore.getState().view.homes.get(event.bodyId)?.[0]
  return (
    <>
      <Lost bay={bay} />
      <Rain key={String(event?.kind === 'shower')} bay={bay} often={event?.kind === 'shower' ? 0.12 : shower ? 1.2 : 12} />
      {event?.kind === 'comet' && <Dragon key={event.id} bay={bay} age={age} />}
      {event?.kind === 'nova' && <Bloom key={event.id} bay={bay} bodyId={event.bodyId} color={event.color ?? '#ffd9a0'} age={age} />}
      {event?.kind === 'ward' && home && <Sharks key={event.id} id={home} count={Math.min(5, event.count ?? 1)} age={age} />}
      {event?.kind === 'cargo' && home && <Delivery key={event.id} bodyId={event.bodyId!} home={home} age={age} />}
      {event?.kind === 'probe' && (event.text === 'Somebody looks in' ? <Cat key={event.id} bay={bay} age={age} /> : <Leviathan key={event.id} bay={bay} age={age} />)}
    </>
  )
}
