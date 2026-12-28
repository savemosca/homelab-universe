import { Canvas, useFrame, useThree, type RootState } from '@react-three/fiber'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Body } from '../../shared/universe.ts'
import type { Board, Tile } from '../../shared/rules/arrange.ts'
import { drawn } from '../core/drawn.ts'
import { timetable, tooSlow, USUAL } from '../core/pace.ts'
import { useHeadset, useIndoors } from '../core/headset.ts'
import { bytes, cores, cpuLevel as load, headline, percent } from '../../shared/rules/format.ts'
import { ROAD, type Layout, type Rect } from '../core/layout.ts'
import { hash } from '../../shared/rules/random.ts'
import { boardInFocus, castsRays, matches, reducedMotion, relatedTo, useStore } from '../core/store.ts'
import type { CityParts, Look, Place, ThemeScene } from '../themes/types.ts'
import { useAir, anchors, arrival, Cables, CameraRig, Label, labels, passThrough, pointer, Power, slack, useWide } from './shared.tsx'
import { mattLight } from './cheap.ts'
import { Crowd, member, members, useBatched } from './Crowd.tsx'
import { paint } from './paint.ts'
import { Headset } from './Headset.tsx'
import { pool, StreetLamps } from './lamps.tsx'
import { printTop } from './labels.ts'
import { car, clockUniform, facade, GROUND, island, parapet, plant, ringRoad, scatter, SEA, tree } from './world.ts'

const FOV = 26
/** Steeper from close by, where tall buildings would hide the roofs behind them. */
const ELEVATION = { all: 1.02, one: 1.2 }
const FLIGHT = 1.1

function Rig({ layout }: { layout: Layout }) {
  const boardId = useStore((s) => s.focus.boardId)
  const wide = useWide()
  const { bounds, boards } = layout
  const host = useStore((s) => s.view.host?.id)
  const rect = (boardId && !wide && (boards.get(boardId) ?? (boardId === host && layout.chassis))) || bounds
  const all = rect === bounds || rect === layout.chassis
  const points = [-0.5, 0.5].flatMap((x) => [-0.5, 0.5].flatMap((z) => [all ? -1.4 : 0, 2.2].map((y) => new THREE.Vector3(x * rect.w, y, z * rect.d + (z > 0 ? 1.6 : 0)))))
  const reach = new THREE.Box3(new THREE.Vector3(bounds.x - bounds.w / 2, 0, bounds.z - bounds.d / 2), new THREE.Vector3(bounds.x + bounds.w / 2, 0, bounds.z + bounds.d / 2))
  const id = [rect.x, rect.z, rect.w, rect.d].map((n) => n.toFixed(1)).join()
  return <CameraRig id={id} frame={{ target: new THREE.Vector3(rect.x, 0, rect.z), tilt: all ? ELEVATION.all : ELEVATION.one, points, reach, ground: true, endless: true }} />
}

const box = new THREE.BoxGeometry(1, 1, 1)
const boxEdges = new THREE.EdgesGeometry(box)

/** A solid with the theme's finish: lit and bevelled, or flat with an outline. */
function Slab({ w, d, h, y, color, look, edge }: { w: number; d: number; h: number; y: number; color: string; look: Look; edge?: string }) {
  return (
    <group position={[0, y - h / 2, 0]} scale={[w, h, d]}>
      <mesh geometry={box} receiveShadow castShadow={!look.flat}>
        {look.flat ? <meshBasicMaterial color={color} toneMapped={false} /> : <meshStandardMaterial color={color} roughness={0.7} metalness={0.25} />}
      </mesh>
      {edge && <lineSegments geometry={boxEdges}><lineBasicMaterial color={edge} toneMapped={false} transparent opacity={0.85} /></lineSegments>}
    </group>
  )
}

/** Land in the sea. Flat themes get a plain outline of it. */
function Island({ rect, seed, look, edge }: { rect: Rect; seed: string; look: Look; edge?: string }) {
  const { w, d } = rect
  const parts = useMemo(() => (look.flat ? undefined : island(w, d, seed, { ground: look.chassis, shore: look.shore, rock: look.rock })), [w, d, seed, look])
  useEffect(() => () => { parts?.land.dispose(); parts?.foam.dispose() }, [parts])
  const foam = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (!foam.current || reducedMotion()) return
    const s = Math.sin(clock.elapsedTime * 0.8 + w)
    ;(foam.current.material as THREE.MeshBasicMaterial).opacity = 0.34 + s * 0.09
    foam.current.scale.set(1 + (s * 0.25) / w, 1, 1 + (s * 0.25) / d)
  })
  if (!parts) return <Slab w={w} d={d} h={0.7} y={-0.55} color={look.chassis} look={look} edge={edge ?? look.chassisEdge} />
  return (
    <>
      <mesh geometry={parts.land} receiveShadow castShadow><meshStandardMaterial vertexColors flatShading roughness={0.95} side={THREE.DoubleSide} /></mesh>
      <mesh ref={foam} geometry={parts.foam} position={[0, SEA + 0.3, 0]}><meshBasicMaterial color={edge ?? '#5fc6d8'} vertexColors transparent opacity={0.34} depthWrite={false} side={THREE.DoubleSide} /></mesh>
    </>
  )
}

