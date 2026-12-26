import { Billboard } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Status } from '../../../shared/universe.ts'
import type { Board, Tile } from '../../core/arrange.ts'
import { bytes, cores, headline, needsAttention, percent } from '../../core/format.ts'
import { groundAspect } from '../../core/layout.ts'
import { hash, seeded } from '../../core/random.ts'
import { layoutSpace, TILT, type Place, type Space } from '../../core/space.ts'
import { matches, reducedMotion, relatedTo, restartedToday, useStore } from '../../core/store.ts'
import { printTop } from '../../scene/labels.ts'
import { anchors, arrival, Cables, CameraRig, Label, useWide } from '../../scene/shared.tsx'
import { Effects } from '../crt/Effects.tsx'
import type { ThemeScene } from '../types.ts'
import { airMaterial, cloudTexture, glowTexture, planetMaterial, starMaterial } from './materials.ts'
import { buildPlanet, light, countries, countryAt, toSphere, type Country } from './planet.ts'

const TAU = Math.PI * 2, LIME = '#c8ff1f', RED = '#ff4a2a', AMBER = '#ffb038'
/** From close by the camera stands lower, and planets look straight at it. */
const CLOSE = 0.34
const FLIGHT = 1.9
const smooth = new THREE.IcosahedronGeometry(1, 8), ball = new THREE.IcosahedronGeometry(1, 1)
const statusColor: Record<Status, string> = { healthy: '#7fe8a4', degraded: '#ff9d1f', down: '#ff2a1a', dormant: '#bfe6ff', unknown: '#8b95a5' }

const useDispose = <T extends { dispose(): void }>(thing: T): T => {
  useEffect(() => () => thing.dispose(), [thing])
  return thing
}
const ease = (rate: number, dt: number) => (reducedMotion() ? 1 : 1 - Math.exp(-rate * Math.min(dt, 0.1)))

function points(count: number, at: (r: () => number) => [number, number, number, string, number], seed: number) {
  const r = seeded(seed), position = new Float32Array(count * 3), color = new Float32Array(count * 3), c = new THREE.Color()
  for (let i = 0; i < count; i++) {
    const [x, y, z, hex, light] = at(r)
    position.set([x, y, z], i * 3)
    c.set(hex).multiplyScalar(light).toArray(color, i * 3)
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(position, 3)).setAttribute('color', new THREE.BufferAttribute(color, 3))
}

function Sky() {
  const sky = useRef<THREE.Group>(null)
  const stars = useDispose(useMemo(() => points(6000, (r) => {
    const a = r() * TAU, u = r() * 2 - 1, d = 1500, k = Math.sqrt(1 - u * u)
    return [Math.cos(a) * k * d, u * d, Math.sin(a) * k * d, ['#ffffff', '#ffe2bd', '#bcd4ff', '#d3b8ff'][Math.floor(r() * 4)], 0.12 + r() ** 5 * 1.5]
  }, 4), []))
  const clouds = useMemo(() => {
    const r = seeded(21)
    return Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * TAU + r() * 0.4, d = 1150, y = -900 + r() * 1100
      return { position: [Math.cos(a) * d, y, Math.sin(a) * d] as [number, number, number], color: ['#1b1fff', '#3a12c9', '#0e5f58', '#7a1240', '#1436e0'][Math.floor(r() * 5)], size: 420 + r() * 560, turn: r() * TAU, opacity: 0.12 + r() * 0.16 }
    })
  }, [])
  // The sky follows the camera, so it stays at an infinite distance.
  useFrame(({ camera }, dt) => {
    if (!sky.current) return
    sky.current.position.copy(camera.position)
    if (!reducedMotion()) sky.current.rotation.y += dt * 0.0015
  })
  return (
    <group ref={sky}>
      <points geometry={stars} frustumCulled={false}><pointsMaterial vertexColors size={2} sizeAttenuation={false} transparent depthWrite={false} blending={THREE.AdditiveBlending} /></points>
      {clouds.map((c, i) => <sprite key={i} position={c.position} scale={[c.size, c.size * 0.72, 1]}><spriteMaterial map={cloudTexture()} color={c.color} rotation={c.turn} opacity={c.opacity} transparent depthWrite={false} blending={THREE.AdditiveBlending} /></sprite>)}
    </group>
  )
}

