import { Billboard } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Status } from '../../../shared/universe.ts'
import type { Board, Tile } from '../../../shared/rules/arrange.ts'
import { aside, bytes, cores, cpuLevel, expiring, fullness, holed, headline, needsAttention, percent } from '../../../shared/rules/format.ts'
import { drawn } from '../../core/drawn.ts'
import { spaceRoom, panelSize, type Layout } from '../../core/layout.ts'
import { detail } from '../../core/detail.ts'
import { hash, seeded } from '../../../shared/rules/random.ts'
import { flow, layoutSpace, TILT, whereAt, type Place, type Space } from '../../core/space.ts'
import { sharesOn } from '../../../shared/rules/gpu.ts'
import { useIndoors } from '../../core/headset.ts'
import { boardInFocus, roomLeft, matches, reducedMotion, relatedTo, restartedToday, useStore } from '../../core/store.ts'
import { anchors, arrival, Cables, CameraRig, Label, onGlass, slack, useTaps, useWide } from '../../scene/shared.tsx'
import type { RayWorld } from '../../scene/rays/afloat.ts'
import { settle, voyage } from '../../scene/voyage.ts'
import { Effects } from '../crt/Effects.tsx'
import { BodyPicture } from '../../ui/Icon.tsx'
import type { ThemeScene } from '../types.ts'
import { airMaterial, cloudTexture, daylight, glowTexture, planetMaterial, starMaterial } from './materials.ts'
import { buildPlanet, chart, claimsOf, dye, light, people, tintOf, type Chart, type Claims, type Country, type Land, type Mover, type Road } from './planet.ts'
import { Flares, Heavens } from './Heavens.tsx'
import { Act, Carts, Sails } from './Life.tsx'
import { Crack, Curtain, Shield, Visitors, Volcano, Waiting, type Whereabouts } from './Visitors.tsx'
import { mends } from '../../../shared/rules/mend.ts'
import { recent, type Pulse } from '../../../shared/rules/pulse.ts'
import { elders, landmarkKey } from '../../../shared/rules/landmarks.ts'
import { Accretion, Aurora, Clients, Clouds, Lamps, Towns, Sea, Moons, Rings } from './sights.tsx'
import { worlds, worldsFor, type World as Kind } from './worlds.ts'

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
  const stars = useDispose(useMemo(() => points(detail.light ? 2500 : 6000, (r) => {
    const a = r() * TAU, u = r() * 2 - 1, d = 1500, k = Math.sqrt(1 - u * u)
    return [Math.cos(a) * k * d, u * d, Math.sin(a) * k * d, ['#ffffff', '#ffe2bd', '#bcd4ff', '#d3b8ff'][Math.floor(r() * 4)], 0.12 + r() ** 5 * 1.5]
  }, 4), []))
  // Real stars twinkle, each in its own time, and are not all the same size.
  const twinkle = useDispose(useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: { value: 1 } }, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime,uScale;varying vec3 vC;float h(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.71)))*43758.54);}
      void main(){float a=h(position),b=h(position.zxy);float l=max(color.r,max(color.g,color.b));
        vC=color*(1.-.45*step(.7,b)*(.5+.5*sin(uTime*(.8+a*2.6)+a*40.)));
        gl_PointSize=uScale*(1.5+1.4*smoothstep(.5,1.6,l));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: 'varying vec3 vC;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(vC*(1.-smoothstep(.25,.5,r))*1.35,1.);\n#include <colorspace_fragment>\n}',
  }), []))
  const clouds = useMemo(() => {
    // Each covers much of the window: they are the dearest thing in the sky.
    const r = seeded(21), count = detail.light ? 6 : 22
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * TAU + r() * 0.4, d = 1150, y = -900 + r() * 1100
      return { position: [Math.cos(a) * d, y, Math.sin(a) * d] as [number, number, number], color: ['#1b1fff', '#3a12c9', '#0e5f58', '#7a1240', '#1436e0'][Math.floor(r() * 5)], size: 420 + r() * 560, turn: r() * TAU, opacity: 0.12 + r() * 0.16 }
    })
  }, [])
  // The sky follows the camera, so it stays at an infinite distance.
  useFrame(({ camera, clock, gl }, dt) => {
    if (!sky.current) return
    if (!reducedMotion()) twinkle.uniforms.uTime.value = clock.elapsedTime
    twinkle.uniforms.uScale.value = gl.getPixelRatio() * drawn.scale
    sky.current.position.copy(camera.position)
    if (!reducedMotion()) sky.current.rotation.y += dt * 0.0015
  })
  return (
    <group ref={sky}>
      <points geometry={stars} frustumCulled={false}><primitive object={twinkle} attach="material" /></points>
      {clouds.map((c, i) => <sprite key={i} position={c.position} scale={[c.size, c.size * 0.72, 1]}><spriteMaterial map={cloudTexture()} color={c.color} rotation={c.turn} opacity={c.opacity} transparent depthWrite={false} blending={THREE.AdditiveBlending} /></sprite>)}
    </group>
  )
}

/** Mountains and moons throw shadows, but no planet on another: a dark one has stopped. */
const rays: RayWorld = { open: 0.7, lift: 0.006, far: 3, star: true, least: 0.15 }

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

/** How much room a planet in focus takes: half the width in radii, with the plates, and its radius in pixels. */
function closeUp(width: number, height: number) {
  const free = width - panelSize(width, height).x
  // On a phone there is no room for plates.
  const side = width < 760 ? 1.42 : Math.max(1.42, (0.475 * free * PLATE.at) / Math.max(120, free / 2 - 185))
  return { side, radius: Math.min((0.475 * free) / side, (0.465 * (height - 64)) / 1.55) }
}

function Rig({ space, focus, star }: { space: Space; focus?: string; star: boolean }) {
  const { width, height } = useThree((s) => s.size)
  useStore(roomLeft)
  const { side } = closeUp(width, height)
  const frame = useMemo(() => {
    const one = focus ? space.planets.get(focus) : undefined
    const { x, z } = space.half
    const target = one ? place(whereAt(one, flow.time)) : new THREE.Vector3()
    const first = space.orbits[0]
    // The star comes with its closest orbit.
    const points = star && first ? [[first.a + 3, 0], [-first.a - 3, 0], [0, first.b + 4], [0, -first.b - 3]].map(([a, b]) => new THREE.Vector3(a, 0, b)) : one
      ? [[side, 0], [-side, 0], [0, 1.42], [0, -1.55]].map(([a, b]) => new THREE.Vector3(a * one.r, b * one.r, 0))
      : [...space.planets.values()].flatMap((p) => (p.orbit ? [[p.orbit.track.a, 0], [-p.orbit.track.a, 0], [0, p.orbit.track.b], [0, -p.orbit.track.b]].map(([x, z]) => ({ x, z, r: p.r })) : [p])).flatMap((p) => [[1.3, 0, 0], [-1.3, 0, 0], [0, 0, -1.5], [0, 0, 2]].map(([a, b, c]) => new THREE.Vector3(p.x + Math.sign(a) * (Math.max(1.3 * p.r, space.name.w / 2) + 1.2), b, p.z + c * p.r)))
        .concat([[x, 0], [-x, 0], [0, -z], [0, z]].map(([a, b]) => new THREE.Vector3(a, 0, b)))
    return { target, tilt: one ? CLOSE : TILT, points, reach: new THREE.Box3(new THREE.Vector3(-x, -6, -z), new THREE.Vector3(x, 6, z)), ground: !one, centre: !one }
  }, [space, focus, star, side])
  return <CameraRig frame={frame} id={`${focus}/${star}/${[frame.target.x, frame.target.z, ...frame.points.map((p) => p.length())].map((n) => n.toFixed(1)).join()}`} />
}

