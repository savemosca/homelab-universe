import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { spaceRoom } from '../../core/layout.ts'
import { boardInFocus, reducedMotion, roomLeft, useStore } from '../../core/store.ts'
import { useIndoors, usePlace } from '../../core/headset.ts'
import { Cables, CameraRig, onGlass, useTaps, useWide } from '../../scene/shared.tsx'
import type { RayWorld } from '../../scene/rays/afloat.ts'
import { useBatched } from '../../scene/Crowd.tsx'
import { Herd } from './Herd.tsx'
import { Effects } from '../crt/Effects.tsx'
import type { ThemeScene } from '../types.ts'
import { Animal } from './Animals.tsx'
import { isControlPlane } from '../../../shared/rules/impact.ts'
import { bottom, crowded, freePlaces, groundOf, layoutBay, leaderOf, lengthOf, lies, shoalOf, type Bay } from './bay.ts'
import { City, Water, Wonders, Wreck } from './Deep.tsx'
import { dive } from './dive.ts'
import { Breath } from './Breath.tsx'
import { LID, SAND } from './course.ts'
import { Cruise, Swim, Walls } from './Cruise.tsx'
import { Look } from './Look.tsx'
import { buildCity, buildRocks } from './props.ts'
import { glowTexture } from '../planets/materials.ts'
import { avoid, hull } from './solids.ts'
import { coarse } from './pieces.ts'
import { detail } from '../../core/detail.ts'
import { Home } from './Home.tsx'
import { buildRoom, onTable } from './room.ts'
import { hourHere, Night } from './Night.tsx'
import { Names } from './Names.tsx'
import { lanternfish } from './creatures.ts'
import { Residents } from './Residents.tsx'
import { closeUp, Shoal } from './Shoal.tsx'
import { additive, CORAL, ease, nothing, places, useDispose } from './shared.ts'
import { HAZE, sea } from './water.ts'
import './aquarium.css'

/** Wider than the other themes: one is in the middle of it. */
const FOV = 38, TILT = { all: 0.13, one: 0.12, wreck: 0.12 }, FOG = 0.0075

function Rig({ bay, home }: { bay: Bay; home?: ReturnType<typeof onTable> }) {
  const id = useStore((s) => s.focus.boardId), host = useStore((s) => s.view.host?.id), wide = useWide(), { width, height } = useThree((s) => s.size)
  useStore(roomLeft)
  const { side } = closeUp(width, height)
  // At home the tank stays where it is, whatever one looks at in it.
  const frame = useMemo(() => {
    const { tank } = bay
    if (home) return { target: new THREE.Vector3(0, (tank.top + tank.floor) / 2, tank.front), tilt: TILT.all, reach: new THREE.Box3(), points: [new THREE.Vector3(-tank.x, 0, 0), new THREE.Vector3(tank.x, 0, 0)], stand: { metre: home.metre, floor: home.ground, far: 0.95 } }
    const one = !wide && id ? bay.shoals.get(id) : undefined, ship = !wide && id === host ? bay.wreck : undefined, { half, high } = bay, reach = new THREE.Box3(new THREE.Vector3(-half.x - 4, 1, -52), new THREE.Vector3(half.x, high, 24)), at = (list: number[][], r = 1) => list.map(([x, y]) => new THREE.Vector3(x * r, y * r, 0))
    if (one) return { target: new THREE.Vector3(one.x, one.y, one.z), round: true, lid: tank.top - LID, bed: (x: number, z: number) => bottom(x, z, bay.wreck) + SAND, tilt: TILT.one, reach, points: at([[side, 0], [-side, 0], [0, 1.12], [0, -1.28]], Math.max(one.r, 4.2)) }
    if (ship) return { target: new THREE.Vector3(ship.x, ship.y + 5, ship.z), round: true, lid: tank.top - LID, bed: (x: number, z: number) => bottom(x, z, bay.wreck) + SAND, tilt: TILT.wreck, reach, points: at([[12, 0], [-12, 0], [0, 8], [0, -6]]) }
    return { target: new THREE.Vector3(0, high / 2 - 0.6, 0), round: true, free: true, lid: tank.top - LID, bed: (x: number, z: number) => bottom(x, z, bay.wreck) + SAND, tilt: TILT.all, reach, points: at([[-half.x, 0], [half.x, 0], [0, high / 2 + 0.4], [0, -high / 2 - 3]]) }
  }, [bay, id, host, wide, side, home])
  return <CameraRig frame={frame} id={`${home ? 'home' : `${id}/${wide}`}/${[frame.target.x, frame.target.z, ...frame.points.map((p) => p.length())].map((n) => n.toFixed(1)).join()}`} />
}