function HostIsland({ rect, host, look }: { rect: Rect; host: Body; look: Look }) {
  const inFocus = useStore((s) => !!s.focus.boardId)
  return (
    <group position={[rect.x, 0, rect.z]}>
      <Island rect={rect} seed={host.id} look={look} edge={host.status === 'down' ? look.down : undefined} />
      {!inFocus && (
        <Label position={[-rect.w / 2 + 0.6, 0, -rect.d / 2 - 0.6]} zIndexRange={[9, 0]}>
          <button className="board-label host" data-dead={host.status === 'down'} onClick={() => useStore.getState().travel({ boardId: host.id })}><b>{host.name}</b><small>{host.status === 'down' ? 'stopped' : 'one physical machine'}</small></button>
        </Label>
      )}
    </group>
  )
}

const dummy = new THREE.Object3D(), beam = new THREE.PlaneGeometry(0.8, 0.36).rotateX(-Math.PI / 2).translate(0.5, 0.012, 0)

/** Cars around a node: more apps, more cars; more CPU, more speed. */
function Traffic({ board, w, d, night }: { board: Board; w: number; d: number; night: number }) {
  const cars = useRef<THREE.InstancedMesh>(null), beams = useRef<THREE.InstancedMesh>(null)
  const light = useMemo(() => pool('#ffe6b0'), [])
  useEffect(() => () => light.dispose(), [light])
  const travelled = useRef(0)
  const n = Math.min(12, 3 + Math.round(board.tiles.length / 4))
  useFrame((_, dt) => {
    const m = cars.current
    if (!m) return
    m.visible = board.machine?.status !== 'down'
    if (beams.current) beams.current.visible = m.visible && night > 0
    light.uniforms.uPower.value = night * 0.35
    if (!reducedMotion()) travelled.current += Math.min(dt, 0.1) * (0.5 + (board.machine?.cpuRatio ?? 0) * 7)
    const W = w + 1.5, D = d + 1.5, length = 2 * (W + D)
    for (let i = 0; i < n; i++) {
      let s = (travelled.current + ((i + (hash(board.id + i) % 60) / 100) / n) * length) % length
      if (s < W) dummy.position.set(-W / 2 + s, 0, -D / 2), dummy.rotation.set(0, 0, 0)
      else if ((s -= W) < D) dummy.position.set(W / 2, 0, -D / 2 + s), dummy.rotation.set(0, -Math.PI / 2, 0)
      else if ((s -= D) < W) dummy.position.set(W / 2 - s, 0, D / 2), dummy.rotation.set(0, Math.PI, 0)
      else dummy.position.set(-W / 2, 0, D / 2 - (s - W)), dummy.rotation.set(0, Math.PI / 2, 0)
      dummy.position.y = GROUND + 0.02
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
      beams.current?.setMatrixAt(i, dummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    if (beams.current) beams.current.instanceMatrix.needsUpdate = true
  })
  return (
    <group key={n}>
      <instancedMesh ref={cars} args={[car, undefined, n]} frustumCulled={false} userData={{ moves: true }}><meshBasicMaterial vertexColors toneMapped={false} /></instancedMesh>
      <instancedMesh ref={beams} args={[beam, light, n]} frustumCulled={false} raycast={() => null} />
    </group>
  )
}

/** Free memory: green land, with room to build. */
function Meadow({ rect, seed, text, look, dead }: { rect: Rect; seed: string; text: string; look: Look; dead: boolean }) {
  const { w, d } = rect
  const geometry = useMemo(() => tree(look.tree, '#4a3b35'), [look.tree])
  useEffect(() => () => geometry.dispose(), [geometry])
  const spots = useMemo(() => (look.flat ? [] : scatter(w, d, seed)), [w, d, seed, look.flat])
  const place = useCallback((m: THREE.InstancedMesh | null) => {
    if (!m) return
    spots.forEach(([x, z, s], i) => { dummy.position.set(x, 0, z); dummy.rotation.set(0, i, 0); dummy.scale.setScalar(s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix) })
    dummy.scale.setScalar(1)
    m.instanceMatrix.needsUpdate = true
  }, [spots])
  return (
    <group position={[0, 0.02, 0]}>
      <Slab w={w} d={d} h={0.04} y={0} color={dead ? look.dead : look.grass} look={look} />
      {spots.length > 0 && <instancedMesh key={spots.length} ref={place} args={[geometry, undefined, spots.length]} castShadow frustumCulled={false}><meshStandardMaterial color={dead ? '#3a3f55' : '#fff'} vertexColors flatShading roughness={0.9} /></instancedMesh>}
      {w > 0.8 && !dead && <Printed w={w} d={d - 0.4} text={text} y={0.03} color={look.free} />}
    </group>
  )
}

function Plant({ rect, seed, text, look, dead }: { rect: Rect; seed: string; text: string; look: Look; dead: boolean }) {
  const w = Math.max(0.1, rect.w - 0.2), d = rect.d - 0.2
  const geometry = useMemo(() => plant(w, d, seed), [w, d, seed])
  useEffect(() => () => geometry.dispose(), [geometry])
  if (look.flat) return <><Slab w={w} d={d} h={0.3} y={0.3} color={dead ? look.dead : look.overhead} look={look} edge={look.flat} />{w > 0.7 && <Printed w={w} d={d} text={text} y={0.32} color={look.flat} />}</>
  return (
    <>
      <mesh geometry={geometry} castShadow receiveShadow><meshStandardMaterial color={dead ? look.dead : look.overhead} flatShading roughness={0.7} metalness={0.2} /></mesh>
      {w > 0.7 && <Printed w={w} d={d - 1.8} text={text} y={0.44} color="#dfe8ff" />}
    </>
  )
}

function BoardNode({ board, rect, overhead, free, look, night }: { night: number; board: Board; rect: Rect; overhead?: Rect; free?: Rect; look: Look }) {
  const { travel } = useStore.getState()
  const focused = useStore((s) => s.focus.boardId === board.id)
  const elsewhere = useStore((s) => (boardInFocus(s) ?? board.id) !== board.id)
  const dead = board.machine?.status === 'down'
  const stranded = board.kind === 'stranded'
  const ratio = board.capacity ? Math.min(1, ((board.used ?? 0) + (board.incoming ?? 0)) / board.capacity) : undefined
  const road = useMemo(() => (board.kind === 'node' || board.inside ? ringRoad(rect.w, rect.d, ROAD.inner, ROAD.outer) : undefined), [board.kind, board.inside, rect.w, rect.d])
  useEffect(() => () => road?.dispose(), [road])
  // "worker ab12c" becomes a small word above the part that tells nodes apart.
  const cut = board.kind === 'node' ? board.name.lastIndexOf(' ') : -1
  return (
    <group position={[rect.x, 0, rect.z]}>
      {!board.inside && <Island rect={{ ...rect, w: rect.w + (road ? 3 : 1), d: rect.d + (road ? 3 : 1) }} seed={board.id} look={look} edge={stranded ? look.down : undefined} />}
      {road && <mesh geometry={road} position={[0, GROUND + 0.015, 0]} receiveShadow>{look.flat ? <meshBasicMaterial color={look.road} toneMapped={false} /> : <meshStandardMaterial color={look.road} roughness={0.9} />}</mesh>}
      {road && board.kind === 'node' && <Traffic board={board} w={rect.w} d={rect.d} night={look.flat ? 0 : night} />}
      {road && !look.flat && board.kind === 'node' && <StreetLamps w={rect.w} d={rect.d} night={night} dead={dead} />}
      <group onClick={(e) => { if (e.delta < slack()) { e.stopPropagation(); travel({ boardId: board.id }) } }}>
        <Slab w={rect.w} d={rect.d} h={0.3} y={0} color={dead ? look.dead : look.board} look={look} edge={stranded || dead ? look.down : look.flat} />
      </group>
      {overhead && <group position={[overhead.x - rect.x, 0, overhead.z - rect.z]}><Plant rect={overhead} seed={board.id} text={`System ${bytes(board.overhead)}`} look={look} dead={dead} /></group>}
      {free && free.w > 0.25 && <group position={[free.x - rect.x, 0, 0]}><Meadow rect={free} seed={board.id} text={`${bytes(board.capacity! - board.used! - (board.incoming ?? 0))} free`} look={look} dead={dead} /></group>}
      {!elsewhere && (
        <Label position={[-rect.w / 2, 0, rect.d / 2 + (board.inside ? 1.25 : 1.1)]} zIndexRange={[9, 0]}>
          <button className="board-label" data-dead={dead || stranded} data-focus={focused} aria-label={board.name} onClick={() => travel({ boardId: board.id })}>
            {cut > 0 && <span>{board.name.slice(0, cut)}</span>}
            <b>{board.name.slice(cut + 1)}</b>
            <small data-high={!dead && ratio !== undefined && ratio > 0.85}>{dead ? 'stopped' : ratio !== undefined ? percent(ratio) : board.tiles.length}</small>
          </button>
        </Label>
      )}
    </group>
  )
}

/** Words lying flat on a surface, turned to run along its longer side. */
function Printed({ w, d, text, y, color }: { w: number; d: number; text: string; y: number; color: string }) {
  const turned = d > w
  const [long, short] = turned ? [d, w] : [w, d]
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(long * 64); canvas.height = Math.round(short * 64)
    const c = canvas.getContext('2d')!
    c.fillStyle = color
    let size = Math.min(canvas.height * 0.5, 40)
    c.font = `600 ${size}px 'Figtree Variable', sans-serif`
    size *= Math.min(1, (canvas.width * 0.92) / c.measureText(text).width)
    c.font = `600 ${size}px 'Figtree Variable', sans-serif`
    c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillText(text, canvas.width / 2, canvas.height / 2)
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
    return t
  }, [long, short, text, color])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, turned ? Math.PI / 2 : 0]}>
      <planeGeometry args={[long, short]} /><meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