function Ellipse({ a, b, color, dashed, opacity, away }: { a: number; b: number; color: string; dashed?: boolean; opacity: number; away: boolean }) {
  const line = useMemo(() => {
    const p = Array.from({ length: 241 }, (_, i) => new THREE.Vector3(Math.cos((i / 240) * TAU) * a, 0, Math.sin((i / 240) * TAU) * b))
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), dashed ? new THREE.LineDashedMaterial({ dashSize: 0.9, gapSize: 0.6, transparent: true }) : new THREE.LineBasicMaterial({ transparent: true, depthWrite: false }))
    l.computeLineDistances()
    return l
  }, [a, b, dashed])
  useEffect(() => { (line.material as THREE.LineBasicMaterial).color.set(color) }, [line, color])
  useEffect(() => { line.material.opacity = 0 }, [line])
  useFrame((_, dt) => {
    line.material.opacity += (opacity * Number(!away || passing()) - line.material.opacity) * ease(4, dt)
    line.visible = line.material.opacity > 0.004
  })
  useEffect(() => () => { line.geometry.dispose(); line.material.dispose() }, [line])
  return <primitive object={line} />
}

/** On the way from one planet to another the whole system comes into view, and goes again before the landing. */
const passing = () => useStore.getState().moving && voyage.p > 0.14 && voyage.p < 0.56

/** The physical machine: everything that goes round it stops with it. */
function Sun({ space }: { space: Space }) {
  const host = useStore((s) => s.view.host)!
  const elsewhere = useStore((s) => !!boardInFocus(s))
  const dead = host.status === 'down'
  const material = useDispose(useMemo(() => starMaterial('#ffb347'), []))
  const halo = useRef<THREE.Sprite>(null), body = useRef<THREE.Group>(null)
  const mains = useStore((s) => s.universe?.power), battery = !!mains?.battery, ember = useRef(0)
  const heat = useRef(1), near = useRef([1, 0] as [number, number]), wide = useWide()
  const r = space.sun
  useEffect(() => { sunSize.now = r }, [r])
  useFrame(({ clock }, dt) => {
    const t = reducedMotion() ? 0 : clock.elapsedTime
    heat.current += (Number(!dead) - heat.current) * ease(1.6, dt)
    material.uniforms.uTime.value = t
    // On battery it burns low and red, and breathes slowly.
    ember.current += (Number(battery) - ember.current) * ease(1.2, dt)
    const breath = 1 - ember.current * (0.35 + 0.22 * Math.sin(t * 1.4))
    material.uniforms.uHeat.value = 0.4 * heat.current * breath
    material.uniforms.uColor.value.set('#260806').lerp(shade.copy(warm).lerp(low, ember.current), heat.current)
    if (halo.current) { halo.current.scale.setScalar(r * (4.6 + Math.sin(t * 0.7) * 0.12)); halo.current.material.opacity = 0.62 * heat.current * breath; halo.current.material.color.set('#ff9a3c').lerp(low, ember.current) }
    // Seen from a planet the sun would only be in the way.
    near.current = settle(...near.current, Number(!elsewhere || wide || passing()), 5, Math.min(dt, 0.05))
    body.current?.scale.setScalar(Math.max(0.001, arrival(clock.elapsedTime, 0, 1) * near.current[0]))
  })
  return (
    <group ref={body}>
      <mesh geometry={smooth} material={material} scale={r} onClick={(e) => { if (e.delta < slack()) { e.stopPropagation(); useStore.getState().travel({ boardId: host.id }) } }} />
      {!dead && <Flares radius={r} />}
      <sprite ref={halo} raycast={() => null}><spriteMaterial map={glowTexture()} color="#ff9a3c" transparent depthWrite={false} blending={THREE.AdditiveBlending} /></sprite>
      {!elsewhere && (
        // On the star itself: planets pass everywhere else.
        <Label center zIndexRange={[9, 0]}>
          <button className="board-label host sun" data-board={host.id} data-dead={dead} onClick={() => useStore.getState().travel({ boardId: host.id })}><b>{host.name}</b>{dead ? <small>stopped</small> : battery && <small>on battery{mains?.charge !== undefined && ` ${percent(mains.charge)}`}</small>}</button>
        </Label>
      )}
    </group>
  )
}
const warm = new THREE.Color('#ffb347'), low = new THREE.Color('#ff3b1c'), shade = new THREE.Color()