const eye = new THREE.Vector3(), look = new THREE.Vector3(), inside = new THREE.Quaternion(), outside = new THREE.Quaternion(), out = new THREE.Vector3(), turn = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0)
/** Keeps the eye under water, sets the haze, and leads it in from the room. Runs after the controls have placed the camera. */
function Eye({ bay }: { bay: Bay }) {
  const home = !!usePlace()
  const { tank } = bay, camera = useThree((s) => s.camera) as THREE.PerspectiveCamera, scene = useThree((s) => s.scene), { width, height } = useThree((s) => s.size)
  const controls = useThree((s) => s.controls) as unknown as { maxDistance: number; minPolarAngle: number; maxPolarAngle: number; distance: number; getTarget(v: THREE.Vector3): THREE.Vector3 } | null
  // Before the rig measures how far away it has to be.
  useLayoutEffect(() => { camera.fov = FOV; camera.near = 0.4; camera.updateProjectionMatrix() }, [camera])
  useEffect(() => { const s = useStore.getState(); if (s.phase !== 'intro') dive.p = 1; else { dive.p = 0; dive.begun = false } }, [])
  const kept = useRef<{ x: number; y: number }>(undefined), clearness = useRef(FOG)
  useFrame((_, dt) => {
    const { phase, impact, view, universe } = useStore.getState(), intro = phase === 'intro' && !reducedMotion()
    // The day goes with the machine that carries everything; on battery the light is low. Not much lower at night, when there is little of it.
    const day = view.host?.status === 'down' ? 0.1 : universe?.power?.battery ? 0.5 + 0.25 * sea.night.value : impact ? 0.72 : 1
    sea.light.value += (day - sea.light.value) * ease(1.4, dt)
    if (!reducedMotion()) sea.time.value += Math.min(dt, 0.1)
    if (controls && !intro) {
      controls.getTarget(look)
      // Who swims freely may look up and down. Who turns about a shoal never comes above the surface.
      if (!useStore.getState().focus.boardId) { controls.minPolarAngle = 0.3; controls.maxPolarAngle = 2.8 }
      else { controls.minPolarAngle = Math.acos(THREE.MathUtils.clamp((tank.top - 2.5 - look.y) / Math.max(1, controls.distance), 0, 0.995)); controls.maxPolarAngle = 1.6 }
    }
    if (dive.begun && dive.p < 1) dive.p = Math.min(1, dive.p + Math.min(dt, 1 / 24) / dive.SECONDS)
    if (phase !== 'intro') dive.p = 1
    const p = intro ? dive.p : 1, fog = scene.fog as THREE.FogExp2 | null
    // What one turns about may jump, as from a wall to open water. The haze follows by and by.
    clearness.current += (Math.min(FOG, 0.6 / Math.max(1, controls?.distance ?? 1)) - clearness.current) * ease(1.5, dt)
    if (fog) fog.density = clearness.current * THREE.MathUtils.smoothstep(p, dive.glass - 0.12, 0.95) + 0.0006
    // Through the glass, from a step away, the water is clearer than in it.
    if (fog && home) fog.density = FOG * 0.4
    if (!intro) { if (kept.current) { camera.setViewOffset(width, height, kept.current.x, kept.current.y, width, height); kept.current = undefined } return }
    if (!kept.current && camera.view) kept.current = { x: camera.view.offsetX, y: camera.view.offsetY }
    // From the room, straight at the glass, through it, and on to where the controls want to be.
    const far = Math.max(tank.x * 2.5 / Math.min(1.9, camera.aspect), tank.top * 3.5), k = THREE.MathUtils.smootherstep(p, 0, 1), middle = tank.top * 0.42
    eye.copy(camera.position); inside.copy(camera.quaternion)
    out.set(Math.sin(performance.now() / 5200) * 5 * (1 - k), middle + 10 * (1 - k), tank.front + far)
    outside.setFromRotationMatrix(turn.lookAt(out, look.set(0, middle, tank.front - 20), UP))
    camera.position.lerpVectors(out, eye, k); camera.quaternion.slerpQuaternions(outside, inside, THREE.MathUtils.smoothstep(p, 0.35, 1))
    if (kept.current) camera.setViewOffset(width, height, kept.current.x * k, kept.current.y * k, width, height)
  })
  return null
}