const heightOf = ({ body, pods }: Tile) =>
  body.status === 'dormant' ? 0.16 : body.kind === 'network' ? 0.4 : body.kind !== 'app' ? 1.3 : 0.5 + load(pods) ** 1.2 * 2.1

const goal = new THREE.Vector3(), tint = new THREE.Color(), other = new THREE.Color(), NIGHT = new THREE.Color('#141a33'), BLACK = new THREE.Color('#000')
const mast = new THREE.CylinderGeometry(0.014, 0.022, 0.4, 5).translate(0, 0.2, 0), bulb = new THREE.SphereGeometry(0.05, 8, 6).translate(0, 0.42, 0)
/** Marks what is selected, like a pin on a map. */
const pin = new THREE.OctahedronGeometry(0.26, 0).scale(1, 1.5, 1)

function Building({ tile, rect, look, dead }: { tile: Tile; rect: Rect & { board: string }; look: Look; dead: boolean }) {
  const { body } = tile
  const group = useRef<THREE.Group>(null), solid = useRef<THREE.Mesh>(null), roof = useRef<THREE.Group>(null)
  const lid = useRef<THREE.MeshBasicMaterial>(null), rim = useRef<THREE.MeshStandardMaterial>(null), masts = useRef<THREE.Group>(null)
  const [hovered, setHovered] = useState(false)
  const selected = useStore((s) => s.focus.bodyId === body.id)
  const muted = useStore((s) => {
    if (s.filter) return matches(body, s.filter) ? 0 : 1
    if (s.focus.bodyId) return s.focus.bodyId === body.id || relatedTo(s.universe, s.focus.bodyId).has(body.id) ? 0 : 0.72
    return (boardInFocus(s) ?? rect.board) !== rect.board ? 0.5 : 0
  })
  const { travel } = useStore.getState()
  const w = Math.max(0.2, rect.w - 0.24), d = Math.max(0.2, rect.d - 0.24)
  const off = dead && body.status === 'down'
  const trouble = rect.board === 'stranded' || (body.status === 'down' && !off)
  const color = off ? look.dead : trouble ? look.down : body.status === 'dormant' ? look.dormant : tile.color
  const seed = hash(tile.key), tall = useMemo(() => heightOf(tile), [tile]), share = useMemo(() => load(tile.pods), [tile])
  const box = useMemo(() => new THREE.BoxGeometry(w, 1, d).translate(0, 0.5, 0), [w, d])
  const edges = useMemo(() => (look.flat ? new THREE.EdgesGeometry(box) : undefined), [box, look.flat])
  const batched = useBatched()
  const wall = useMemo(() => (look.flat || batched ? undefined : parapet(w, d)), [w, d, look.flat, batched])
  const skin = useMemo(() => (look.flat || batched ? undefined : facade(seed, look.window)), [seed, look, batched])
  const top = useMemo(() => printTop(w, d, body.name, body.icon, look.ink, 1, body.badge), [w, d, body.name, body.icon, body.badge, look.ink])
  const self = useMemo(() => (batched ? member(top, seed) : undefined), [batched, top, seed])
  useEffect(() => { if (self) members.add(self); return () => { if (self) members.delete(self) } }, [self])
  useEffect(() => () => { box.dispose(); edges?.dispose(); wall?.dispose() }, [box, edges, wall])
  useEffect(() => () => skin?.material.dispose(), [skin])
  useEffect(() => () => top.dispose(), [top])
  useEffect(() => () => { anchors.delete(`${body.id}@${rect.board}`) }, [body.id, rect.board])
  useEffect(() => { document.body.style.cursor = hovered ? 'pointer' : ''; return () => { document.body.style.cursor = '' } }, [hovered])

  const height = useRef(0.2), glow = useRef(0), ring = useRef(0.42), shade = useRef(new THREE.Color(color)), dim = useRef(0)
  const flight = useRef({ board: rect.board, start: -10, from: new THREE.Vector3(rect.x, 0, rect.z) })
  useFrame(({ clock }, dt) => {
    const g = group.current
    if (!g || !solid.current || !roof.current) return
    const now = clock.elapsedTime, step = Math.min(dt, 0.1), f = flight.current, calm = reducedMotion()
    const ease = (rate: number) => (calm ? 1 : 1 - Math.exp(-rate * step))
    if (f.board !== rect.board) {
      f.board = rect.board
      f.from.copy(g.position)
      // One after another, as a scheduler would place them, and only after the lights went out.
      f.start = calm ? -10 : now + 0.9 + (seed % 100) / 45
    }
    goal.set(rect.x, 0, rect.z)
    const p = THREE.MathUtils.clamp((now - f.start) / FLIGHT, 0, 1)
    if (p < 1) {
      g.position.lerpVectors(f.from, goal, THREE.MathUtils.smootherstep(p, 0, 1))
      g.position.y += Math.sin(p * Math.PI) * (4 + f.from.distanceTo(goal) * 0.12)
    } else g.position.lerp(goal, ease(9))

    // The city rises from left to right when it is first shown.
    const rise = arrival(now, 0.3 + (rect.x + 40) * 0.012 + ((seed % 50) / 50) * 0.5, 0.8)
    height.current += (tall - height.current) * ease(4)
    const h = Math.max(0.02, height.current * rise)
    solid.current.scale.y = h
    roof.current.position.y = h
    g.visible = rise > 0.01

    dim.current += (muted - dim.current) * ease(7)
    tint.copy(paint(color))
    shade.current.lerp(tint, ease(6))
    // Lights: off in a blackout and in flight, back on at the new address.
    const power = off || trouble || body.status === 'dormant' || p < 1 ? 0 : body.status === 'degraded' && !calm ? (Math.sin(now * 9 + seed) > 0.2 ? 1 : 0.25) : 1
    const delay = off ? 2 + (seed % 7) : 5
    glow.current += (power - glow.current) * ease(delay)
    other.copy(paint(look.faded))
    if (self) {
      const alarm = trouble || body.status === 'degraded', want = selected ? 1.6 : hovered ? 1.2 : off || body.status === 'dormant' ? 0.03 : alarm ? (calm ? 1 : 0.7 + Math.sin(now * 4) * 0.6) : 0.42
      self.seen = g.visible; self.at.copy(g.position); self.w = w; self.h = h; self.d = d
      self.wall.copy(shade.current); if (!look.flat) self.wall.lerp(NIGHT, 0.45); self.wall.lerp(other, dim.current * (look.flat ? 0.9 : 0.94))
      self.roof.copy(shade.current).lerp(BLACK, 0.42).lerp(other, dim.current * 0.94)
      self.busy = body.kind === 'app' ? 0.14 + share * 0.72 : 0.35; self.power = glow.current * rise * (1 - dim.current * 0.85)
      if (body.status === 'degraded' && !trouble) tint.copy(paint(look.degraded))
      ring.current += (want * (1 - dim.current * 0.97) - ring.current) * ease(8)
      self.rim.copy(tint).lerp(other, dim.current * 0.94); self.glow.copy(tint).multiplyScalar(ring.current)
      self.lid = (off ? 0.35 : 1) * (1 - dim.current * 0.82)
      self.masts.length = count
      for (let i = 0; i < count; i++) {
        const m = tile.pods[i], mast = (self.masts[i] ??= { color: '', on: true })
        mast.color = m.status === 'healthy' ? look.healthy : m.status === 'down' ? look.down : look.degraded
        mast.on = !off && (calm || Math.sin(now * (1.5 + Math.min(1, (m.cpuCores ?? 0) * 4) * 12) + i * 2 + seed) > -0.5)
      }
    } else if (skin) {
      const u = skin.uniforms
      u.uHeight.value = h
      u.uPower.value = glow.current * rise * (1 - dim.current * 0.85)
      u.uBusy.value = body.kind === 'app' ? 0.14 + share * 0.72 : 0.35
      u.uRoof.value.copy(shade.current).lerp(BLACK, 0.42).lerp(other, dim.current * 0.94)
      skin.material.color.copy(shade.current).lerp(NIGHT, 0.45).lerp(other, dim.current * 0.94)
    } else (solid.current.material as THREE.MeshBasicMaterial).color.copy(shade.current).lerp(other, dim.current * 0.9)
    if (rim.current) {
      const alarm = trouble || body.status === 'degraded'
      if (body.status === 'degraded' && !trouble) tint.copy(paint(look.degraded))
      rim.current.color.copy(tint).lerp(other, dim.current * 0.94)
      rim.current.emissive.copy(tint)
      const want = selected ? 1.6 : hovered ? 1.2 : off || body.status === 'dormant' ? 0.03 : alarm ? (calm ? 1 : 0.7 + Math.sin(now * 4) * 0.6) : 0.42
      rim.current.emissiveIntensity += (want * (1 - dim.current * 0.97) - rim.current.emissiveIntensity) * ease(8)
    }
    if (lid.current) lid.current.opacity = (off ? 0.35 : 1) * (1 - dim.current * 0.82)
    masts.current?.children.forEach((m, i) => {
      const busy = tile.pods[i]?.cpuCores ?? 0
      m.children[1].visible = !off && (calm || Math.sin(now * (1.5 + Math.min(1, busy * 4) * 12) + i * 2 + seed) > -0.5)
    })
    let at = anchors.get(`${body.id}@${rect.board}`)
    if (!at) anchors.set(`${body.id}@${rect.board}`, (at = new THREE.Vector3()))
    // Cables and the pin meet the back edge of the roof, clear of the name.
    at.set(g.position.x, g.position.y + h, g.position.z - d / 2)
  })
  const count = Math.min(tile.pods.length, 5, Math.floor(w / 0.22))
  return (
    <group
      ref={group}
      onClick={(e) => { if (e.delta < slack()) { e.stopPropagation(); travel({ boardId: rect.board, bodyId: body.id }) } }}
      onPointerOver={(e) => { e.stopPropagation(); setHovered(true) }}
      onPointerOut={() => setHovered(false)}
    >
      {/* One of a crowd is drawn by it, and is here only to be touched. */}
      <mesh key={batched ? 'touch' : 'drawn'} ref={solid} geometry={box} material={skin?.material} visible={!batched} castShadow={!look.flat} receiveShadow>
        {!skin && <meshBasicMaterial toneMapped={false} />}
        {edges && !batched && <lineSegments geometry={edges}><lineBasicMaterial color={look.flat} toneMapped={false} /></lineSegments>}
      </mesh>
      <group ref={roof}>
        {!batched && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
          <planeGeometry args={[w * 0.94, d * 0.94]} /><meshBasicMaterial ref={lid} map={top} color={look.flat ? '#fff' : '#cfd4e2'} transparent depthWrite={false} toneMapped={false} />
        </mesh>}
        {wall && <mesh geometry={wall}><meshStandardMaterial ref={rim} roughness={0.6} /></mesh>}
        {!batched && <group ref={masts} position={[w / 2 - 0.1, 0, -d / 2 + 0.08]}>
          {tile.pods.slice(0, count).map((m, i) => (
            <group key={m.id} position={[-i * 0.17, 0, 0]}>
              <mesh geometry={mast}><meshBasicMaterial color={look.flat ?? '#8f9bbd'} /></mesh>
              <mesh geometry={bulb}><meshBasicMaterial toneMapped={false} color={m.status === 'healthy' ? look.healthy : m.status === 'down' ? look.down : look.degraded} /></mesh>
            </group>
          ))}
        </group>}
        {selected && <group position={[0, 0, -d / 2]}><Pin look={look} /></group>}
        {hovered && !selected && (
          <Label position={[0, 0.7, -d / 2]} center zIndexRange={[30, 30]}>
            <span className="tip" data-status={body.status}><b>{body.name}</b><small>{body.status === 'healthy' && tile.pods.length ? `${bytes(tile.bytes)}, ${cores(tile.pods.reduce((n, m) => n + (m.cpuCores ?? 0), 0))}` : body.statusReason ?? headline(body)}</small></span>
          </Label>
        )}
      </group>
    </group>
  )
}

