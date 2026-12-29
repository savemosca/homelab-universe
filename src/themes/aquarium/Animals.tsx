import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Tile } from '../../../shared/rules/arrange.ts'
import { bytes, cores, expiring, fullness, headline, holed } from '../../../shared/rules/format.ts'
import { landmarksOf } from '../../../shared/rules/landmarks.ts'
import { flowing, recent, working, type Pulse } from '../../../shared/rules/pulse.ts'
import { hash, seeded } from '../../../shared/rules/random.ts'
import { matches, reducedMotion, relatedTo, restartedToday, useStore } from '../../core/store.ts'
import { anchors, Label, slack } from '../../scene/shared.tsx'
import { dotScale } from '../../scene/Headset.tsx'
import { useBatched } from '../../scene/Crowd.tsx'
import { breathe } from './Breath.tsx'
import { cloudTexture, glowTexture } from '../planets/materials.ts'
import { Curtain } from '../planets/Visitors.tsx'
import { bones, HINGE, lid, shapeOf } from './animals.ts'
import { bedAt, bottom, lengthOf, load, placeAt, shellIn, speciesOf, TIP, type Bay, type Slot, type Species, type Spot } from './bay.ts'
import { before, type Post } from './course.ts'
import { avoid, graves } from './solids.ts'
import { BRIM, chest, EYE, HOOK, hook, line, lineTo, thread } from './props.ts'
import { follow, herd, swimmer } from './swimmer.ts'
import { Near } from './near.ts'
import { skin } from './water.ts'
import { additive, air, AMBER, bodies, bubble, CORAL, ease, gathered, heads, nothing, outside, RED, rocky, turned, useDispose } from './shared.ts'
import { paint } from '../../scene/paint.ts'

const touch = new THREE.IcosahedronGeometry(0.6, 1), goal = new THREE.Vector3(), ahead = new THREE.Vector3(), fallen = new THREE.Vector3(), from = new THREE.Vector3(), wish = new THREE.Vector3(), shove = new THREE.Vector3(), dummy = new THREE.Object3D(), sideways = new THREE.Vector2(), CROSSING = 3.4, /** What animals keep between them in open water. */ APART = 8
const near = new Near<{ at: THREE.Vector3; r: number }>()
/** The one under the pointer, for its plate and its ground. */
export const hot = { key: undefined as string | undefined, tell: new Set<() => void>() }
export const point = (key?: string) => { if (hot.key === key) return; hot.key = key; document.body.style.cursor = key ? 'pointer' : ''; for (const f of hot.tell) f() }
export const useHot = () => { const [key, set] = useState(hot.key); useEffect(() => { const f = () => set(hot.key); hot.tell.add(f); return () => { hot.tell.delete(f) } }, []); return key }

export const Tip = ({ tile: { body, pods, bytes: used } }: { tile: Tile }) => (
  <span className="tip" data-status={body.status}><b>{body.name}</b><small>{body.status === 'healthy' && pods.length ? `${bytes(used)}, ${cores(pods.reduce((n, m) => n + (m.cpuCores ?? 0), 0))}` : body.status === 'healthy' ? headline(body) : body.statusReason ?? headline(body)}</small></span>
)

/** A job is done: a bottle with a message goes up. A burst of work: the sand blows bubbles. */
function Act({ kind, start, size, onEnd }: { kind: Pulse; start: number; size: number; onEnd: () => void }) {
  const all = useRef<THREE.Group>(null), mesh = useRef<THREE.InstancedMesh>(null), done = useRef(false)
  useFrame(() => {
    const t = (performance.now() - start) / 1000, job = kind === 'job'
    if (t > 7 && !done.current) { done.current = true; onEnd() }
    const y = Math.max(0, t - 0.6) ** 1.5 * 1.5
    if (all.current) { all.current.visible = t > 0 && t < 7; all.current.position.y = job ? y : 0; all.current.rotation.set(Math.sin(t * 2) * 0.3, t, Math.cos(t * 1.7) * 0.3) }
    for (let i = 0; i < 26; i++) {
      const q = job ? 1 - i / 26 : (t * (0.5 + (i % 4) * 0.12) + i / 26) % 1, force = job ? 1 : Math.sin(Math.min(1, Math.max(0, t) / 6.5) * Math.PI)
      dummy.position.set(Math.sin(i * 2.4) * (0.08 + q * 0.4) * size, job ? y * q - 0.1 : q * 5 * force, Math.cos(i * 2.4) * (0.08 + q * 0.4) * size)
      dummy.scale.setScalar(t < 0 || t > 7 ? 1e-4 : (0.03 + (i % 5) * 0.018) * force * (job ? Math.min(1, t) : 1.6)); dummy.updateMatrix(); mesh.current?.setMatrixAt(i, dummy.matrix)
    }
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true
  })
  return <>
    <instancedMesh ref={mesh} args={[bubble, air, 26]} frustumCulled={false} raycast={nothing} />
    {kind === 'job' && <group ref={all} visible={false} scale={0.55}>
      <mesh raycast={nothing}><cylinderGeometry args={[0.16, 0.16, 0.5, 8]} /><meshStandardMaterial color="#5fe0a0" transparent opacity={0.55} flatShading /></mesh>
      <mesh position={[0, 0.36, 0]} raycast={nothing}><cylinderGeometry args={[0.055, 0.1, 0.24, 8]} /><meshStandardMaterial color="#5fe0a0" transparent opacity={0.6} flatShading /></mesh>
      <mesh rotation={[0, 0, 0.3]} raycast={nothing}><cylinderGeometry args={[0.06, 0.06, 0.34, 6]} /><meshBasicMaterial color="#fff3cf" /></mesh>
    </group>}
  </>
}