/** Key light at the viewer's upper left: a planet in view is never a silhouette. */
function CameraLight() {
  const light = useRef<THREE.DirectionalLight>(null)
  const target = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ camera }) => {
    light.current?.position.set(-7, 7, 8).applyQuaternion(camera.quaternion).add(camera.position)
    target.position.copy(camera.position)
  })
  return <><hemisphereLight args={['#cfdcff', '#2a2438', 0.85]} /><primitive object={target} /><directionalLight ref={light} target={target} intensity={2.4} color="#fff4e2" /></>
}

const place = (p: { x: number; z: number }) => new THREE.Vector3(p.x, 0, p.z)

function Rig({ space, focus }: { space: Space; focus?: string }) {
  const frame = useMemo(() => {
    const one = focus ? space.planets.get(focus) : undefined
    const { x, z } = space.half
    const target = one ? place(one) : new THREE.Vector3()
    const points = one
      ? [[1.42, 0], [-1.42, 0], [0, 1.42], [0, -1.55]].map(([a, b]) => new THREE.Vector3(a * one.r, b * one.r, 0))
      : [...space.planets.values()].flatMap((p) => [[1.3, 0, 0], [-1.3, 0, 0], [0, 0, -1.5], [0, 0, 2]].map(([a, b, c]) => new THREE.Vector3(p.x + a * p.r + Math.sign(a) * 1.3, b, p.z + c * p.r)))
        .concat([[x, 0], [-x, 0], [0, -z], [0, z]].map(([a, b]) => new THREE.Vector3(a, 0, b)))
    return { target, tilt: one ? CLOSE : TILT, points, reach: new THREE.Box3(new THREE.Vector3(-x, -6, -z), new THREE.Vector3(x, 6, z)), ground: !one, centre: !one }
  }, [space, focus])
  return <CameraRig frame={frame} id={`${focus}/${[frame.target.x, frame.target.z, ...frame.points.map((p) => p.length())].map((n) => n.toFixed(1)).join()}`} />
}

function Ellipse({ a, b, color, dashed, opacity }: { a: number; b: number; color: string; dashed?: boolean; opacity: number }) {
  const line = useMemo(() => {
    const p = Array.from({ length: 241 }, (_, i) => new THREE.Vector3(Math.cos((i / 240) * TAU) * a, 0, Math.sin((i / 240) * TAU) * b))
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), dashed ? new THREE.LineDashedMaterial({ dashSize: 0.9, gapSize: 0.6, transparent: true }) : new THREE.LineBasicMaterial({ transparent: true, depthWrite: false }))
    l.computeLineDistances()
    return l
  }, [a, b, dashed])
  useEffect(() => { (line.material as THREE.LineBasicMaterial).color.set(color); line.material.opacity = opacity }, [line, color, opacity])
  useEffect(() => () => { line.geometry.dispose(); line.material.dispose() }, [line])
  return <primitive object={line} />
}