function Pin({ look }: { look: Look }) {
  const mesh = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (!mesh.current || reducedMotion()) return
    mesh.current.rotation.y = clock.elapsedTime * 1.6
    mesh.current.position.y = 0.6 + Math.sin(clock.elapsedTime * 3) * 0.12
  })
  return <mesh ref={mesh} geometry={pin} position={[0, 0.6, 0]} userData={{ moves: true }}>{look.flat ? <meshBasicMaterial color={look.cable} /> : <meshStandardMaterial color={look.cable} emissive={look.cable} emissiveIntensity={0.7} flatShading />}</mesh>
}

function Clock() {
  useFrame(({ clock }) => { if (!reducedMotion()) clockUniform.value = clock.elapsedTime })
  return null
}

/** Machines as islands and apps as buildings. */
function City({ theme, look: drawn }: { theme: CityParts; look: Look }) {
  const air = useAir(drawn.hours)
  // On paper, roads and water are the sheet itself.
  const look = useMemo(() => { const bare = (c: string) => (c === drawn.background ? air!.background : c); return drawn.flat && air ? { ...drawn, background: air.background, road: bare(drawn.road), water: bare(drawn.water) } : drawn }, [drawn, air])
  const layout = useStore((s) => s.layout)
  const view = useStore((s) => s.view), indoors = useIndoors()
  const batched = useBatched()
  const byRays = useStore((s) => castsRays(s) || s.photo !== undefined), aim = useRef<THREE.Object3D>(null)
  // The target is not part of the scene, so nobody else works out where it is.
  useLayoutEffect(() => { aim.current?.updateMatrixWorld() })
  if (!layout) return null
  const { bounds } = layout
  const shade = Math.max(bounds.w, bounds.d) * 0.62, lean = air?.lean ?? -1
  return (
    <>
      <color attach="background" args={[air?.background ?? look.background]} />
      <Clock />
      <Rig layout={layout} />
      {look.light > 0 && (
        <>
          <hemisphereLight args={[air?.above ?? '#8fb0ff', air?.below ?? '#2b2547', 1.5]} />
          <directionalLight
            key={`${bounds.w}/${bounds.d}`} castShadow intensity={air?.power ?? look.light} color={air?.sun ?? '#c9dcff'} position={[bounds.x + lean * 26, 46, bounds.z - 14]}
            shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.04}
            shadow-camera-left={-shade} shadow-camera-right={shade} shadow-camera-top={shade} shadow-camera-bottom={-shade} shadow-camera-far={140}
          >
            {/* The table was coloured with the light aimed at the origin, from above. Rays have it cross the city, so that shadows can be seen. */}
            <object3D ref={aim} attach="target" position={byRays ? [bounds.x, 0, bounds.z] : [0, 0, 0]} />
          </directionalLight>
        </>
      )}
      {/* With the real room in view, that is the backdrop. */}
      {!indoors && <theme.Backdrop bounds={bounds} air={air} />}
      {layout.chassis && view.host && <HostIsland rect={layout.chassis} host={view.host} look={look} />}
      {layout.roads.map((r) => (
        <mesh key={`${r.x}/${r.z}`} position={[r.x, GROUND + 0.015, r.z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[r.w, r.d]} />{look.flat ? <meshBasicMaterial color={look.road} toneMapped={false} /> : <meshStandardMaterial color={look.road} roughness={0.9} />}
        </mesh>
      ))}
      {view.boards.map((b) => {
        const rect = layout.boards.get(b.id)
        return rect && <BoardNode key={b.id} board={b} rect={rect} overhead={layout.overhead.get(b.id)} free={layout.free.get(b.id)} look={look} night={air?.night ?? 0} />
      })}
      {view.boards.flatMap((b) => b.tiles.map((t) => {
        const rect = layout.tiles.get(t.key)
        return rect && <Building key={t.key} tile={t} rect={rect} look={look} dead={b.machine?.status === 'down'} />
      }))}
      {batched && <Crowd look={look} count={view.boards.reduce((n, b) => n + b.tiles.length, 0)} />}
      <Cables color={look.cable} />
      <theme.Effects />
    </>
  )
}