/** The room in which the tank stands. Nobody sees it again once they are in. */
function Room({ bay }: { bay: Bay }) { return useStore((s) => s.phase === 'intro') ? <Around bay={bay} /> : null }
function Around({ bay }: { bay: Bay }) {
  const { tank } = bay, all = useRef<THREE.Group>(null), hour = useStore((s) => s.daylight), at = useMemo(() => (hour ? hourHere() : undefined), [hour]), room = useMemo(() => buildRoom(bay, at), [bay, at]), w = tank.x * 2, h = tank.top - tank.floor, y = (tank.top + tank.floor) / 2, U = room.size
  useDispose(room.things); useDispose(room.lights)
  useFrame(() => { if (all.current) all.current.visible = dive.p < dive.glass + 0.12 })
  return (
    <group ref={all}>
      <mesh geometry={room.things} raycast={nothing}><meshBasicMaterial vertexColors fog={false} /></mesh>
      <mesh geometry={room.lights} raycast={nothing}><meshBasicMaterial vertexColors fog={false} toneMapped={false} side={THREE.DoubleSide} /></mesh>
      <sprite position={room.lamp} scale={U * 0.75} raycast={nothing}><spriteMaterial map={glowTexture()} color="#ffb765" opacity={at ? 0.5 * Math.max(at.night, at.glow) : 0.5} fog={false} {...additive} /></sprite>
      {/* The light of the tank on the desk before it. */}
      <mesh position={[0, room.table + 0.15, tank.front + U * 0.24]} rotation={[-Math.PI / 2, 0, 0]} raycast={nothing}><planeGeometry args={[w * 1.15, U * 0.36]} /><shaderMaterial transparent depthWrite={false} blending={THREE.AdditiveBlending} vertexShader="varying vec2 vP;void main(){vP=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}" fragmentShader={'varying vec2 vP;void main(){float g=smoothstep(0.,.16,vP.x)*smoothstep(1.,.84,vP.x)*vP.y*vP.y;gl_FragColor=vec4(vec3(.03,.2,.21)*g,1.);\n#include <colorspace_fragment>\n}'} /></mesh>
      <mesh position={[0, y, tank.front + 0.2]} raycast={nothing}><planeGeometry args={[w, h]} /><shaderMaterial transparent depthWrite={false} blending={THREE.AdditiveBlending} vertexShader="varying vec2 vP;void main(){vP=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}" fragmentShader={'varying vec2 vP;void main(){float x=vP.x+vP.y*.45;float s=smoothstep(.2,.24,x)*smoothstep(.42,.38,x)+.5*smoothstep(.46,.47,x)*smoothstep(.52,.51,x);gl_FragColor=vec4(vec3(.5,.8,.9)*s*.045*vP.y,1.);\n#include <colorspace_fragment>\n}'} /></mesh>
    </group>
  )
}

/** In the overview a finger gets the shoal or the name nearest to it. */
function Fingers({ bay }: { bay: Bay }) {
  const { camera, size } = useThree(), overview = useStore((s) => !boardInFocus(s) && s.phase === 'explore'), host = useStore((s) => s.view.host?.id), at = useMemo(() => Object.assign(new THREE.Object3D(), { matrixAutoUpdate: false }), [])
  useTaps(overview ? (x, y) => {
    let best = 28, found: string | undefined
    const offer = (id: string, p: THREE.Vector3, r: number) => {
      at.matrixWorld.setPosition(p)
      const [cx, cy] = onGlass(at, camera, size), px = (r * size.height) / (2 * Math.tan((FOV * Math.PI) / 360) * camera.position.distanceTo(p)), name = document.querySelector(`[data-board="${CSS.escape(id)}"]`)?.getBoundingClientRect(), off = Math.hypot(x - cx, (y - cy) * 1.6)
      const beside = name?.width ? Math.hypot(Math.max(name.left - x, 0, x - name.right), Math.max(name.top - y, 0, y - name.bottom)) : Infinity
      // A name that has made way for another may lie over somebody else's shoal: whoever touches a name means that one.
      const d = beside === 0 ? -1 : Math.min(Math.max(0, off - px), 3 + beside) + off * 0.02
      if (d < best) { best = d; found = id }
    }
    for (const [id, r] of places) offer(id, r.position, r.scale)
    if (host && bay.wreck) offer(host, look.set(bay.wreck.x, bay.wreck.y + 3, bay.wreck.z), 7)
    return found === undefined ? undefined : () => useStore.getState().travel({ boardId: found })
  } : undefined)
  return null
}