/** Everyone who is connected to a network, as plankton round its jellyfish: white on a cable, blue and flickering without one. */
function Plankton({ clients, wireless, busy, seed }: { clients: number; wireless: number; busy: number; seed: number }) {
  const n = Math.min(60, clients), points = useRef<THREE.Points>(null)
  const geometry = useDispose(useMemo(() => {
    const r = seeded(seed), at: number[] = [], blue: number[] = []
    for (let i = 0; i < n; i++) { const a = r() * 6.28, y = r() * 2 - 1, k = Math.sqrt(1 - y * y) * (0.75 + r() * 0.5); at.push(Math.cos(a) * k, y * 0.8 - 0.1, Math.sin(a) * k); blue.push(Number(i < wireless)) }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('blue', new THREE.Float32BufferAttribute(blue, 1))
  }, [n, wireless, seed]))
  const material = useDispose(useMemo(() => new THREE.ShaderMaterial({ ...additive, uniforms: { uTime: { value: 0 }, uScale: { value: 1 } },
    vertexShader: 'attribute float blue;uniform float uTime,uScale;varying vec3 vC;void main(){float a=position.x*37.;vC=mix(vec3(1.,.9,.68),vec3(.35,.75,1.)*(.55+.45*sin(uTime*(3.+fract(a)*3.)+a)),blue);vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=uScale*min(18.,220./-m.z);}',
    fragmentShader: 'varying vec3 vC;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*(exp(-r*4.)*(1.-smoothstep(.6,1.,r))+exp(-r*r*30.)),1.);\n#include <colorspace_fragment>\n}' }), []))
  useFrame(({ clock, gl }, dt) => { material.uniforms.uScale.value = dotScale(gl); if (reducedMotion()) return; material.uniforms.uTime.value = clock.elapsedTime; if (points.current) points.current.rotation.y += Math.min(dt, 0.1) * (0.06 + busy * 1.4) })
  return n ? <points ref={points} geometry={geometry} material={material} raycast={nothing} frustumCulled={false} /> : null
}

const k0 = (now: number, start: number) => (now - start) / CROSSING
/** One app in one shoal. It keeps its key when it moves, so it swims there instead of being replaced. */
const bands: Partial<Record<'whole' | 'broken', THREE.BufferGeometry>> = {}
const band = (good: boolean) => (good ? (bands.whole ??= new THREE.TorusGeometry(0.62, 0.013, 5, 40)) : (bands.broken ??= mergeGeometries([0, 1, 2, 3].map((i) => new THREE.TorusGeometry(0.62, 0.013, 5, 9, 1).rotateZ((i * Math.PI) / 2)))!))
/** Round the shell of a machine: whole when its copy is recent, red and in pieces when it is not. Thin, so that one still sees who wears it. */
function Band({ good }: { good: boolean }) {
  return <mesh geometry={band(good)} rotation={[Math.PI / 2, 0, 0]} raycast={nothing}><meshBasicMaterial color={good ? '#6fe6ff' : '#ff4a32'} toneMapped={false} /></mesh>
}