/** Stops the pictures that come by themselves, or lets them go on. The hour of the scene stays, though changing the loop sets it to nought. */
function runs(get: () => RootState, on: boolean) {
  const { clock, internal, setFrameloop } = get(), at = clock.elapsedTime
  setFrameloop(on ? 'always' : 'never')
  clock.elapsedTime = at
  if (!on) internal.frames = 0
}

/**
 * Watches how long frames take. Where the full picture does not reach 40 a second for six seconds, the light one takes
 * over. That one gives up some sharpness first; then it draws 30 a second, since an even 30 looks calmer than an uneven 45.
 * Before anything is given up, the drawing rests for a moment: a browser that is no faster then keeps that pace by itself, and less detail would not help.
 */
function Pace({ light, step, next }: { light: boolean; step: number; next: (step: number) => void }) {
  const get = useThree((s) => s.get), worn = useHeadset((s) => !!s.on), photo = useStore((s) => s.photo !== undefined)
  // A headset has a pace of its own, and a photo develops as fast as it can.
  const even = light && step === 2 && !worn && !photo
  useEffect(() => {
    if (!even) return
    // Nobody else may ask for a picture meanwhile: a camera that moves does so all the time.
    runs(get, false)
    const due = timetable(performance.now())
    let last = performance.now(), id = requestAnimationFrame(function tick(now) {
      id = requestAnimationFrame(tick)
      if (!due(now)) return
      const took = now - last
      last = now
      get().advance(get().clock.elapsedTime + took / 1000)
    })
    return () => { cancelAnimationFrame(id); runs(get, true) }
  }, [even, get])
  useEffect(() => {
    if (light && step === 2) return
    let id = 0, last = 0, slow = 0, times: number[] = [], all = 0, turn = USUAL, middle = 0, rest: number[] | undefined
    const from = performance.now() + 5000
    const tick = (now: number) => {
      id = requestAnimationFrame(tick)
      const took = now - last
      last = now
      if (rest) {
        rest.push(took)
        if (rest.length < 14) return
        // The first turns still wait for pictures that were on their way.
        turn = Math.max(USUAL, rest.slice(4).sort((a, b) => a - b)[5])
        rest = undefined
        runs(get, true)
        if (!tooSlow(middle, turn)) return
        if (light) next(step + 1)
        else useStore.getState().tooMuch()
        return
      }
      // Loading, another tab and the intro say nothing. A headset has a pace of its own, and another canvas would end it.
      if (useHeadset.getState().on || now < from || took > 400 || document.hidden || useStore.getState().phase === 'intro' || useStore.getState().photo !== undefined) { times = []; all = 0; return }
      times.push(took)
      all += took
      // So many, or three seconds: the slower it is, the sooner something has to be done.
      if (times.length < 90 && all < 3000) return
      middle = times.sort((a, b) => a - b)[times.length >> 1]
      times = []
      all = 0
      if (!tooSlow(middle, USUAL)) turn = USUAL
      slow = tooSlow(middle, turn) ? slow + 1 : 0
      if (slow < 2) return
      slow = 0
      // Full by choice stays full, so there is nothing to find out.
      if (!light && useStore.getState().quality !== 'auto') return
      rest = []
      runs(get, false)
    }
    id = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(id); if (rest) runs(get, true) }
  }, [light, step, next, get])
  return null
}