/** The physical machine: everything that goes round it stops with it. */
function Sun({ space }: { space: Space }) {
  const host = useStore((s) => s.view.host)!
  const elsewhere = useStore((s) => !!s.focus.boardId)
  const dead = host.status === 'down'
  const material = useDispose(useMemo(() => starMaterial('#ffb347'), []))
  const halo = useRef<THREE.Sprite>(null), body = useRef<THREE.Group>(null)
  const heat = useRef(1), near = useRef(1), wide = useWide()
  const r = space.sun
  useFrame(({ clock }, dt) => {
    const t = reducedMotion() ? 0 : clock.elapsedTime
    heat.current += (Number(!dead) - heat.current) * ease(1.6, dt)
    material.uniforms.uTime.value = t
    material.uniforms.uHeat.value = 0.4 * heat.current
    material.uniforms.uColor.value.set('#260806').lerp(warm, heat.current)
    if (halo.current) { halo.current.scale.setScalar(r * (4.6 + Math.sin(t * 0.7) * 0.12)); halo.current.material.opacity = 0.62 * heat.current }
    // Seen from a planet the sun would only be in the way.
    near.current += (Number(!elsewhere || wide) - near.current) * ease(5, dt)
    body.current?.scale.setScalar(Math.max(0.001, arrival(clock.elapsedTime, 0, 1) * near.current))
  })
  return (
    <group ref={body}>
      <mesh geometry={smooth} material={material} scale={r} onClick={(e) => { if (e.delta < 6) { e.stopPropagation(); useStore.getState().travel({ boardId: host.id }) } }} />
      <sprite ref={halo} raycast={() => null}><spriteMaterial map={glowTexture()} color="#ff9a3c" transparent depthWrite={false} blending={THREE.AdditiveBlending} /></sprite>
      {!elsewhere && (
        <Label center position={[0, -r * 0.95, r * 0.9]} zIndexRange={[9, 0]}>
          <button className="board-label host sun" data-dead={dead} onClick={() => useStore.getState().travel({ boardId: host.id })}><b>{host.name}</b><small>{dead ? 'stopped' : 'one physical machine'}</small></button>
        </Label>
      )}
    </group>
  )
}
const warm = new THREE.Color('#ffb347')

const ringGeometry = new THREE.PlaneGeometry(2.7, 2.7)
/** Memory in use, as a ring that always faces you; the gap is free memory. */
function MemoryRing({ ratio, dead }: { ratio: number; dead: boolean }) {
  const material = useDispose(useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uRatio: { value: 0 }, uColor: { value: new THREE.Color() }, uTime: { value: 0 } },
    vertexShader: 'varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uRatio,uTime;uniform vec3 uColor;varying vec2 vP;
      void main(){float r=length(vP),w=fwidth(r);float a=atan(vP.x,vP.y)/6.28318;a=a<0.?a+1.:a;
        float band=smoothstep(1.2-w,1.2,r)*smoothstep(1.262+w,1.262,r),thin=smoothstep(1.225-w,1.225,r)*smoothstep(1.237+w,1.237,r);
        float on=step(a,uRatio);float run=pow(max(0.,sin((a*3.-uTime*.12)*6.28318)),12.);
        gl_FragColor=vec4(mix(vec3(.5,.6,.8),uColor*(1.+run*.9),on),mix(thin*.4,band,on));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  }), []))
  useFrame(({ clock }, dt) => {
    const u = material.uniforms
    u.uRatio.value += ((dead ? 0 : Math.min(1, ratio)) - u.uRatio.value) * ease(2.5, dt)
    u.uColor.value.set(ratio > 0.85 ? AMBER : LIME)
    if (!reducedMotion()) u.uTime.value = clock.elapsedTime
  })
  return <Billboard><mesh geometry={ringGeometry} material={material} raycast={() => null} /></Billboard>
}