/** Who lies where on the sand. Whoever comes takes a free place, and nobody else has to move. */
const beds = new Map<string, (string | undefined)[]>()
function bedOf(board: string, key: string) {
  let all = beds.get(board); if (!all) beds.set(board, (all = []))
  let n = all.indexOf(key); if (n < 0) { n = all.indexOf(undefined); if (n < 0) n = all.length; all[n] = key }
  return n
}
const leave = (board: string, key: string) => { const all = beds.get(board), n = all?.indexOf(key) ?? -1; if (n >= 0) all![n] = undefined }
/** Who has gone down to the garden, and to which of its places: always the same one, unless somebody else lies there. */
const plots = new Map<number, string>()
function plotOf(key: string, seed: number, many: number) {
  for (const [n, who] of plots) if (who === key && n < many) return n
  let n = seed % many; for (let i = 0; i < many && plots.has(n); i++) n = (n + 1) % many
  if (!plots.has(n)) plots.set(n, key)
  return n
}
const rise = (key: string) => { for (const [n, who] of plots) if (who === key) plots.delete(n) }
/** A shell with a pearl opens now and then, and stays wide open for ten minutes when its job has run. From 0 to 1. */
const round = (now: number, seed: number) => (now + (seed % 97)) / (17 + (seed % 11))
const opened = (now: number, seed: number, ran: boolean) => { if (ran) return 1; const q = round(now, seed) % 1; return 0.12 + 0.6 * THREE.MathUtils.smoothstep(q, 0.45, 0.58) * (1 - THREE.MathUtils.smoothstep(q, 0.86, 0.92)) }
const hinge = new THREE.Matrix4(), corner = new THREE.Vector3()
/** How far an animal reaches below its middle. */
const lowest = (g: THREE.BufferGeometry) => { if (!g.boundingBox) g.computeBoundingBox(); return -g.boundingBox!.min.y }
/** They go by jet, tail end first, and look back at where they were. */
const BACKWARDS = new Set<Species>(['octopus', 'nautilus'])
/** Points an animal where it goes, each in its own way. `off`: it is on its way somewhere, and does not only hold its place. */
function head(t: THREE.Object3D, who: Species, pitch: number, yaw: number, heel: number, off: boolean) {
  if (BACKWARDS.has(who)) t.rotation.set(-pitch - (who === 'octopus' ? (off ? 0.85 : 0.2) : 0), yaw + Math.PI, heel, 'YXZ')
  // A seahorse stands upright, wherever it goes.
  else t.rotation.set(who === 'seahorse' ? pitch * 0.15 : pitch, yaw, heel, 'YXZ')
}