/** Counts the pictures. During a photo it runs after the last effect, so that the picture can be kept; at other times that would stop the drawing where there are no effects. */
function Count() {
  const photo = useStore((s) => s.photo !== undefined)
  useFrame(({ gl }) => { drawn.count++; if (photo) { drawn.save?.(gl.domElement); drawn.save = undefined } }, photo ? 2 : 0)
  return null
}

/**
 * A photo of a world in which everything moves needs it to hold still. Its clock stands, and goes on only while somebody
 * chooses the view.
 */
function Hold() {
  const clock = useThree((s) => s.clock), photo = useStore((s) => s.photo !== undefined)
  useEffect(() => {
    if (!photo) return
    let until = performance.now() + 300, down = false
    const go = () => { until = performance.now() + 900 }, press = () => { down = true; go() }, drop = () => { down = false; go() }, move = () => { if (down) go() }
    const own = clock.getDelta.bind(clock), on = { capture: true, passive: true }
    clock.getDelta = () => {
      const at = clock.elapsedTime, took = own()
      if (down || performance.now() < until) return took
      clock.elapsedTime = at
      // Not nought: whoever divides by it would get no number.
      return 1e-6
    }
    const heard = { pointerdown: press, pointerup: drop, pointercancel: drop, pointermove: move, wheel: go, keydown: go }
    for (const [name, f] of Object.entries(heard)) addEventListener(name, f, on)
    return () => { clock.getDelta = own; for (const [name, f] of Object.entries(heard)) removeEventListener(name, f, on) }
  }, [clock, photo])
  return null
}