const dummy = new THREE.Object3D()
/** Small craft on a tilted orbit: more apps, more craft; more CPU, more speed. */
function Satellites({ board }: { board: Board }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const turn = useRef(hash(board.id) % 10)
  const n = Math.min(9, 2 + Math.round(board.tiles.length / 5))
  useFrame((_, dt) => {
    if (!mesh.current) return
    if (!reducedMotion()) turn.current += Math.min(dt, 0.1) * (0.1 + (board.machine?.cpuRatio ?? 0) * 1.6)
    for (let i = 0; i < n * 5; i++) {
      const craft = Math.floor(i / 5), tail = i % 5
      const a = turn.current + (craft / n) * TAU - tail * 0.035, r = 1.33 + (craft % 3) * 0.045
      dummy.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.34, Math.sin(a) * r * 0.94)
      dummy.scale.setScalar(0.013 * (1 - tail * 0.18))
      dummy.updateMatrix()
      mesh.current.setMatrixAt(i, dummy.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh key={n} ref={mesh} rotation={[0.25, 0, 0.42]} args={[ball, undefined, n * 5]} frustumCulled={false} raycast={() => null}><meshBasicMaterial color="#d9f4ff" toneMapped={false} /></instancedMesh>
}

/** What a place needs to know to stand on a planet that moves. */
interface Ground { position: THREE.Vector3; turn: THREE.Quaternion; scale: number }
const grounds = new Map<string, Ground>()
const X = new THREE.Vector3(1, 0, 0)

function Planet({ board, at, list, order }: { board: Board; at: Place; list: Country[]; order: number }) {
  const { travel } = useStore.getState()
  const focused = useStore((s) => s.focus.boardId === board.id)
  const elsewhere = useStore((s) => !!s.focus.boardId && s.focus.boardId !== board.id)
  const wide = useWide()
  const dead = board.machine?.status === 'down', stranded = board.kind === 'stranded'
  const ratio = board.capacity ? Math.min(1, ((board.used ?? 0) + (board.incoming ?? 0)) / board.capacity) : undefined
  const group = useRef<THREE.Group>(null), globe = useRef<THREE.Group>(null)
  const [hot, setHot] = useState<Tile>()
  const hidden = elsewhere && !wide
  // Readings change all the time: rebuild the ground only when the map does.
  const shape = `${dead}/${list.map((c) => `${c.key}:${c.color}:${[c.u, c.v, c.w, c.h].map((n) => n.toFixed(3)).join()}`).join('|')}`
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geometry = useDispose(useMemo(() => buildPlanet(board, list, dead), [board.id, shape]))
  const material = useDispose(useMemo(() => planetMaterial.clone(), []))
  const filter = useStore((s) => s.filter), chosen = useStore((s) => s.focus.bodyId), universe = useStore((s) => s.universe)
  // Only names count: the list itself is new at every reading.
  const lit = list.map((c) => {
    if (filter) return !!c.tile && matches(c.tile.body, filter)
    return !chosen || c.tile?.body.id === chosen || (!!c.tile && relatedTo(universe, chosen).has(c.tile.body.id))
  })
  const all = !filter && !chosen, picked = lit.join()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => light(geometry, (n) => all || !!lit[n]), [geometry, all, picked])
  const air = useDispose(useMemo(airMaterial, []))
  // From afar trees and houses are only specks.
  useEffect(() => { geometry.setDrawRange(0, focused ? Infinity : geometry.userData.bare) }, [geometry, focused])
  const seed = hash(board.id) % 9973
  const ground = useMemo<Ground>(() => ({ position: place(at), turn: new THREE.Quaternion().setFromAxisAngle(X, -TILT), scale: 0.001 }), [board.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { grounds.set(board.id, ground); return () => { grounds.delete(board.id) } }, [board.id, ground])
  const tilt = useRef(TILT), shown = useRef(1), dim = useRef(0), gone = filter && !lit.includes(true)
  useFrame(({ clock }, dt) => {
    if (!group.current || !globe.current) return
    const t = reducedMotion() ? 0 : clock.elapsedTime
    tilt.current += ((focused && !wide ? CLOSE : TILT) - tilt.current) * ease(4, dt)
    shown.current += (Number(!hidden) - shown.current) * ease(hidden ? 9 : 5, dt)
    dim.current += (Number(!!gone) * 0.6 - dim.current) * ease(7, dt)
    ground.position.lerp(goal.set(at.x, Math.sin(t * 0.5 + seed) * 0.12, at.z), ease(5, dt))
    // A slow sway instead of a full turn: apps must stay where you can find them.
    ground.turn.setFromEuler(euler.set(-tilt.current, Math.sin(t * 0.16 + seed) * 0.1, 0))
    ground.scale = Math.max(0.001, at.r * arrival(clock.elapsedTime, 0.35 + order * 0.09, 0.9) * shown.current)
    group.current.position.copy(ground.position)
    group.current.scale.setScalar(ground.scale)
    group.current.visible = shown.current > 0.02
    globe.current.quaternion.copy(ground.turn)
    material.color.setScalar(1 - dim.current)
    const bad = dead || stranded
    air.uniforms.uColor.value.set(bad ? '#ff3a1a' : board.id === 'idle' ? '#bfe6ff' : '#5fb8ff')
    air.uniforms.uPower.value = (bad ? 0.85 + Math.sin(t * 3) * 0.3 : 0.55) * (1 - dim.current)
  })
  const under = (e: { point: THREE.Vector3 }) => countryAt(list, local.copy(e.point).sub(ground.position).applyQuaternion(inverse.copy(ground.turn).invert()).normalize(), seed)?.tile
  useEffect(() => { document.body.style.cursor = hot ? 'pointer' : ''; return () => { document.body.style.cursor = '' } }, [hot])
  const cut = board.kind === 'node' ? board.name.lastIndexOf(' ') : -1
  const spot = hot && list.find((c) => c.tile?.key === hot.key)
  return (
    <group ref={group}>
      <group ref={globe}>
        <mesh
          geometry={geometry} material={material}
          onClick={(e) => { if (e.delta < 6) { e.stopPropagation(); const tile = under(e); travel(focused && tile ? { boardId: board.id, bodyId: tile.body.id } : { boardId: board.id }) } }}
          onPointerMove={(e) => { e.stopPropagation(); setHot(under(e)) }} onPointerOut={() => setHot(undefined)}
        />
        {hot && spot && !hidden && <group position={toSphere(spot.u, spot.v).multiplyScalar(1.12)}><Tip tile={hot} /></group>}
      </group>
      <mesh geometry={smooth} material={air} scale={1.2} raycast={() => null} />
      {ratio !== undefined && <MemoryRing ratio={ratio} dead={dead} />}
      {board.machine?.cpuRatio !== undefined && !dead && <Satellites board={board} />}
      {!hidden && (
        <Billboard>
          <Label center position={[0, -1.3, 0]} zIndexRange={[9, 0]}>
            <button className="board-label planet" data-dead={dead || stranded} data-focus={focused} aria-label={board.name} onClick={() => travel({ boardId: board.id })}>
              {cut > 0 && <span>{board.name.slice(0, cut)}</span>}
              <b>{board.name.slice(cut + 1)}</b>
              <small data-high={!dead && ratio !== undefined && ratio > 0.85}>{dead ? 'stopped' : ratio !== undefined ? percent(ratio) : board.tiles.length}</small>
            </button>
          </Label>
        </Billboard>
      )}
    </group>
  )
}
const goal = new THREE.Vector3(), local = new THREE.Vector3(), inverse = new THREE.Quaternion(), euler = new THREE.Euler()

const Tip = ({ tile: { body, pods, bytes: used } }: { tile: Tile }) => (
  <Label center zIndexRange={[30, 30]}>
    <span className="tip" data-status={body.status}><b>{body.name}</b><small>{body.status === 'healthy' && pods.length ? `${bytes(used)}, ${cores(pods.reduce((n, m) => n + (m.cpuCores ?? 0), 0))}` : body.statusReason ?? headline(body)}</small></span>
  </Label>
)

const pole = new THREE.CylinderGeometry(0.02, 0.028, 1, 6).translate(0, 0.5, 0)
const cloth = new THREE.PlaneGeometry(1.6, 1, 12, 5).translate(0.8, -0.5, 0)
/** Dyed cloth with the print on top. Not hidden by the ground: near the edge of a planet it would be cut in half. */
function cloths(print: THREE.Texture) {
  const m = new THREE.MeshBasicMaterial({ map: print, transparent: true, side: THREE.DoubleSide, toneMapped: false, depthTest: false })
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 ink=texture2D(map,vMapUv);diffuseColor.rgb=mix(diffuseColor.rgb,ink.rgb*.88,ink.a);') }
  m.customProgramCacheKey = () => 'cloth'
  return m
}
/** Flags are drawn over the ground, so the pointer must find them first too. */
function onTop(this: THREE.Mesh, ray: THREE.Raycaster, hits: THREE.Intersection[]) {
  const n = hits.length
  THREE.Mesh.prototype.raycast.call(this, ray, hits)
  for (const h of hits.slice(n)) h.distance = Math.max(0, h.distance - 8)
}
let waved = -1
/** All flags share one cloth, so waving costs the same for one or for two hundred. */
function wave(t: number) {
  if (waved === t) return
  waved = t
  const p = cloth.getAttribute('position')
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(x * 4 - t * 4) * 0.07 * (x / 1.6)) }
  p.needsUpdate = true
}
const streak = new THREE.CylinderGeometry(0.022, 0.002, 0.5, 5).translate(0, 0.25, 0)
const from = new THREE.Vector3(), to = new THREE.Vector3(), normal = new THREE.Vector3(), parent = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)