export function Animal({ tile, nth, of: many0, small, slot, spot, bay, posts, board, dead }: { tile: Tile; nth: number; /** How many there are in its shoal. */ of: number; /** How much smaller it is from afar. */ small: number; slot: Slot; spot: Spot; bay: Bay; posts: Post[]; board: string; dead: boolean }) {
  const { body } = tile, { travel } = useStore.getState(), light = useStore((s) => s.light)
  const sights = useMemo(() => landmarksOf(tile), [tile]), has = (k: string) => sights.some((s) => s.kind === k)
  // On its way to the sand it still swims. It closes up when it is there.
  const [afloat, setAfloat] = useState(false), species = speciesOf(tile, has('database'), afloat), seed = hash(tile.key), lying = species === 'shell' || species === 'oyster', ran = lying && working(tile.body), upperHalf = useRef<THREE.Mesh>(null), ajar = useRef(0), breath = useRef(-1)
  const { material, uniforms } = useMemo(skin, [])
  useDispose(material)
  const batched = useBatched()
  const group = useRef<THREE.Group>(null), turn = useRef<THREE.Group>(null), figure = useRef<THREE.Mesh>(null), ink = useRef<THREE.Group>(null), lamp = useRef<THREE.Sprite>(null), young = useRef<THREE.Group>(null), wave = useRef<THREE.Mesh>(null), ground = useRef<THREE.Group>(null), cord = useRef<THREE.Group>(null)
  const pointed = useHot() === tile.key, chosen = useStore((s) => s.focus.bodyId === body.id), here = useStore((s) => s.focus.boardId === board), calmly = useStore((s) => !s.impact), clear = useStore((s) => s.phase !== 'intro')
  const muted = useStore((s) => {
    if (s.filter) return matches(body, s.filter) ? 0 : 0.85
    if (s.focus.bodyId) return s.focus.bodyId === body.id || relatedTo(s.universe, s.focus.bodyId).has(body.id) ? 0 : 0.6
    return 0
  })
  const down = body.status === 'down' && !dead, asleep = lying || body.status === 'dormant', lost = board === 'stranded', /** A machine that is switched off: a turtle, which sleeps on the sand. */ drowsy = body.kind === 'vm' && body.status === 'dormant' && !!spot.roams && !dead, resting = down || dead || asleep
  const color = down || lost ? RED : dead ? '#66777a' : body.status === 'degraded' ? AMBER : tile.color
  const busy = body.kind === 'app' ? load(tile.pods) : body.traffic ? flowing(body) : 0.2, copies = Math.min(4, tile.pods.length - 1), restarted = useMemo(() => restartedToday(body), [body]), full = Math.max(0, ...body.volumes.map(fullness)), blown = species === 'puffer' && working(body)
  // A whole bay with every sign at once is a mess: afar only the animals and what is wrong, and all about one when it is pointed at.
  const close = here && (pointed || chosen), related = useStore((s) => (s.filter ? matches(body, s.filter) : !!s.focus.bodyId && (s.focus.bodyId === body.id || relatedTo(s.universe, s.focus.bodyId).has(body.id)))), elsewhere = useStore((s) => !!s.focus.boardId && s.focus.boardId !== s.view.host?.id && s.focus.boardId !== board), seen = here || related || !elsewhere
  const size = lying && spot.still && !down ? Math.min(slot.length * spot.r, shellIn(Math.ceil(many0 / 8) * 8, spot.r)) : spot.roams ? (down ? 2.6 : lengthOf(tile)) : (down ? Math.max(slot.length, 0.5) : slot.length) * spot.r
  const swim = useRef({ a: slot.a, ring: slot.ring, y: slot.y, room: 3, was: new THREE.Vector3(), side: new THREE.Vector2(), push: new THREE.Vector3(), body: undefined as { at: THREE.Vector3; r: number } | undefined, dart: seed % 6, yaw: 0, pitch: 0, sunk: 0, heel: 0, dim: 0, size: 0.001, puff: 1, turn: seed % 3 , wait: 0}), flight = useRef({ board, start: -10, from: new THREE.Vector3() }), change = useRef({ status: body.status, at: -10 }), rest = useRef({ frame: seed, since: 0 })
  const [act, setAct] = useState<{ kind: Pulse; at: number }>()
  const anchor = `${body.id}@${board}`
  useEffect(() => () => leave(board, tile.key), [board, tile.key])
  useEffect(() => () => rise(tile.key), [tile.key])
  useEffect(() => () => { bodies.delete(tile.key); anchors.delete(anchor); if (hot.key === tile.key) point() }, [anchor, tile.key])
  const upper = useMemo(() => (batched && species === 'oyster' && !down ? swimmer(lid()) : undefined), [batched, species, down])
  useEffect(() => { if (upper) herd.add(upper); return () => { if (upper) herd.delete(upper) } }, [upper])
  const shape = down ? bones() : shapeOf(species), self = useMemo(() => (batched ? swimmer(shape) : undefined), [batched, shape])
  useEffect(() => { if (self) herd.add(self); return () => { if (self) herd.delete(self) } }, [self])
  // With light detail most of its figures stand still between two of its moves, and so do the places of all that hangs on it.
  useEffect(() => {
    const parts = [group.current, ground.current]
    if (!self) return
    self.group = group.current ?? undefined
    for (const p of parts) if (p) p.updateMatrixWorld = function (force) { if (self.fresh) THREE.Object3D.prototype.updateMatrixWorld.call(this, force) }
    return () => { for (const p of parts) if (p) p.updateMatrixWorld = THREE.Object3D.prototype.updateMatrixWorld }
  }, [self])
  useFrame(({ clock }, passed) => {
    const g = group.current, t = turn.current
    if (!g || !t) return
    // Who is out of view, or small, moves at every third or second picture; the herd carries it on in between.
    const still = rest.current, turns = !self || here || chosen || pointed || down || restarted || act || flight.current.board !== board || k0(clock.elapsedTime, flight.current.start) < 1 ? 1 : self.plain ? self.every : Math.min(2, self.every) // The line of a hook is in view also where its animal is not.
    still.since += passed
    if (self) self.fresh = ++still.frame % turns === 0
    if (self && !self.fresh) return
    const dt = still.since
    still.since = 0
    const now = clock.elapsedTime, calm = reducedMotion(), step = calm ? 0 : Math.min(dt, 0.1), s = swim.current, f = flight.current
    if (f.board !== board) { f.board = board; f.from.copy(g.position); /* One after another, as a scheduler would place them. */ f.start = calm ? -10 : now + 0.9 + (seed % 100) / 40; if (lying && !calm) setAfloat(true) }
    if (afloat && k0(now, f.start) >= 1) { setAfloat(false); s.size *= 0.45 }
    g.visible = seen || k0(now, f.start) < 1
    const pace = resting ? 0 : 0.05 + busy * 0.3
    // A group turns; within it one only changes place when others come or go.
    let shift = (slot.a - s.a) % (Math.PI * 2)
    if (shift > Math.PI) shift -= Math.PI * 2; else if (shift < -Math.PI) shift += Math.PI * 2
    s.a += shift * ease(1.2, dt); s.ring += (slot.ring - s.ring) * ease(1.2, dt); s.y += (slot.y - s.y) * ease(1.2, dt)
    uniforms.uPhase.value += step * (asleep && !drowsy ? 0.45 : resting ? 0 : (species === 'jelly' ? 1.5 : 2.6) + pace * 28)
    // Its flippers hang when it sleeps.
    if (drowsy && s.sunk > 0.8) uniforms.uPhase.value = -0.6
    // Who is down has fallen out of the shoal; who sleeps lies where it is.
    s.sunk += (Number(down || drowsy || (dead && !!spot.roams)) - s.sunk) * ease(drowsy ? 0.5 : 1.6, dt)
    s.heel += ((down ? 0.4 : dead ? 1.9 : 0) - s.heel) * ease(2.2, dt)
    const afar = spot.roams && !down && !drowsy ? THREE.MathUtils.lerp(small, 1, gathered.get(board) ?? 0) : spot.roams || here ? 1 : (1 + small) / 2
    s.size += (size * afar - s.size) * ease(2.4, dt)
    s.dim += (muted * Number(!pointed) - s.dim) * ease(6, dt)
    s.puff += ((species !== 'puffer' ? 1 : blown ? 1.3 + (calm ? 0 : Math.sin(now * 1.3 + seed) * 0.05) : 0.8) - s.puff) * ease(3, dt)
    const k = THREE.MathUtils.clamp((now - f.start) / CROSSING, 0, 1), bob = calm || spot.still ? 0 : Math.sin(now * 0.8 + seed) * 0.018
    if (spot.roams) {
      // A loose cloud round the leader. In a narrow place it draws out and closes up; in open water it spreads, and some wander off for a while.
      const close = gathered.get(board) ?? 0, t = calm ? 0 : now, u = (seed % 1009) / 1009, v = ((seed >>> 5) % 1013) / 1013, w = ((seed >>> 9) % 997) / 997
      s.dart += calm ? 0 : dt * (0.2 + busy * 1.3)
      const many = Math.sqrt(many0), tight = THREE.MathUtils.clamp((3.4 - s.room) / 2, 0, 1)
      // In open water everyone has room of its own, however many they are: the more, the larger the cloud. Those that one looks at gather.
      const loose = THREE.MathUtils.smoothstep(s.room, 2.6, 7) * (1 - close)
      const back = 1.4 + (u * 2 - 0.55) * many * (1.35 + loose * 2.1) * (1 + tight * 2) + Math.sin(s.dart + u * 6) * 1.1 + Math.sin(t * 0.09 + v * 6) * 1.4 + tight * 2.5
      const wide = bay.routes.get(board)?.at((heads.get(board) ?? 0) - back, goal, ahead) ?? 1, lane = outside.has(board); if (lane) before(goal, ahead); fallen.copy(goal); s.room += ((lane ? Math.max(wide, 3) : wide) - s.room) * ease(1.4, dt)
      const roomy = THREE.MathUtils.lerp(Math.min(s.room, 5, 1.2 + many * 1.15) * (1 - close * 0.18), 2.4 + many * 3.1, loose), stray = s.room > 3 ? 1 + 1.3 * Math.max(0, Math.sin(t * (0.07 + w * 0.05) + seed)) ** 4 * (1 - close) : 1
      // Not in the ring itself, where the leader is.
      const angle = nth * 2.4 + Math.sin(t * 0.11 + w * 6) * 1.1 + t * 0.02 * (seed % 2 ? 1 : -1), off = Math.max(Math.abs(back) < 3.4 ? Math.min(2.5, s.room) : 0, roomy * (0.25 + 0.75 * Math.sqrt(v)) * stray), flat = Math.max(1e-3, Math.hypot(ahead.x, ahead.z))
      // Which way is sideways follows by and by: in a bend those far out would have to race round it.
      if (s.side.lengthSq() < 1e-6) s.side.set(ahead.z / flat, -ahead.x / flat); else s.side.lerp(sideways.set(ahead.z / flat, -ahead.x / flat), ease(0.6 + tight * 3, dt))
      goal.x += s.side.x * Math.cos(angle) * off; goal.z += s.side.y * Math.cos(angle) * off; goal.y = Math.min(bay.tank.top - 2, Math.max(bottom(goal.x, goal.z, bay.wreck) + 0.9, goal.y + Math.sin(angle) * off * 0.7 + Math.sin(t * 0.5 + seed) * 0.25))
      // Out of the way of rock, wood and of one another. All of it by and by, so that nobody is thrown about.
      const r = s.size * 0.3
      // It follows by and by anyway: with light detail each looks about at every third picture only.
      // Out of view, only at every second move.
      s.turn += turns === 3 ? 1.5 : turns; s.wait += dt
      const looks = !light || s.turn >= 3
      if (looks) { from.copy(fallen); wish.copy(goal).add(s.push); near.sort(bodies, now)
      shove.set(0, 0, 0); near.each(wish, (key, b) => { if (key === tile.key) return; const far = b.r + r * 1.25; dummy.position.subVectors(wish, b.at); const d = dummy.position.length(); if (d < far && d > 1e-3) shove.addScaledVector(dummy.position, ((far - d) / d) * 0.6); /* And in open water some room besides. */ if (d < APART && d > 1e-3) shove.addScaledVector(dummy.position, ((1 - d / APART) / d) * 0.5 * loose) })
      wish.add(shove); avoid(bay, posts, wish, r, from); s.push.lerp(wish.sub(goal).multiplyScalar(0.97).clampLength(0, 9), ease(3, light ? s.wait : dt)); s.turn = s.wait = 0 } goal.add(s.push)
      if (!s.body) s.body = { at: new THREE.Vector3(), r }; s.body.at.copy(goal); s.body.r = r * 1.25; if (down || dead || drowsy) bodies.delete(tile.key); else bodies.set(tile.key, s.body)
      // Its nose goes where it really goes, not where the shoal does.
      const drift = fallen.subVectors(goal, s.was), sped = drift.length() / Math.max(1e-3, dt); if (sped > 0.25 && sped < 30) ahead.lerp(drift.normalize(), 0.75); s.was.copy(goal)
      let turnBy = (Math.atan2(ahead.x, ahead.z) - s.yaw) % (Math.PI * 2); if (turnBy > Math.PI) turnBy -= Math.PI * 2; else if (turnBy < -Math.PI) turnBy += Math.PI * 2
      s.yaw += turnBy * ease(2.6, dt); s.pitch += (-Math.asin(THREE.MathUtils.clamp(ahead.y, -1, 1)) * 0.8 - s.pitch) * ease(2.6, dt)
    } else {
      if (spot.still) {
        // Shells: they lie where they came to rest, a little sunk in, and do not stir.
        const { x, z } = bedAt(bedOf(board, tile.key), Math.ceil(many0 / 8) * 8, spot.r)
        goal.set(spot.x + x, 0, spot.z + z); goal.y = bottom(goal.x, goal.z, bay.wreck) + s.size * 0.15
        // Its open side to the glass, more or less, so that one sees the pearl.
        s.yaw = ((seed % 200) / 100 - 1) * (species === 'oyster' ? 0.8 : 2.6); s.pitch = 0
      } else {
      const p = placeAt({ ...slot, a: s.a, ring: s.ring, y: s.y }, turned.get(board) ?? 0, TIP)
      // Each drifts about its place by itself: on the ring alone they would hang in rows.
      const t = calm ? 0 : now, m = spot.r * 0.2, n = seed % 97
      goal.set(spot.x + p.x * spot.r * 1.15 + Math.sin(t * 0.23 + n) * m, spot.y + (p.y * 1.7 + 0.3 + bob) * spot.r + (Math.sin(t * 0.17 + n * 2) + Math.sin(n * 5)) * m * 0.7, spot.z + p.z * spot.r * 1.4 + Math.cos(t * 0.19 + n * 3) * m); s.yaw = p.yaw + Math.sin(t * 0.3 + n) * 0.35; s.pitch = p.pitch
      }
    }
    if (s.sunk > 0.001) {
      // Always at the same place, in the garden before everything, where one finds it.
      if (dead || !spot.roams) fallen.copy(goal); else { const list = graves(bay), q = list[plotOf(tile.key, seed, Math.max(1, list.length))]; fallen.set(q?.x ?? 0, 0, q?.z ?? 7) }
      fallen.y = bottom(fallen.x, fallen.z, bay.wreck) + (drowsy ? lowest(shape) * s.size : 0.7); goal.lerp(fallen, s.sunk)
    } else rise(tile.key)
    let flip = 0
    if (k < 1) {
      // Out over the open water to the other shoal.
      const q = THREE.MathUtils.smootherstep(k, 0, 1), far = f.from.distanceTo(goal)
      dummy.position.copy(g.position)
      g.position.lerpVectors(f.from, goal, q); g.position.y += Math.sin(q * Math.PI) * (2.5 + far * 0.16)
      dummy.position.sub(g.position).negate()
      if (dummy.position.lengthSq() > 1e-6) head(t, species, -Math.atan2(dummy.position.y, Math.hypot(dummy.position.x, dummy.position.z)), Math.atan2(dummy.position.x, dummy.position.z), 0, true)
      uniforms.uPhase.value += step * 9
    } else {
      g.position.copy(goal)
      // After a restart it turns head over heels, now and then, all day.
      const q = restarted && !resting && !calm ? ((now + (seed % 90) / 10) % 9) / 1.3 : 2
      if (q < 1) flip = -THREE.MathUtils.smootherstep(q, 0, 1) * Math.PI * 2
      head(t, down ? 'shell' : species, (species === 'jelly' || resting ? 0 : s.pitch) + flip, species === 'jelly' ? now * 0.1 : down ? 1.3 : drowsy ? s.yaw + (((seed % 200) / 100 - 1) * 1.2 - s.yaw) * s.sunk : s.yaw, s.heel + (lying && !down ? Math.sin(seed) * 0.12 : 0), !!spot.roams && !resting)
    }
    if (wave.current) {
      if (change.current.status !== body.status) change.current = { status: body.status, at: now }
      const q = (now - change.current.at) / 1.8
      wave.current.visible = q < 1 && !calm; wave.current.scale.setScalar(0.3 + (1 - (1 - Math.min(1, q)) ** 3) * 3); (wave.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - q)
    }
    g.scale.setScalar(Math.max(0.001, s.size))
    if (cord.current) cord.current.scale.y = lineTo(bay.tank.top - BRIM, g.position.y, g.scale.y)
    figure.current?.scale.setScalar(s.puff)
    if (species === 'oyster') { ajar.current += (-0.95 * (calm && !ran ? 0.5 : opened(now, seed, ran)) - ajar.current) * ease(3, dt); if (upperHalf.current) upperHalf.current.rotation.x = ajar.current
      // About every fifth time that it opens it lets go of some air. Not for the times before one looked.
      const nth = Math.floor(round(now, seed) - 0.5); if (nth !== breath.current) { const h = hash(`${seed}/${nth}`); if (breath.current >= 0 && !calm && g.visible && k >= 1 && h % 5 === 0) breathe(g.position, s.size, 1 + ((h >>> 4) % 4), now); breath.current = nth } }
    ground.current?.position.set(g.position.x, g.position.y - s.size * 0.72, g.position.z)
    material.color.lerp(paint(color), ease(5, dt))
    const alarm = body.status === 'degraded' || down
    material.emissive.setScalar(chosen || pointed ? 0.75 : alarm ? (calm ? 0.5 : 0.45 + Math.sin(now * 4) * 0.25) : species === 'jelly' ? 0.55 : 0.2)
    uniforms.uDim.value = s.dim
    if (self) { self.seen = g.visible; self.plain = !down && !ran && !(seen && calmly && holed(body)); follow(self, g.position, uniforms.uPhase.value, now); self.matrix.compose(g.position, t.quaternion, dummy.scale.setScalar(g.scale.x * s.puff)); dummy.scale.setScalar(1); self.color.copy(material.color); self.shine = material.emissive.r; self.dim = s.dim
      if (upper) { upper.matrix.copy(self.matrix).multiply(hinge.makeRotationX(ajar.current).setPosition(0, 0, HINGE)); follow(upper, corner.setFromMatrixPosition(upper.matrix), 0, now); upper.seen = self.seen; upper.color.copy(self.color); upper.shine = self.shine; upper.dim = self.dim } }
    if (lamp.current) { lamp.current.material.opacity = (1 - s.dim) * (0.55 + (calm ? 0.2 : 0.45 * Math.sin(now * (1.1 + (seed % 7) * 0.1) + seed) ** 6)); lamp.current.position.set(0, 0.42, 0.62 + (calm ? 0 : Math.sin(now * 1.7 + seed) * 0.03)) }
    ink.current?.children.forEach((m, i) => { const q = calm ? 0.5 : (now * 0.16 + i / 7) % 1; m.position.set(Math.sin(i * 2.4 + now * 0.2) * 0.42, Math.cos(i * 1.9) * 0.3 + q * 0.25, Math.cos(i * 2.4) * 0.42); m.scale.setScalar(0.8 + q * 0.9); (m as THREE.Sprite).material.opacity = Math.sin(q * Math.PI) * 0.85 * (1 - s.dim) })
    young.current?.children.forEach((m, i) => m.position.set(0.34 * (i % 2 ? 1 : -1), -0.16 + Math.sin(now * 1.3 + i * 2) * 0.05 * Number(!calm), -0.3 - i * 0.17))
    const beat = recent.get(body.id)
    if (beat && beat.at !== act?.at && performance.now() >= beat.at && performance.now() - beat.at < 5000 && !calm) setAct(beat)
    let end = anchors.get(anchor)
    if (!end) anchors.set(anchor, (end = new THREE.Vector3()))
    end.copy(g.position)
  })
  return (
    <>
      <group ref={group}>
        <group ref={turn}>
          {!batched && <mesh ref={figure} name={species} geometry={shape} material={material} raycast={nothing} />}
          {species === 'oyster' && !down && !batched && <mesh ref={upperHalf} name="lid" geometry={lid()} material={material} position={[0, 0, HINGE]} raycast={nothing} />}
          {species === 'oyster' && !down && ran && <sprite position={[0, 0.08, 0.04]} scale={0.95} raycast={nothing}><spriteMaterial map={glowTexture()} color="#a9e4ff" opacity={muted ? 0.12 : 0.6} {...additive} /></sprite>}
          {has('lighthouse') && !resting && (close || (here && expiring(body))) && <>
            <mesh position={[0, 0.3, 0.44]} rotation={[0.95, 0, 0]} raycast={nothing}><cylinderGeometry args={[0.008, 0.012, 0.42, 4]} /><meshBasicMaterial color="#ffe9b0" /></mesh>
            <sprite ref={lamp} scale={0.42} raycast={nothing}><spriteMaterial map={glowTexture()} color={expiring(body) ? '#ff3a1a' : '#ffe9a0'} {...additive} /></sprite>
          </>}
          {copies > 0 && !resting && close && <group ref={young}>{Array.from({ length: copies }, (_, i) => <mesh key={i} geometry={shape} material={material} scale={0.34} raycast={nothing} />)}</group>}
        </group>
        {/* It has to be found from afar. */}
        {down && <sprite scale={2.4} raycast={nothing}><spriteMaterial map={glowTexture()} color={RED} opacity={muted ? 0.15 : 0.75} {...additive} /></sprite>}
        {body.status === 'degraded' && calmly && <group ref={ink}>{[0, 1, 2, 3, 4, 5, 6].map((i) => <sprite key={i} raycast={nothing}><spriteMaterial map={cloudTexture()} color={i % 3 ? '#070a1c' : '#7a4210'} transparent depthWrite={false} fog={false} /></sprite>)}</group>}
        {chosen && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.34, 0]} raycast={nothing}><ringGeometry args={[0.62, 0.66, 40]} /><meshBasicMaterial color={CORAL} toneMapped={false} side={THREE.DoubleSide} /></mesh>}
        {seen && calmly && holed(body) && !dead && <><mesh geometry={hook()} position={[0, HOOK, 0]} raycast={nothing}><meshBasicMaterial vertexColors toneMapped={false} transparent opacity={muted ? 0.2 : 1} /></mesh><group ref={cord} position={[0, EYE, 0]}><mesh geometry={line()} raycast={nothing}><meshBasicMaterial vertexColors toneMapped={false} transparent opacity={muted ? 0.2 : 1} /></mesh><lineSegments geometry={thread()} raycast={nothing}><lineBasicMaterial color="#ffd9cc" toneMapped={false} transparent opacity={muted ? 0.2 : 1} /></lineSegments></group></>}
        {body.traffic && !resting && here && <Plankton clients={body.traffic.clients} wireless={body.traffic.wireless} busy={busy} seed={seed % 999} />}
        {(here || !body.backup?.good) && calmly && body.backup && !asleep && <Band good={body.backup.good} />}
        <mesh ref={wave} visible={false} raycast={nothing}><sphereGeometry args={[0.5, 24, 12]} /><meshBasicMaterial color={body.status === 'healthy' ? '#7fe8b4' : color} {...additive} opacity={0} side={THREE.BackSide} /></mesh>
        {seen && <mesh geometry={touch} visible={false}
          onClick={(e) => { if (e.delta < slack()) { e.stopPropagation(); travel(here ? { boardId: board, bodyId: body.id } : { boardId: board }) } }}
          onPointerOver={(e) => { e.stopPropagation(); point(tile.key) }} onPointerOut={() => { if (hot.key === tile.key) point() }} />}
        {down && clear && !pointed && !here && calmly && <Label center position={[0, 0.7, 0]} zIndexRange={[8, 0]}><span className="aq-lost">{body.name}</span></Label>}
        {pointed && clear && !(here && plated(tile.key)) && <Label center position={[0, 0.75, 0]} zIndexRange={[30, 30]}><Tip tile={tile} /></Label>}
      </group>
      {/* What hangs below it. */}
      <group ref={ground}>
        {here && (chosen || full > 0.8) && body.kind === 'app' && body.volumes.slice(0, 3).map((v, i) => <group key={v.name} position={[(i - (Math.min(3, body.volumes.length) - 1) / 2) * 0.75, 0.02, 0]} rotation={[0, (i - 1) * 0.6 + ((seed % 10) - 5) * 0.08, 0]} scale={0.38 + Math.min(0.7, Math.log10(1 + (v.capacityBytes ?? 0) / 1e9) * 0.24)}>
          <mesh geometry={chest()} material={rocky} raycast={nothing} />
          {fullness(v) > 0.8 && <sprite position={[0, 0.42, 0]} scale={1.1 + full * 0.3} raycast={nothing}><spriteMaterial map={glowTexture()} color="#ffc23a" opacity={0.8} {...additive} /></sprite>}
        </group>)}
        {here && has('crane') && <group position={[-size * 0.45, 0.14, size * 0.2]}>{[0, 1, 2, 3, 4].map((i) => <mesh key={i} geometry={bubble} position={[Math.cos(i * 2.4) * 0.17, (i % 2) * 0.12, Math.sin(i * 2.4) * 0.17]} scale={0.13} raycast={nothing}><meshStandardMaterial color="#ffc6a0" emissive="#ff8a5c" emissiveIntensity={0.6} transparent opacity={0.8} /></mesh>)}</group>}
        {here && calmly && !light && (body.sendingBytes ?? 0) > 1e6 && <group scale={size * 1.6}><Curtain bytes={body.sendingBytes!} size={0.42} /></group>}
        {act && calmly && seen && <Act key={act.at} kind={act.kind} start={act.at} size={size} onEnd={() => { if (recent.get(body.id)?.at === act.at) recent.delete(body.id); setAct(undefined) }} />}
      </group>
    </>
  )
}
/** Which have a plate already, so that they need no tip. */
const plates = new Set<string>()
export const plated = (key: string) => plates.has(key)
export const setPlated = (keys: string[]) => { plates.clear(); for (const k of keys) plates.add(k) }