const ringGeometry = new THREE.PlaneGeometry(2.7, 2.7)
/** Memory in use, as a ring that always faces you; the gap is free memory. */
function MemoryRing({ ratio, dead }: { ratio: number; dead: boolean }) {
  const material = useDispose(useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uRatio: { value: 0 }, uColor: { value: new THREE.Color() }, uTime: { value: 0 } },
    vertexShader: 'varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uRatio,uTime;uniform vec3 uColor;varying vec2 vP;
      void main(){float r=length(vP),w=fwidth(r);float a=atan(vP.x,vP.y)/6.28318;a=a<0.?a+1.:a;
        float band=smoothstep(1.2-w,1.2,r)*(1.-smoothstep(1.262,1.262+w,r)),thin=smoothstep(1.225-w,1.225,r)*(1.-smoothstep(1.237,1.237+w,r));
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
/** Where visitors find what they look for. */
const homeOf = (bodyId: string) => { const { view, focus } = useStore.getState(), homes = view.homes.get(bodyId); return homes?.find((h) => h === focus.boardId) ?? homes?.[0] }
const where: Whereabouts = {
  home: homeOf,
  planet: (id) => { const g = grounds.get(id), near = boardInFocus(useStore.getState()); return g && (!near || near === id) ? g : undefined },
  site: (bodyId) => anchors.get(`${bodyId}@${homeOf(bodyId)}`),
}

/** Milliseconds without another reading before a map is drawn anew: soon when somebody came or went, later when only sizes changed. */
const SOON = 500, LATER = 3000
let read = 0
/** No reading has just come, and nobody is on the way from one planet to another. */
const resting = () => performance.now() - read > SOON && !useStore.getState().moving
/**
 * The ground of every planet. To share it out takes a moment, and readings may come many a second when somebody goes
 * through the past. So states and colours follow at once, on the ground as it is, and the ground follows when it is
 * quiet: one planet at a time, never on the way from one to another.
 */
function useLands(boards: Board[], layout: Layout | undefined): Map<string, Land> {
  const wanted = useMemo(() => new Map(layout ? boards.map((b) => [b.id, claimsOf(b, layout)]) : []), [boards, layout])
  useEffect(() => { read = performance.now() }, [wanted])
  const drawn = useRef(new Map<string, Chart>()), [turn, next] = useReducer((n: number) => n + 1, 0)
  const lands = useMemo(() => {
    const now = new Map<string, Chart>()
    // A planet that is new has no earlier ground to show.
    for (const [id, claims] of wanted) now.set(id, drawn.current.get(id) ?? chart(claims))
    drawn.current = now
    return new Map(layout ? boards.map((b) => [b.id, people(now.get(b.id)!, b, layout, b.machine?.status === 'down')]) : [])
  }, [wanted, turn]) // eslint-disable-line react-hooks/exhaustive-deps
  const latest = useRef(wanted)
  latest.current = wanted
  const ids = [...wanted.values()].map((c) => c.id).join()
  useEffect(() => {
    const since = performance.now()
    const behind = () => {
      const quiet = performance.now() - since, late = [...latest.current].filter(([id, c]) => drawn.current.get(id)?.id !== c.id && (quiet >= LATER || drawn.current.get(id)?.keys !== c.keys))
      // Who arrives comes first: the app is on its old planet until the new one has a place for it.
      const gains = ([id, c]: [string, Claims]) => { const had = new Set(drawn.current.get(id)?.countries.map((x) => x.key)); return [...c.claims, ...c.late].some((x) => !had.has(x.key)) }
      return late.find(gains) ?? late[0]
    }
    if ([...latest.current].every(([id, c]) => drawn.current.get(id)?.id === c.id)) return
    const every = setInterval(() => {
      if (!resting()) return
      const one = behind()
      if (one) { drawn.current = new Map(drawn.current).set(one[0], chart(one[1])); next() }
      else if (performance.now() - since >= LATER) clearInterval(every)
    }, 120)
    return () => clearInterval(every)
  }, [ids])
  return lands
}

/** What stands on a planet changes when it is quiet, one planet at a time. New ground is built at once, as its countries are counted anew. */
function useCalm(shape: string, land: string, order: number): string {
  const [held, hold] = useState({ shape, land }), now = held.land === land ? held : { shape, land }
  if (now !== held) hold(now)
  useEffect(() => {
    if (now.shape === shape) return
    const id = setInterval(() => { if (resting()) hold({ shape, land }) }, SOON + 90 * order)
    return () => clearInterval(id)
  }, [now.shape, shape, land, order])
  return now.shape
}

function Planet({ sunny, board, at, land, world, order }: { /** A star shines on it. */ sunny: boolean; board: Board; at: Place; land: Land; world: Kind; order: number }) {
  const list = land.countries
  const { travel } = useStore.getState()
  const focused = useStore((s) => s.focus.boardId === board.id)
  const elsewhere = useStore((s) => (boardInFocus(s) ?? board.id) !== board.id)
  const wide = useWide()
  const dead = board.machine?.status === 'down', stranded = board.kind === 'stranded'
  const ratio = board.capacity ? Math.min(1, ((board.used ?? 0) + (board.incoming ?? 0)) / board.capacity) : undefined
  const group = useRef<THREE.Group>(null), globe = useRef<THREE.Group>(null)
  const [hot, setHot] = useState<Tile>()
  const hidden = elsewhere && !wide, moving = useStore((s) => s.moving)
  // What was looked at stays complete until the camera has landed elsewhere.
  const seen = useRef(false)
  if (focused) seen.current = true
  else if (!moving) seen.current = false
  const whole = seen.current
  // Readings change all the time: rebuild the ground only when the map does.
  const links = useStore((s) => s.universe!.links)
  // Apps of one planet that need each other, or share their files, are joined by a road.
  const roads = useMemo(() => {
    const at = new Map(list.map((c, i) => [c.tile?.body.id, i])), seen = new Set<string>()
    return links.flatMap((l): [number, number][] => {
      const a = at.get(l.from), b = at.get(l.to), id = [a, b].sort().join()
      if (l.kind === 'runs-on' || a === undefined || b === undefined || a === b || seen.has(id)) return []
      seen.add(id)
      return [[a, b]]
    })
  }, [links, list])
  const shape = useCalm(`${roads.join('/')}/${list.map((c) => c.tile && landmarkKey(c.tile)).join()}/${elders(board.tiles).map((t) => t.key).join()}/${dead}/${land.id}/${list.map((c) => Number(c.tile?.body.status === 'dormant')).join('')}`, land.id, order)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geometry = useDispose(useMemo(() => buildPlanet(board, land, dead ? worlds.dead : world, dead, roads), [board.id, shape, world]))
  // In a photo there are no plates, and so no lines to them.
  const posing = useStore((s) => s.photo !== undefined)
  const day = useMemo(daylight, []), cycle = useStore((s) => s.daylight)
  const material = useDispose(useMemo(() => planetMaterial(day), [day]))
  const filter = useStore((s) => s.filter), chosen = useStore((s) => s.focus.bodyId), universe = useStore((s) => s.universe)
  // Only names count: the list itself is new at every reading.
  const lit = list.map((c) => {
    if (filter) return !!c.tile && matches(c.tile.body, filter)
    return !chosen || c.tile?.body.id === chosen || (!!c.tile && relatedTo(universe, chosen).has(c.tile.body.id))
  })
  const all = !filter && !chosen, picked = lit.join()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  // The country under the pointer stands out, to its very borders.
  const pointed = focused && hot ? list.findIndex((c) => c.tile?.key === hot.key) : -1
  const glow = useMemo(() => ({ now: new Float32Array(list.length + 1).fill(1), settled: false, share: 0 }), [geometry]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { glow.settled = false }, [glow, all, picked, pointed])
  // New colours of the same ground, as when another view is chosen, come in slowly.
  const worn = useRef<Float32Array>(undefined)
  useEffect(() => () => { worn.current = (geometry.userData as { base: Float32Array }).base }, [geometry])
  const tint = tintOf(list)
  useEffect(() => {
    if (geometry.userData.tint === tint) return
    worn.current = (geometry.userData as { base: Float32Array }).base
    dye(geometry, list)
    Object.assign(glow, { share: 0, settled: false })
  }, [geometry, tint]) // eslint-disable-line react-hooks/exhaustive-deps
  const wanted = (n: number) => (n === pointed && n >= 0 ? 1.35 : (all || lit[n] ? 1 : 0.2) * (pointed >= 0 && n >= 0 ? 0.55 : 1))
  const air = useDispose(useMemo(airMaterial, []))
  // From afar trees and houses are only specks.
  useEffect(() => { geometry.setDrawRange(0, whole ? Infinity : geometry.userData.bare) }, [geometry, whole])
  const seed = hash(board.id) % 9973
  const ground = useMemo<Ground>(() => ({ position: place(at), turn: new THREE.Quaternion().setFromAxisAngle(X, -TILT), scale: 0.001 }), [board.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { grounds.set(board.id, ground); return () => { grounds.delete(board.id) } }, [board.id, ground])
  const chosenCountry = focused && chosen ? list.find((c) => c.tile?.body.id === chosen) : undefined
  // `free` is when the planet goes back to turning by itself after a drag; `left` is the app you turned away from.
  const spin = useRef({ angle: seed % 6, speed: 0, pitch: 0, nod: 0, held: false, free: 0, left: '' }), busy = board.machine?.cpuRatio ?? 0
  const attention = useStore((s) => !s.impact) ? board.tiles.filter((t) => needsAttention(t.body)).length : 0
  const tilt = useRef([TILT, 0] as [number, number]), shown = useRef([1, 0] as [number, number]), dim = useRef(0), gone = filter && !lit.includes(true)
  useFrame(({ clock }, dt) => {
    if (!group.current || !globe.current) return
    const t = reducedMotion() ? 0 : clock.elapsedTime
    const step = Math.min(dt, 0.05), leaving = moving && whole && voyage.p < 0.5
    tilt.current = settle(...tilt.current, (focused && !wide) || leaving ? CLOSE : TILT, 3.5, step)
    shown.current = settle(...shown.current, Number(!hidden || leaving || passing()), hidden ? 7 : 5, step)
    if (!glow.settled && group.current.visible) {
      let far = 0
      for (let n = 0; n < glow.now.length; n++) { const d = wanted(n - 1) - glow.now[n]; glow.now[n] += Math.abs(d) < 0.01 ? d : d * ease(pointed >= 0 ? 12 : 5, step); far = Math.max(far, Math.abs(d)) }
      glow.share = worn.current && !reducedMotion() ? Math.min(1, glow.share + step / 0.6) : 1
      glow.settled = far < 0.01 && glow.share === 1
      light(geometry, glow.now, worn.current, THREE.MathUtils.smoothstep(glow.share, 0, 1))
    }
    dim.current += (Number(!!gone) * 0.6 - dim.current) * ease(7, dt)
    const now = whereAt(at, flow.time)
    ground.position.lerp(goal.set(now.x, Math.sin(t * 0.5 + seed) * 0.12, now.z), ease(5, dt))
    const s = spin.current
    if (!chosen) s.left = ''
    const resting = clock.elapsedTime < s.free || (!!chosen && s.left === chosen)
    const calm = useStore.getState().tour ? 2.2 : 5
    if (!s.held && (!resting || !focused)) [s.pitch, s.nod] = settle(s.pitch, s.nod, chosenCountry ? Math.asin(chosenCountry.at.y) * 0.75 : 0, chosenCountry ? calm : 2, step)
    else s.nod = 0
    if (s.held) {
      // The pointer turns it.
    } else if (chosenCountry && s.left !== chosen) {
      // Turn the chosen app to the front, the short way round, and stay there.
      const off = -Math.atan2(chosenCountry.at.x, chosenCountry.at.z) - s.angle
      ;[s.angle, s.speed] = settle(s.angle, s.speed, s.angle + off - Math.round(off / TAU) * TAU, calm, step)
    } else {
      // Busy machines turn faster. One that stopped does not turn, nor does one you point at.
      const want = resting || reducedMotion() || dead || (hot && !hidden && pointing(focused ? 8000 : 2500)) ? 0 : focused ? 0.07 + busy * 0.1 : 0.12 + busy * 0.6
      s.speed += (want - s.speed) * ease(resting ? 1.6 : 3, dt)
      s.angle += s.speed * Math.min(dt, 0.1)
    }
    ground.turn.setFromEuler(euler.set(s.pitch - tilt.current[0], s.angle, 0))
    ground.scale = Math.max(0.001, at.r * arrival(clock.elapsedTime, 0.35 + order * 0.09, 0.9) * shown.current[0])
    group.current.position.copy(ground.position)
    group.current.scale.setScalar(ground.scale)
    group.current.visible = shown.current[0] > 0.01
    globe.current.quaternion.copy(ground.turn)
    material.color.setScalar(1 - dim.current)
    // The star stands at the origin. Day and night pass over the ground as the planet turns. Close by, where one reads the land, the night is lighter.
    day.uSun.value.copy(ground.position).negate().normalize().applyQuaternion(inverse.copy(ground.turn).invert())
    air.uniforms.uAway.value.copy(ground.position).normalize().multiplyScalar(day.uShine.value)
    day.uShine.value += (Number(cycle && sunny && !dead && !stranded) - day.uShine.value) * ease(3, dt)
    day.uFloor.value += ((focused && !wide ? 0.32 : 0.2) - day.uFloor.value) * ease(3, dt)
    const bad = dead || stranded
    air.uniforms.uColor.value.set(bad ? '#ff3a1a' : world.air)
    air.uniforms.uPower.value = (bad ? 0.85 + Math.sin(t * 3) * 0.3 : 0.55) * (1 - dim.current)
  })
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera, clock = useThree((s) => s.clock), high = useThree((s) => s.size.height)
  const release = useRef<() => void>(undefined)
  useEffect(() => () => release.current?.(), [focused])
  /** Drag a planet in focus to turn it. The ground follows the pointer, and keeps some of its speed when let go. */
  const grab = (e: { button: number; pointerId: number; clientX: number; clientY: number; stopPropagation(): void }) => {
    if (!focused || wide || e.button !== 0) return
    e.stopPropagation()
    release.current?.()
    const s = spin.current, { pointerId } = e
    let x = e.clientX, y = e.clientY, last = performance.now(), moved = 0
    if (controls) controls.enabled = false
    const move = (m: PointerEvent) => {
      if (m.pointerId !== pointerId) return
      const radius = (ground.scale * high) / (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.distanceTo(ground.position))
      const now = performance.now(), turn = (m.clientX - x) / radius
      moved += Math.hypot(m.clientX - x, m.clientY - y)
      // A click may tremble a little.
      if (moved > slack() - 1) {
        s.held = true
        document.body.style.cursor = 'grabbing'
        s.angle += turn
        s.pitch = THREE.MathUtils.clamp(s.pitch + (m.clientY - y) / radius, -1.1, 1.1)
        s.speed = THREE.MathUtils.lerp(s.speed, turn / Math.max(0.004, (now - last) / 1000), 0.4)
      }
      x = m.clientX; y = m.clientY; last = now
    }
    const drop = (m?: PointerEvent) => {
      if (m && m.pointerId !== pointerId) return
      removeEventListener('pointermove', move); removeEventListener('pointerup', drop); removeEventListener('pointercancel', drop)
      release.current = undefined
      if (controls) controls.enabled = true
      if (!s.held) return
      s.held = false
      document.body.style.cursor = ''
      s.speed = performance.now() - last > 80 || reducedMotion() ? 0 : THREE.MathUtils.clamp(s.speed, -5, 5)
      s.free = clock.elapsedTime + 5
      s.left = useStore.getState().focus.bodyId ?? ''
    }
    release.current = drop
    addEventListener('pointermove', move); addEventListener('pointerup', drop); addEventListener('pointercancel', drop)
  }
  const full = Math.max(0, ...board.tiles.flatMap((t) => t.body.volumes.map(fullness)))
  const gpu = board.machine?.gpu, shares = useStore((s) => (gpu ? sharesOn(s.bodies.values(), board.id).reduce((n, x) => n + x.shares, 0) : 0))
  const under = (e: { faceIndex?: number | null }) => list[(geometry.userData.owners as number[])[(e.faceIndex ?? 0) * 3]]?.tile
  useEffect(() => { document.body.style.cursor = hot ? 'pointer' : ''; return () => { document.body.style.cursor = '' } }, [hot])
  const cut = board.kind === 'node' ? board.name.lastIndexOf(' ') : -1
  const plated = useThree((s) => s.size.width >= 760) && focused && !wide && !!hot && platesOf(board, list, chosen).some((c) => c.key === hot.key)
  const spot = hot && list.find((c) => c.tile?.key === hot.key)
  return (
    <group ref={group}>
      <group ref={globe}>
        {/* A planet still slides a little under the pointer while it stops: a click opens what the tip names. */}
        <mesh
          geometry={geometry} material={material}
          onClick={(e) => { if (e.delta < slack()) { e.stopPropagation(); const tile = spot?.tile ?? under(e); travel(focused && tile ? { boardId: board.id, bodyId: tile.body.id } : { boardId: board.id }) } }}
          onPointerDown={grab}
          onPointerMove={(e) => { e.stopPropagation(); if (!spin.current.held) { setHot(under(e)); flow.held = true } }} onPointerOut={() => { setHot(undefined); flow.held = false }}
        />
        {!dead && board.machine?.cpuRatio !== undefined && <Aurora load={board.machine.cpuRatio} />}
        {!dead && world.sea && <Sea key={world.sea.color} day={day} sea={world.sea} deep={geometry.userData.deep as THREE.Vector3[]} live={focused} busy={busy} full={full} dark={!all || !!gone} />}
        {!dead && (geometry.userData.sails as Mover[]).length > 0 && <Sails movers={geometry.userData.sails as Mover[]} list={list} lit={(n) => all || !!lit[n]} />}
        {!dead && whole && (geometry.userData.roads as Road[]).length > 0 && <Carts roads={geometry.userData.roads as Road[]} list={list} lit={(n) => all || !!lit[n]} />}
        {!dead && <Lamps places={geometry.userData.beacons as THREE.Vector3[]} late={(geometry.userData.keepers as number[]).map((n) => { const b = list[n]?.tile?.body; return !!b && expiring(b) })} />}
        {!dead && <Towns places={geometry.userData.towns as THREE.Vector3[][]} day={day} share={list.map(({ tile }, n) => (tile?.body.kind !== 'app' || tile.body.status === 'down' || tile.body.status === 'dormant' ? 0 : Math.max(0.01, cpuLevel(tile.pods)) * (all || lit[n] ? 1 : -1)))} />}
        {!dead && board.machine?.gpuRatio !== undefined && <Volcano load={board.machine.gpuRatio} />}
        {!dead && board.tiles.some((t) => t.body.traffic) && <Clients list={list} owner={land.owner} geometry={geometry} />}
        {!dead && world.clouds && <Clouds id={board.id} color={world.clouds} />}
        {hot && spot && !hidden && !plated && <group position={spot.at.clone().multiplyScalar(1.12)}><Tip tile={hot} /></group>}
      </group>
      <mesh geometry={smooth} material={air} scale={1.2} raycast={() => null} />
      {gpu && !dead && <Moons id={board.id} {...gpu} taken={shares} />}
      {board.id === 'networks' && <Rings list={board.tiles.map((t) => t.body)} />}
      {board.machine?.cordoned && !dead && !focused && <Tape />}
      {!dead && !stranded && board.tiles.some((t) => t.body.update) && <Waiting />}
      {stranded && <Accretion />}
      {ratio !== undefined && <MemoryRing ratio={ratio} dead={dead} />}
      {board.machine?.cpuRatio !== undefined && !dead && <Satellites board={board} />}
      {whole && !wide && <Plates away={moving || !focused || posing} board={board} list={list} ground={ground} chosen={chosen} hot={hot} setHot={setHot} />}
      {(
        <Billboard>
          <Label center position={[0, -1.3, 0]} zIndexRange={[9, 0]}>
            <button className="board-label planet" data-board={board.id} data-away={hidden} tabIndex={hidden ? -1 : 0} data-kind={ratio === undefined ? 'group' : 'machine'} data-dead={dead || stranded} data-focus={focused} aria-label={board.name} onClick={() => travel({ boardId: board.id })} onPointerEnter={() => { flow.held = true }} onPointerLeave={() => { flow.held = false }}>
              {cut > 0 && <span>{board.name.slice(0, cut)}</span>}
              <b>{board.name.slice(cut + 1)}</b>
              <small data-high={!dead && ratio !== undefined && ratio > 0.85}>{dead ? 'stopped' : ratio !== undefined ? percent(ratio) : board.tiles.length}</small>
              {attention > 0 && <em>{attention} to look at</em>}
            </button>
          </Label>
        </Billboard>
      )}
    </group>
  )
}
const tape = new THREE.CylinderGeometry(1.13, 1.13, 0.13, 96, 1, true)
/** Closed to new apps by order of somebody: barrier tape, all the way round. Never a moon, which is a graphics card. */
function Tape() {
  const material = useDispose(useMemo(() => new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP;void main(){vP=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 vP;
      void main(){
        float s=vP.x*30.+vP.y*.5,w=max(fwidth(s),.001),f=abs(fract(s)-.5);
        vec3 c=mix(vec3(.012,.014,.02),vec3(1.,.56,.04),smoothstep(.25-w,.25+w,f));
        gl_FragColor=vec4(c*(gl_FrontFacing?1.:.35),1.);
        #include <colorspace_fragment>
      }`,
  }), []))
  // Turned to whoever looks: seen from its pole, tape would be a thin line around the edge.
  return <Billboard><mesh geometry={tape} material={material} rotation={[0.32, 0, 0.42]} raycast={() => null} /></Billboard>
}
const goal = new THREE.Vector3(), local = new THREE.Vector3(), inverse = new THREE.Quaternion(), euler = new THREE.Euler()

const Tip = ({ tile: { body, pods, bytes: used } }: { tile: Tile }) => (
  <Label center zIndexRange={[30, 30]}>
    <span className="tip" data-status={body.status}><b>{body.name}</b><small>{body.status === 'healthy' && pods.length ? `${bytes(used)}, ${cores(pods.reduce((n, m) => n + (m.cpuCores ?? 0), 0))}` : body.status === 'healthy' ? headline(body) : body.statusReason ?? headline(body)}</small></span>
  </Label>
)

const streak = new THREE.CylinderGeometry(0.022, 0.002, 0.5, 5).translate(0, 0.25, 0)
const from = new THREE.Vector3(), to = new THREE.Vector3(), normal = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)

const PlateLine = () => <lineBasicMaterial vertexColors transparent depthTest={false} depthWrite={false} toneMapped={false} />
const PlateDot = () => <meshBasicMaterial color="#ffffff" transparent depthTest={false} toneMapped={false} />
const PLATE = { at: 1.52, height: 46 }

/** The largest apps get a plate; so does the chosen one, and whatever needs a look. */
function platesOf(board: Board, list: Country[], chosen?: string): Country[] {
  const first = (c: Country) => Number(c.tile!.body.id === chosen) * 4 + Number(needsAttention(c.tile!.body)) * 2
  return list.filter((c) => c.tile).sort((a, b) => first(b) - first(a) || b.share - a.share).slice(0, board.capacity ? 12 : 16)
}

/**
 * Names that stay still while the planet turns. Turning does not change how high a country is, so plates in order of
 * height keep their lines level and apart. A line lets go when its country passes behind, and takes hold again.
 */
function Plates({ away, board, list, ground, chosen, hot, setHot }: { away: boolean; board: Board; list: Country[]; ground: Ground; chosen?: string; hot?: Tile; setHot: (t?: Tile) => void }) {
  const { travel } = useStore.getState()
  const { width, height } = useThree((s) => s.size)
  useStore(roomLeft)
  const room = width >= 760, gap = PLATE.height / closeUp(width, height).radius
  const universe = useStore((s) => s.universe)
  const shown = room ? platesOf(board, list, chosen).sort((a, b) => b.at.y - a.at.y || a.at.x - b.at.x) : []
  const columns = [shown.filter((_, i) => i % 2 === 0), shown.filter((_, i) => i % 2 === 1)]
  const plates = columns.flatMap((column, side) => {
    const y = column.map((c) => c.at.y * 1.12)
    // Push apart those that would touch, then bring the column back to the middle.
    for (let i = 1; i < y.length; i++) y[i] = Math.min(y[i], y[i - 1] - gap)
    const low = y[y.length - 1] ?? 0, shift = Math.max(0, -1.12 - low)
    for (let i = 0; i < y.length; i++) y[i] += shift
    for (let i = y.length - 2; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] + gap)
    return column.map((c, i) => ({ country: c, tile: c.tile!, x: side ? PLATE.at : -PLATE.at, y: y[i] }))
  })
  const lines = useMemo(() => {
    const g = new THREE.BufferGeometry(), n = 16 * 4
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)).setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4))
    return g
  }, [])
  const dots = useRef<THREE.InstancedMesh>(null), face = useRef<THREE.Group>(null)
  useDispose(lines)
  const there = useRef(0)
  useFrame(({ camera }, dt) => {
    if (!face.current) return
    there.current += (Number(!away) - there.current) * ease(away ? 10 : 4, dt)
    // In the plane that faces the viewer.
    face.current.quaternion.copy(camera.quaternion)
    inverse.copy(camera.quaternion).invert().multiply(ground.turn)
    const p = lines.getAttribute('position') as THREE.BufferAttribute, c = lines.getAttribute('color') as THREE.BufferAttribute
    plates.forEach(({ country, tile, x, y }, i) => {
      const at = local.copy(country.at).multiplyScalar(1.05).applyQuaternion(inverse), on = tile.body.id === chosen || tile.key === hot?.key
      // Only on its own side, so that lines do not cross the whole planet.
      const near = on ? 1 : THREE.MathUtils.smoothstep(at.x * Math.sign(x), -0.2, 0.1)
      const hold = there.current * near * THREE.MathUtils.smoothstep(at.z, 0.05, 0.35) * (on ? 1 : chosen || hot ? 0.12 : 0.6), bend = Math.sign(x) * 1.36
      tint.set(on ? LIME : '#dfe8ff')
      const put = (k: number, px: number, py: number, pz: number, a: number) => { p.setXYZ(i * 4 + k, px, py, pz); c.setXYZW(i * 4 + k, tint.r, tint.g, tint.b, a) }
      put(0, x, y, 0, there.current * (on ? 1 : 0.35)); put(1, bend, y, 0, Math.max(hold, there.current * (on ? 0.6 : 0.15))); put(2, bend, y, 0, hold); put(3, at.x, at.y, at.z, hold)
      dummy.position.copy(at)
      dummy.scale.setScalar(hold * (on ? 0.024 : 0.015) + 1e-5)
      dummy.updateMatrix()
      dots.current?.setMatrixAt(i, dummy.matrix)
    })
    lines.setDrawRange(0, plates.length * 4)
    p.needsUpdate = c.needsUpdate = true
    if (dots.current) { dots.current.count = plates.length; dots.current.instanceMatrix.needsUpdate = true }
  })
  return (
    <group ref={face}>
      <lineSegments geometry={lines} frustumCulled={false} raycast={() => null} renderOrder={5}><PlateLine /></lineSegments>
      <instancedMesh ref={dots} args={[ball, undefined, 16]} frustumCulled={false} raycast={() => null} renderOrder={6}><PlateDot /></instancedMesh>
      {plates.map(({ tile, x, y }, i) => {
        const { body } = tile, related = !chosen || body.id === chosen || relatedTo(universe, chosen).has(body.id)
        return (
          <Label key={tile.key} position={[x, y, 0]} zIndexRange={[12, 0]}>
            <button
              className="plate" data-away={away} style={{ transitionDelay: away ? '0s' : `${i * 0.035}s` }} title={body.name} data-long={body.name.length > (body.badge ? 15 : 18)} data-side={x < 0 ? 'left' : 'right'} data-on={body.id === chosen || tile.key === hot?.key} data-faint={!related} data-status={body.status}
              onClick={() => travel({ boardId: board.id, bodyId: body.id })} onPointerEnter={() => setHot(tile)} onPointerLeave={() => setHot(undefined)}
            >
              <BodyPicture body={body}><i style={{ background: tile.color }} /></BodyPicture>
              <span>{body.name}{' '}<small>{body.status === 'down' || body.status === 'degraded' ? body.status : tile.bytes ? bytes(tile.bytes) : aside(body)}</small></span>
            </button>
          </Label>
        )
      })}
    </group>
  )
}
const tint = new THREE.Color()

/** What happens at the place of an app: smoke, shooting stars, a change of state, and the flight to another planet. */
const puff = new THREE.IcosahedronGeometry(1, 1)
/** Lightning from the cloud to the ground: two flat zigzags, so that it is seen from every side. */
const bolt = (() => {
  const xy = [[0.006, 0], [-0.02, -0.055], [0.004, -0.055], [-0.012, -0.13], [0.026, -0.04], [0.002, -0.04], [0.022, 0]]
  const shape = new THREE.ShapeGeometry(new THREE.Shape(xy.map(([x, y]) => new THREE.Vector2(x, y))))
  return mergeGeometries([shape, shape.clone().rotateY(Math.PI / 2)])!
})()

function Site({ tile, country, board }: { tile: Tile; country: Country; board: string }) {
  const { body } = tile
  const here = useStore((s) => s.focus.boardId === board)
  const anywhere = useStore((s) => !!boardInFocus(s))
  const calmly = useStore((s) => !s.impact)
  const group = useRef<THREE.Group>(null), ship = useRef<THREE.Mesh>(null), trouble = useRef<THREE.Group>(null), storm = useRef<THREE.Group>(null), meteor = useRef<THREE.Mesh>(null), wavefront = useRef<THREE.Mesh>(null)
  const seed = hash(tile.key), reach = THREE.MathUtils.clamp(Math.sqrt(country.share) * 0.85, 0.09, 0.3)
  const [act, setAct] = useState<{ kind: Pulse; at: number }>()
  const flight = useRef({ board, start: -10, from: new THREE.Vector3() }), last = useRef(new THREE.Vector3())
  const change = useRef({ status: body.status, at: -10 })
  const restarted = useMemo(() => restartedToday(body), [body])
  const anchor = `${body.id}@${board}`
  useEffect(() => () => { anchors.delete(anchor) }, [anchor])
  useFrame(({ clock }) => {
    const g = group.current, ground = grounds.get(board)
    if (!g || !ground) return
    const now = clock.elapsedTime, calm = reducedMotion(), f = flight.current
    if (f.board !== board) {
      f.board = board
      f.from.copy(last.current)
      // One after another, as a scheduler would place them.
      f.start = calm ? -10 : now + 0.9 + (seed % 100) / 40
    }
    normal.copy(country.at).applyQuaternion(ground.turn)
    to.copy(normal).multiplyScalar(ground.scale * 1.02).add(ground.position)
    const p = THREE.MathUtils.clamp((now - f.start) / FLIGHT, 0, 1), flying = p < 1 && f.start > 0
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
    let at = anchors.get(anchor)
    if (!at) anchors.set(anchor, (at = new THREE.Vector3()))
    at.copy(to)
    // A wave leaves the country when the state of the app changes while you watch.
    if (change.current.status !== body.status) change.current = { status: body.status, at: now }
    if (wavefront.current) {
      const q = (now - change.current.at) / 1.6
      wavefront.current.visible = q < 1 && !calm
      wavefront.current.scale.setScalar(0.05 + (1 - (1 - Math.min(1, q)) ** 3) * 0.6)
      ;(wavefront.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - q)
    }
    // Work that has just been seen, for as long as it is news.
    const beat = recent.get(body.id)
    if (beat && beat.at !== act?.at && performance.now() >= beat.at && performance.now() - beat.at < 5000 && !calm && (here || !anywhere)) setAct(beat)
    if (storm.current) {
      const [flash, ...clouds] = storm.current.children as THREE.Mesh[], beat = (now * 0.9 + seed) % 5
      // Two quick strokes, then dark for a while.
      const lit = !calm && (beat < 0.08 || (beat > 0.16 && beat < 0.3))
      flash.visible = lit
      clouds.forEach((c, i) => { c.position.x = (i - 1.5) * 0.05 + (calm ? 0 : Math.sin(now * 0.3 + i * 2.1) * 0.012); (c.material as THREE.MeshStandardMaterial).emissiveIntensity = lit ? 0.9 : 0 })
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
      <mesh ref={ship} geometry={streak} visible={false} scale={[6, 3.2, 6]} raycast={() => null}><meshBasicMaterial color={tile.color} toneMapped={false} /></mesh>
      <mesh ref={wavefront} visible={false} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} raycast={() => null}><ringGeometry args={[0.9, 1, 48]} /><meshBasicMaterial color={statusColor[body.status]} transparent depthWrite={false} side={THREE.DoubleSide} /></mesh>
      {body.status === 'degraded' && (calmly || here) && (
        <group ref={storm} position={[0, 0.13, 0]}>
          <mesh geometry={bolt} visible={false} raycast={() => null}><meshBasicMaterial color="#fff6c8" toneMapped={false} side={THREE.DoubleSide} /></mesh>
          {[0.05, 0.075, 0.066, 0.045].map((r, i) => <mesh key={i} geometry={puff} position={[0, 0.02 + (i % 2) * 0.014, (i % 2) * 0.03 - 0.015]} scale={[r, r * 0.62, r]} raycast={() => null}><meshStandardMaterial color={i % 2 ? '#7d869c' : '#5d6680'} emissive="#aebcff" emissiveIntensity={0} flatShading roughness={1} /></mesh>)}
        </group>
      )}
      {body.status === 'down' && (calmly || here) && <group ref={trouble}>{[0, 1, 2, 3, 4].map((i) => <sprite key={i} raycast={() => null}><spriteMaterial map={cloudTexture()} color={i % 2 ? '#7a625a' : '#ff6a2a'} transparent depthWrite={false} /></sprite>)}</group>}
      {act && calmly && <Act key={act.at} kind={act.kind} start={act.at} onEnd={() => { if (recent.get(body.id)?.at === act.at) recent.delete(body.id); setAct(undefined) }} />}
      {here && calmly && (holed(body) || mends.has(body.id)) && <Crack size={Math.max(0.19, reach)} seed={seed % 1000} mend={holed(body) ? undefined : mends.get(body.id)} />}
      {here && calmly && body.backup && (body.backup.good || body.status !== 'dormant') && <Shield good={body.backup.good} size={reach} />}
      {calmly && (here || !anywhere) && (body.sendingBytes ?? 0) > 1e6 && <Curtain bytes={body.sendingBytes!} size={reach * 0.8} />}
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

/** In the overview a finger gets the planet or the name nearest to it. From close by there are countries to choose from. */
function Fingers() {
  const { camera, size } = useThree(), overview = useStore((s) => !boardInFocus(s) && s.phase === 'explore'), host = useStore((s) => s.view.host?.id)
  const all = useMemo(() => Object.assign(new THREE.Object3D(), { matrixAutoUpdate: false }), [])
  useTaps(overview ? (x, y) => {
    let best = 28, found: string | undefined
    const { fov } = camera as THREE.PerspectiveCamera
    const offer = (id: string, at: THREE.Vector3, radius: number) => {
      all.matrixWorld.setPosition(at)
      const [cx, cy] = onGlass(all, camera, size), r = (radius * size.height) / (2 * Math.tan((fov * Math.PI) / 360) * camera.position.distanceTo(at))
      const name = document.querySelector(`[data-board="${CSS.escape(id)}"]`)?.getBoundingClientRect()
      const off = Math.hypot(x - cx, y - cy)
      // A planet comes before a name that lies over it; between two, the one whose middle is closer.
      const disc = Math.max(0, off - r), text = name ? 3 + Math.hypot(Math.max(name.left - x, 0, x - name.right), Math.max(name.top - y, 0, y - name.bottom)) : Infinity
      const d = Math.min(disc, text) + off * 0.02
      if (d < best) { best = d; found = id }
    }
    for (const [id, g] of grounds) offer(id, g.position, g.scale)
    if (host) offer(host, sunAt, sunSize.now)
    return found === undefined ? undefined : () => useStore.getState().travel({ boardId: found })
  } : undefined)
  return null
}
const sunAt = new THREE.Vector3(), sunSize = { now: 0 }

/** When the pointer last moved. One that only lies there, with a planet passing below, points at nothing. */
let stirred = 0
addEventListener('pointermove', () => { stirred = performance.now() }, { passive: true, capture: true })
const pointing = (ms: number) => performance.now() - stirred < ms

/** Moves the planets round the star. They wait while you visit one or point at one. */
function Orbits({ paused }: { paused: boolean }) {
  useEffect(() => { flow.held = false }, [paused])
  const pace = useRef<[number, number]>([1, 0])
  useFrame((_, dt) => {
    // They slow down and pick up again: no sudden stops.
    pace.current = settle(...pace.current, Number(!(flow.held && pointing(2500))), 5, Math.min(dt, 0.05))
    if (!paused && !reducedMotion() && useStore.getState().phase !== 'intro') flow.time += Math.min(dt, 0.1) * pace.current[0]
  })
  return null
}

/** One of each thing that only comes with a visit. Nobody sees them: they are there to be prepared. */
const roadAhead: Road[] = [{ from: 0, to: 0, points: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)] }]
const lineAhead = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)).setAttribute('color', new THREE.BufferAttribute(new Float32Array(8), 4))
const Samples = () => (
  <group visible={false}>
    <Carts roads={roadAhead} list={[]} lit={() => true} />
    <lineSegments geometry={lineAhead}><PlateLine /></lineSegments>
    <instancedMesh args={[ball, undefined, 1]}><PlateDot /></instancedMesh>
    <Shield good size={1} />
    <Curtain bytes={0} size={1} />
    <Crack size={1} seed={1} />
    <Tape />
    {/* The teapot, the freighter, the probe, and what burns up in the air. */}
    <mesh geometry={ball}><meshStandardMaterial /></mesh>
    <mesh geometry={ball}><meshStandardMaterial vertexColors flatShading /></mesh>
    {[THREE.FrontSide, THREE.DoubleSide].map((side) => <mesh key={side} geometry={ball}><meshBasicMaterial side={side} toneMapped={false} transparent depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>)}
    {(['job', 'burst'] as Pulse[]).map((kind) => <Act key={kind} kind={kind} start={Infinity} onEnd={() => {}} />)}
  </group>
)

/**
 * Prepares every kind of surface at the start: otherwise each stops the picture when it first comes into view, which is in
 * the middle of a flight. The samples stay: three.js forgets a surface as soon as nothing uses it, and the next visit would
 * have to wait for it again.
 */
function Warm() {
  const { gl, scene, camera } = useThree()
  // Asking for errors makes the browser wait for the graphics card.
  gl.debug.checkShaderErrors = import.meta.env.DEV
  useEffect(() => {
    const id = setTimeout(() => {
      // The effects take the picture in linear light, the window does not: a surface prepared for one is of no use to the other.
      const linear = useStore.getState().light ? undefined : new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }), before = gl.getRenderTarget()
      if (linear) gl.setRenderTarget(linear)
      void gl.compileAsync(scene, camera).catch(() => {})
      if (linear) { gl.setRenderTarget(before); linear.dispose() }
    }, 300)
    return () => clearTimeout(id)
  }, [gl, scene, camera])
  return <Samples />
}

function World() {
  const view = useStore((s) => s.view)
  const layout = useStore((s) => s.layout)
  const focus = useStore(boardInFocus), star = useStore((s) => !!s.focus.boardId && s.focus.boardId === s.view.host?.id)
  const wide = useWide(), room = useStore(roomLeft)
  const indoors = useIndoors()
  const { width, height } = useThree((s) => s.size)
  const space = useMemo(() => { const r = spaceRoom(width, height); return layoutSpace(view, r.aspect, r) }, [view, width, height, room]) // eslint-disable-line react-hooks/exhaustive-deps
  const maps = useLands(view.boards, layout)
  const sites = useMemo(() => {
    if (!layout) return []
    const out = view.boards.flatMap((b) => maps.get(b.id)!.countries.flatMap((c) => (c.tile ? [{ tile: c.tile, country: c, board: b.id }] : []))), placed = new Set(out.map((x) => x.tile.key))
    // On its way to a planet that has no ground for it yet: it waits where it was, and flies from there.
    const waiting = new Map(view.boards.flatMap((b) => b.tiles.filter((t) => !placed.has(t.key)).map((t) => [t.key, t] as const)))
    if (waiting.size) for (const b of view.boards) for (const c of maps.get(b.id)!.countries) { const tile = waiting.get(c.key); if (tile) { out.push({ tile, country: c, board: b.id }); waiting.delete(c.key) } }
    return out
  }, [view, layout, maps])
  const names = view.boards.map((b) => b.id).join()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const kinds = useMemo(() => worldsFor(view.boards), [names])
  if (!layout) return null
  const near = !!focus && !wide
  return (
    <>
      <color attach="background" args={['#020308']} />
      <Rig space={space} focus={near ? focus : undefined} star={star} />
      <CameraLight />
      <group userData={{ rays }} />
      <Pointer />
      <Fingers />
      <Warm />
      <Orbits paused={near || view.host?.status === 'down'} />
      {!indoors && <Sky />}
      <Visitors where={where} />
      {!indoors && <Heavens space={space} overview={!near && !star} />}
      {space.orbits.map((o, i) => <Ellipse key={i} {...o} color="#9fb4ff" opacity={0.16} away={near} />)}
      {space.border && <Ellipse away={near} {...space.border} dashed color={view.host?.status === 'down' ? RED : LIME} opacity={0.6} />}
      {view.host && space.sun > 0 && <Sun space={space} />}
      {view.boards.map((b, i) => <Planet key={b.id} board={b} at={space.planets.get(b.id)!} land={maps.get(b.id)!} world={kinds.get(b.id)!} sunny={!!view.host && space.sun > 0} order={i} />)}
      {sites.map((x) => <Site key={x.tile.key} {...x} />)}
      <Cables color={LIME} />
      <Effects bloom={0.7} threshold={0.85} />
    </>
  )
}

export default { World } satisfies ThemeScene