/** The flag of an app stands in its country, and flies to another planet when the app moves. */
function Flag({ tile, country, board, tall }: { tile: Tile; country: Country; board: string; tall: boolean }) {
  const { body } = tile
  const { travel } = useStore.getState()
  const selected = useStore((s) => s.focus.bodyId === body.id)
  const here = useStore((s) => s.focus.boardId === board)
  const wide = useWide()
  const anywhere = useStore((s) => !!s.focus.boardId)
  const muted = useStore((s) => s.filter ? !matches(body, s.filter) : !!s.focus.bodyId && s.focus.bodyId !== body.id && !relatedTo(s.universe, s.focus.bodyId).has(body.id))
  const [hot, setHot] = useState(false)
  const group = useRef<THREE.Group>(null), flag = useRef<THREE.Group>(null), ship = useRef<THREE.Mesh>(null), trouble = useRef<THREE.Group>(null), meteor = useRef<THREE.Mesh>(null), wavefront = useRef<THREE.Mesh>(null)
  const span = Math.sqrt(country.w * 2.3 * country.h * 1.72 * Math.max(0.2, toSphere(country.u, country.v).z))
  // Flags are a fraction of the planet; from afar only those that need a look are shown.
  const size = THREE.MathUtils.clamp(span * 0.5, 0.07, 0.2)
  const dark = body.status === 'dormant'
  const print = useDispose(useMemo(() => size > 0.105 ? printTop(2.7, 1.69, body.name, body.icon, '#ffffff', 2) : printTop(1.5, 0.94, body.name, body.icon, '#ffffff', 2), [body.name, body.icon, size > 0.105]))
  const back = useMemo(() => new THREE.Color(country.color).lerp(new THREE.Color('#0a0d18'), dark ? 0.86 : 0.84), [country.color, dark])
  // A simulation breaks so much at once that flags would only hide it.
  const attention = useStore((s) => !s.impact) && needsAttention(body)
  const down = body.status === 'down'
  const fabric = useDispose(useMemo(() => cloths(print), [print]))
  useEffect(() => { fabric.color.set(selected ? '#3f5a00' : attention && !here ? (down ? '#b3200f' : '#a85c00') : back) }, [fabric, selected, back, attention, here, down])
  const seed = hash(tile.key)
  const flight = useRef({ board, start: -10, from: new THREE.Vector3() }), last = useRef(new THREE.Vector3())
  const shown = useRef(0), change = useRef({ status: body.status, at: -10 })
  const restarted = useMemo(() => restartedToday(body), [body])
  const anchor = `${body.id}@${board}`
  useEffect(() => () => { anchors.delete(anchor) }, [anchor])
  useEffect(() => { if (hot) document.body.style.cursor = 'pointer'; return () => { document.body.style.cursor = '' } }, [hot])
  useFrame(({ clock, camera }, dt) => {
    const g = group.current, ground = grounds.get(board)
    if (!g || !ground || !flag.current) return
    const now = clock.elapsedTime, calm = reducedMotion(), f = flight.current
    if (!calm) wave(now)
    if (f.board !== board) {
      f.board = board
      f.from.copy(last.current)
      // One after another, as a scheduler would place them.
      f.start = calm ? -10 : now + 0.9 + (seed % 100) / 40
    }
    normal.copy(toSphere(country.u, country.v)).applyQuaternion(ground.turn)
    to.copy(normal).multiplyScalar(ground.scale * 1.02).add(ground.position)
    const p = THREE.MathUtils.clamp((now - f.start) / FLIGHT, 0, 1), flying = p < 1 && now - f.start < FLIGHT && f.start > 0
    if (flying) {
      const k = THREE.MathUtils.smootherstep(p, 0, 1)
      from.copy(g.position)
      g.position.lerpVectors(f.from, to, k)
      g.position.y += Math.sin(p * Math.PI) * (3 + f.from.distanceTo(to) * 0.16)
      if (ship.current && from.distanceToSquared(g.position) > 1e-6) ship.current.quaternion.setFromUnitVectors(UP, from.subVectors(g.position, from).normalize())
      g.quaternion.identity()
      g.scale.setScalar(1)
    } else {
      g.position.copy(to)
      g.quaternion.setFromUnitVectors(UP, normal)
      g.scale.setScalar(ground.scale)
      last.current.copy(to)
    }
    if (ship.current) ship.current.visible = flying && p > 0
    const facing = normal.dot(from.subVectors(camera.position, to).normalize()) > 0.02
    const visible = !flying && facing && !muted && ground.scale > 0.05 && ((here && (tall || attention || selected)) || hot || ((!anywhere || wide) && attention))
    shown.current += (Number(visible) - shown.current) * ease(6, dt)
    flag.current.visible = shown.current > 0.02
    const s = (here ? size : Math.max(size, 0.3)) * shown.current * (selected ? 1.45 : hot ? 1.2 : 1)
    flag.current.scale.setScalar(Math.max(0.001, s))
    // The cloth faces the viewer, or names would be unreadable half the time.
    const c = flag.current.children[1]
    c.quaternion.copy(parent.copy(g.quaternion).invert().multiply(camera.quaternion))
    let at = anchors.get(anchor)
    if (!at) anchors.set(anchor, (at = new THREE.Vector3()))
    at.copy(normal).multiplyScalar(ground.scale * size * (selected ? 1.5 : 1)).add(to)
    // A wave leaves the country when the state of the app changes while you watch.
    if (change.current.status !== body.status) change.current = { status: body.status, at: now }
    if (wavefront.current) {
      const q = (now - change.current.at) / 1.6
      wavefront.current.visible = q < 1 && !calm
      wavefront.current.scale.setScalar(0.05 + (1 - (1 - Math.min(1, q)) ** 3) * 0.6)
      ;(wavefront.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - q)
    }
    trouble.current?.children.forEach((m, i) => {
      const q = calm ? 0.4 : (now * 0.28 + i / 5) % 1
      m.position.set(Math.sin(i * 2.4) * 0.03, 0.04 + q * 0.36, Math.cos(i * 2.4) * 0.03)
      m.scale.setScalar(0.06 + q * 0.2)
      ;(m as THREE.Sprite).material.opacity = Math.sin(q * Math.PI) * 0.8
    })
    if (meteor.current) {
      const q = ((now + (seed % 60) / 10) % 6) / 0.8
      meteor.current.visible = q < 1 && !calm && !flying && (here || !anywhere)
      meteor.current.position.y = (1 - q) * 1.1
    }
  })
  return (
    <group ref={group}>
      <group ref={flag}>
        <mesh geometry={pole} raycast={() => null}><meshStandardMaterial color="#e9e3d6" /></mesh>
        <group position={[0, 1, 0]}>
          <mesh geometry={cloth} raycast={onTop} onPointerMove={(e) => e.stopPropagation()} onClick={(e) => { if (e.delta < 6) { e.stopPropagation(); travel({ boardId: board, bodyId: body.id }) } }} onPointerOver={(e) => { e.stopPropagation(); setHot(true) }} onPointerOut={() => setHot(false)}>
            <primitive object={fabric} attach="material" />
          </mesh>
        </group>
        {hot && <group position={[0.8, 1.35, 0]}><Tip tile={tile} /></group>}
      </group>
      <mesh ref={ship} geometry={streak} visible={false} scale={[6, 3.2, 6]} raycast={() => null}><meshBasicMaterial color={tile.color} toneMapped={false} /></mesh>
      <mesh ref={wavefront} visible={false} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} raycast={() => null}><ringGeometry args={[0.9, 1, 48]} /><meshBasicMaterial color={statusColor[body.status]} transparent depthWrite={false} side={THREE.DoubleSide} /></mesh>
      {down && (attention || here) && <group ref={trouble}>{[0, 1, 2, 3, 4].map((i) => <sprite key={i} raycast={() => null}><spriteMaterial map={cloudTexture()} color={i % 2 ? '#7a625a' : '#ff6a2a'} transparent depthWrite={false} /></sprite>)}</group>}
      {restarted && <mesh ref={meteor} geometry={streak} scale={0.55} visible={false} raycast={() => null}><meshBasicMaterial color="#ffc27a" toneMapped={false} /></mesh>}
    </group>
  )
}