/** Silver fry in the water before the shoals. Only on the way in: they stand for nothing, and make room for what does. */
function Fry({ bay: { tank, high, half } }: { bay: Bay }) {
  const intro = useStore((s) => s.phase === 'intro'), mesh = useRef<THREE.InstancedMesh>(null), N = 210
  useFrame(({ clock }) => {
    if (!mesh.current) return
    const t = clock.elapsedTime, gone = 1 - THREE.MathUtils.smoothstep(dive.p, 0.55, 0.9)
    for (let i = 0; i < N; i++) {
      const n = i % 6, k = Math.floor(i / 6), way = n % 2 ? 1 : -1, a = way * t * (0.16 + n * 0.02) + n * 1.7 + (k % 12) * 0.07, wide = half.x * (0.35 + (n % 3) * 0.16), x = ((n % 3) - 1) * half.x * 0.75 + Math.cos(a) * wide * 0.7 + (k % 3) * 0.7, z = 26 + (n / 6) * Math.max(6, tank.front - 42) + Math.sin(a) * 7 + Math.floor(k / 12) * 0.9
      fry.position.set(x, high * (0.24 + n * 0.11) + Math.sin(a * 3 + k) * 0.6 + (k % 4) * 0.55, z)
      fry.rotation.set(0, Math.atan2(-Math.sin(a) * wide * way, Math.cos(a) * 7 * way) + Math.sin(t * 9 + i) * 0.16, 0); fry.scale.set(0.07, 0.17, 0.46).multiplyScalar(gone); fry.updateMatrix(); mesh.current.setMatrixAt(i, fry.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return intro ? <instancedMesh ref={mesh} args={[undefined, undefined, N]} frustumCulled={false} raycast={nothing}><octahedronGeometry args={[1, 0]} /><meshStandardMaterial color="#d5eef0" emissive="#5f9aa3" emissiveIntensity={0.35} flatShading /></instancedMesh> : null
}
const fry = new THREE.Object3D()
/** Decorative schools come with the night outside, see `Night.tsx`, independently of battery and host status. */
function Lanternfish({ bay, posts }: { bay: Bay; posts: ReturnType<typeof hull> }) {
  const { high, half } = bay
  const mesh = useRef<THREE.InstancedMesh>(null)
  const skin = useRef<THREE.MeshBasicMaterial>(null)
  // They are small and many: with light detail each has fewer faces.
  const shape = useMemo(() => (detail.light ? coarse(lanternfish(), 7) : lanternfish()), [])
  const schools = 5, count = 12, aside = useMemo(() => Array.from({ length: schools * count }, () => new THREE.Vector3()), []), picture = useRef(0)
  useFrame(({ camera }) => {
    const fish = mesh.current
    if (!fish || !skin.current) return
    const night = sea.night.value
    fish.visible = night > 0.01
    skin.current.opacity = night
    if (!fish.visible) return
    const t = sea.time.value
    picture.current++
    for (let i = 0; i < schools * count; i++) {
      const row = Math.floor(i / count), k = i % count, dir = row % 2 ? -1 : 1
      const a = row * 2.4 + dir * (t * 0.115 - k * 0.054)
      const width = half.x * 0.69, depth = 7
      fry.position.set(width * Math.cos(a) + 1.2 * Math.sin(i * 3.8),
        high * (0.28 + row * 0.145) + Math.sin(i * 4.2 + t * 0.65) * 1.35,
        10 + depth * Math.sin(a) + Math.cos(i * 2.6) * 2)
      // What is in their way stands still, and they are slow: with light detail each looks at every fourth picture.
      if (!detail.light) avoid(bay, posts, fry.position, 0.72, fry.position)
      else { if (picture.current < 2 || (i + picture.current) % 4 === 0) avoid(bay, posts, aside[i].copy(fry.position), 0.72, fry.position).sub(fry.position); fry.position.add(aside[i]) }
      const yaw = Math.atan2(-dir * width * Math.sin(a), dir * depth * Math.cos(a))
      fry.rotation.set(0, yaw + Math.sin(t * 5 + i) * 0.12, 0)
      fry.scale.setScalar((0.86 + (i % 4) * 0.12) * THREE.MathUtils.smoothstep(camera.position.distanceTo(fry.position), 3, 10))
      fry.updateMatrix()
      fish.setMatrixAt(i, fry.matrix)
    }
    fish.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh name="Lanternfish" ref={mesh} visible={false} args={[shape, undefined, schools * count]} frustumCulled={false} raycast={nothing}>
    <meshBasicMaterial ref={skin} vertexColors side={THREE.DoubleSide} color={[2.25, 2.25, 2.25]} toneMapped={false} transparent opacity={0} />
  </instancedMesh>
}

function World() {
  const view = useStore((s) => s.view), layout = useStore((s) => s.layout), focus = useStore(boardInFocus), room = useStore(roomLeft), { width, height } = useThree((s) => s.size)
  const shape = `${view.boards.map((b) => `${b.id}:${b.capacity ?? ''}:${b.kind === 'node' ? '' : b.tiles.length}:${lies(b)}:${b.inside}`).join()}/${!!view.host}/${spaceRoom(width, height).aspect}`
  // The same bay for every reading that changes no shoal.
  const place = usePlace(), wild = useMemo(() => layoutBay(view.boards, !!view.host, spaceRoom(width, height).aspect * 1.25), [shape, room]) // eslint-disable-line react-hooks/exhaustive-deps
  // Whether one is at home changes the tank, and nothing else of it.
  const home = useMemo(() => (place ? onTable(wild) : undefined), [wild, !!place]), bay = home ?? wild // eslint-disable-line react-hooks/exhaustive-deps
  const shoals = useMemo(() => new Map(view.boards.flatMap((b) => { const spot = bay.shoals.get(b.id); return spot ? [[b.id, shoalOf(b.tiles.map(lengthOf), freePlaces(b), spot.r)] as const] : [] })), [view, bay])
  const ground = useMemo(() => bay, [groundOf(bay)]) // eslint-disable-line react-hooks/exhaustive-deps
  const city = useMemo(() => buildCity(ground), [ground]), posts = useMemo(() => { const { rocks, hill, weeds, den, shade, posts } = buildRocks(ground); for (const g of [rocks, hill, weeds, den, shade]) g.dispose(); return [...city.posts, ...posts] }, [ground, city])
  const solid = useMemo(() => [...city.posts, ...hull(ground)], [city, ground])
  const around = useMemo(() => [...posts, ...hull(ground)], [posts, ground])
  // Each keeps its leader, whatever else comes and goes.
  const nodes = view.boards.filter((b) => b.kind === 'node').map((b) => b.id).sort()
  // In a real room there is no water and no city, unless they are in the tank: the shoals swim through the room.
  const indoors = useIndoors() && !place
  const batched = useBatched()
  const small = crowded(view.boards.reduce((n, b) => n + (bay.routes.has(b.id) ? b.tiles.length : 0), 0))
  if (!layout) return null
  return (
    <>
      <color attach="background" args={['#030506']} />{!indoors && <fogExp2 attach="fog" args={[HAZE, FOG]} />}
      <Swim bay={bay} posts={solid} /><Rig bay={bay} home={home} /><Cruise bay={bay} posts={posts} />{!home && <><Walls bay={bay} /><Look bay={bay} posts={around} /></>}<Eye bay={bay} />{home && place ? <Home bay={bay} metre={home.metre} ground={home.ground} place={place} /> : <Room bay={ground} />}<Fry bay={ground} /><Fingers bay={ground} />
      <Night bay={ground} indoors={indoors} /><group userData={{ rays }} />
      {!indoors && <><Water bay={ground} /><Lanternfish bay={ground} posts={solid} /><City bay={ground} city={city} /></>}
      {view.host && bay.wreck && <Wreck spot={bay.wreck} />}
      {view.boards.map((b) => { const spot = bay.shoals.get(b.id); return spot && <Shoal key={b.id} ground={(p) => bottom(p.x, p.z, bay.wreck)} board={b} spot={spot} free={shoals.get(b.id)!.free} leader={b.kind === 'node' ? leaderOf(nodes.indexOf(b.id), !!b.machine && isControlPlane(b.machine)) : undefined} away={!!focus && focus !== b.id && focus !== view.host?.id} /> })}
      {/* In one list, so that an animal that moves to another shoal stays the same one. */}
      {view.boards.flatMap((b) => { const spot = bay.shoals.get(b.id); return spot ? b.tiles.map((t, i) => <Animal key={t.key} tile={t} nth={i} of={b.tiles.length} small={small} bay={bay} posts={solid} slot={shoals.get(b.id)!.taken[i]} spot={spot} board={b.id} dead={b.machine?.status === 'down'} />) : [] })}
      {batched && <Herd />}
      <Breath bay={bay} />
      <Residents bay={ground} />
      <Wonders bay={ground} />
      <Cables color={CORAL} />
      <Names />
      <Effects bloom={0.55} threshold={0.82} />
    </>
  )
}

const rays: RayWorld = { open: 6, lift: 0.02, far: 400, still: 10, least: 0.3 }

export default { World } satisfies ThemeScene