export function Scene({ theme, look, place }: { theme: ThemeScene; look?: Look; place?: Place }) {
  const loaded = useStore((s) => !!s.layout)
  const [ready, setReady] = useState(false)
  const home = useCallback((el: HTMLDivElement | null) => { if (el) { labels.current = el; passThrough(el); setReady(true) } }, [])
  const light = useStore((s) => s.light), [step, setStep] = useState(0), sharp = useStore((s) => (castsRays(s) ? [2, 2, 1.35, 1][s.spared] : 2))
  // Before the canvas is made, as materials are put together in it.
  useMemo(() => mattLight(light), [light])
  // Without the glow, which smooths edges by itself, a headset would show every one of them.
  const headset = useHeadset((s) => s.able.vr || s.able.ar)
  if (!loaded) return null
  return (
    <>
      {ready && (
        // Antialiasing is chosen when a canvas is made, so each quality has its own.
        <Canvas key={`${light}/${headset}`} flat={light} className="canvas" events={pointer} shadows={!light && { type: THREE.PCFShadowMap }} dpr={light ? [1, step ? 1 : 1.25] : [1, sharp]} camera={{ fov: FOV, near: 1, far: 4000 }} gl={{ antialias: light || headset || !!look?.flat, powerPreference: 'high-performance' }} aria-hidden="true" onPointerMissed={(e) => { /* The right button turns or moves the view, and a Mac reports it at once, before the drag. */ if (e.type === 'contextmenu') return; /* In the air one misses easily: there, a button leads out. */ if (useHeadset.getState().on) return; const s = useStore.getState(); if (s.photo !== undefined) return; if (s.focus.boardId || s.filter) { s.endTour(); s.up() } }}>
          <Power />
          <Headset place={place} />
          <Count />
          {'World' in theme && <Hold />}
          <Pace light={light} step={step} next={setStep} />
          {'World' in theme ? <theme.World /> : look && <City theme={theme} look={look} />}
        </Canvas>
      )}
      <div ref={home} className="labels" />
    </>
  )
}