/** Things move under a pointer that rests: ask again what is there, so that a click does what the tip says. */
function Pointer() {
  const last = useRef(0)
  useFrame(({ clock, events }) => { if (clock.elapsedTime - last.current > 0.15) { last.current = clock.elapsedTime; events.update?.() } })
  return null
}

function World() {
  const view = useStore((s) => s.view)
  const layout = useStore((s) => s.layout)
  const focus = useStore((s) => s.focus.boardId)
  const wide = useWide()
  const { width, height } = useThree((s) => s.size)
  const aspect = groundAspect(width, height)
  const space = useMemo(() => layoutSpace(view, aspect), [view, aspect])
  const maps = useMemo(() => new Map(layout ? view.boards.map((b) => [b.id, countries(b, layout, b.machine?.status === 'down')]) : []), [view, layout])
  if (!layout) return null
  const near = !!focus && !wide
  // Names of the largest only: the rest answer when pointed at, and are all in the list.
  const tall = new Set([...maps].flatMap(([id, list]) => { const board = view.boards.find((b) => b.id === id)!; return [...list].filter((c) => c.tile).sort((a, b) => b.w * b.h - a.w * a.h).slice(0, board.capacity ? 9 : 16).map((c) => c.key) }))
  return (
    <>
      <color attach="background" args={['#020308']} />
      <Rig space={space} focus={near ? focus : undefined} />
      <CameraLight />
      <Pointer />
      <Sky />
      {!near && space.orbits.map((o, i) => <Ellipse key={i} {...o} color="#9fb4ff" opacity={0.16} />)}
      {space.border && !near && <Ellipse {...space.border} dashed color={view.host?.status === 'down' ? RED : LIME} opacity={0.6} />}
      {view.host && space.sun > 0 && <Sun space={space} />}
      {view.boards.map((b, i) => <Planet key={b.id} board={b} at={space.planets.get(b.id)!} list={maps.get(b.id) ?? []} order={i} />)}
      {view.boards.flatMap((b) => (maps.get(b.id) ?? []).flatMap((c) => (c.tile ? [<Flag key={c.key} tile={c.tile} country={c} board={b.id} tall={tall.has(c.key)} />] : [])))}
      <Cables color={LIME} />
      <Effects bloom={0.7} threshold={0.85} />
    </>
  )
}

export default { World } satisfies ThemeScene
