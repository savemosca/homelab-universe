import { CameraControls, Html } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Body } from '../../shared/universe.ts'
import type { Board, Tile } from '../core/arrange.ts'
import { bytes, cores, headline, percent } from '../core/format.ts'
import { panelSize, type Layout, type Rect } from '../core/layout.ts'
import { hash } from '../core/random.ts'
import { matches, reducedMotion, relatedTo, useStore } from '../core/store.ts'
import type { Look, ThemeScene } from '../themes/types.ts'
import { printTop } from './labels.ts'
import { car, clockUniform, facade, GROUND, island, parapet, plant, ringRoad, scatter, SEA, tree } from './world.ts'

const FOV = 26
/** Steeper from close by, where tall buildings would hide the roofs behind them. */
const ELEVATION = { all: 1.02, one: 1.2 }
const FLIGHT = 1.1

/** Seconds since the table was switched on; boards and blocks arrive in turn. */
const power = { since: -1 }
const arrival = (now: number, delay: number, time = 0.7) => {
  if (reducedMotion()) return 1
  const p = THREE.MathUtils.clamp((now - power.since - delay) / time, 0, 1)
  return 1 - (1 - p) ** 3
}

function Power() {
  const phase = useStore((s) => s.phase)
  const clock = useThree((s) => s.clock)
  useEffect(() => { power.since = phase === 'intro' ? Infinity : clock.elapsedTime + 0.15 }, [phase, clock])
  return null
}

function CameraRig({ layout }: { layout: Layout }) {
  const controls = useRef<CameraControls>(null)
  const { width, height } = useThree((s) => s.size)
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const boardId = useStore((s) => s.focus.boardId)
  const placed = useRef(false)
  const { bounds, boards } = layout
  // A body that serves several machines is only understood with all of them in view.
  const wide = useStore((s) => {
    const { bodyId } = s.focus
    if (!bodyId) return false
    return new Set([...relatedTo(s.universe, bodyId)].flatMap((id) => s.view.homes.get(id)?.[0] ?? [])).size > 3
  })
  const target = boardId && !wide ? boards.get(boardId) ?? bounds : bounds
  const key = [target.x, target.z, target.w, target.d].map((n) => n.toFixed(1)).join()

  useEffect(() => {
    const c = controls.current
    if (!c) return
    const panel = panelSize(width, height)
    const top = 64
    const tan = Math.tan((FOV * Math.PI) / 360), tanX = (tan * width) / height
    const freeX = (width - panel.x) / width, freeY = (height - panel.y - top) / height
    const tilt = target !== bounds ? ELEVATION.one : ELEVATION.all
    const dir = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt))
    const right = new THREE.Vector3(1, 0, 0), up = new THREE.Vector3().crossVectors(dir, right)
    // The closest distance from which every corner is inside the free part of the window.
    let d = 8
    for (const sx of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) for (const y of [target === bounds ? -1.4 : 0, 2.2]) {
      const corner = new THREE.Vector3(sx * target.w, y, sz * target.d + (sz > 0 ? 1.6 : 0))
      const depth = corner.dot(dir)
      d = Math.max(d, Math.abs(corner.dot(right)) / (tanX * freeX * 0.95) + depth, Math.abs(corner.dot(up)) / (tan * freeY * 0.93) + depth)
    }
    const smooth = placed.current && !reducedMotion()
    c.smoothTime = 0.45
    void c.setLookAt(target.x + dir.x * d, dir.y * d, target.z + dir.z * d, target.x, 0, target.z, smooth)
    // Centres the picture in the free part of the window without skewing it.
    camera.setViewOffset(width, height, -panel.x / 2, (panel.y - top) / 2, width, height)
    c.minDistance = 10
    c.maxDistance = Math.max(200, d * 1.6)
    placed.current = true
    // `key` stands for the target: a new layout with the same place must not move the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, width, height, camera])
  return <CameraControls ref={controls} makeDefault minPolarAngle={0.1} maxPolarAngle={1.3} minAzimuthAngle={-0.9} maxAzimuthAngle={0.9} draggingSmoothTime={0.1} dollySpeed={0.6} />
}

/** Home of every HTML label. Html otherwise changes its parent once events connect. */
const labels = { current: null as unknown as HTMLDivElement }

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
        <Html position={[-rect.w / 2 + 0.6, 0, -rect.d / 2 - 0.6]} portal={labels} zIndexRange={[9, 0]} className="label-anchor">
          <button className="board-label host" data-dead={host.status === 'down'} onClick={() => useStore.getState().travel({ boardId: host.id })}><b>{host.name}</b><small>{host.status === 'down' ? 'stopped' : 'one physical machine'}</small></button>
        </Html>
      )}
    </group>
  )
}

const dummy = new THREE.Object3D()

/** Cars around a node: more apps, more cars; more CPU, more speed. */
function Traffic({ board, w, d }: { board: Board; w: number; d: number }) {
  const cars = useRef<THREE.InstancedMesh>(null)
  const travelled = useRef(0)
  const n = Math.min(12, 3 + Math.round(board.tiles.length / 4))
  useFrame((_, dt) => {
    const m = cars.current
    if (!m) return
    m.visible = board.machine?.status !== 'down'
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
    }
    m.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh key={n} ref={cars} args={[car, undefined, n]} frustumCulled={false}><meshBasicMaterial vertexColors toneMapped={false} /></instancedMesh>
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

function BoardNode({ board, rect, overhead, free, look }: { board: Board; rect: Rect; overhead?: Rect; free?: Rect; look: Look }) {
  const { travel } = useStore.getState()
  const focused = useStore((s) => s.focus.boardId === board.id)
  const elsewhere = useStore((s) => !!s.focus.boardId && s.focus.boardId !== board.id)
  const dead = board.machine?.status === 'down'
  const stranded = board.kind === 'stranded'
  const ratio = board.capacity ? Math.min(1, ((board.used ?? 0) + (board.incoming ?? 0)) / board.capacity) : undefined
  const road = useMemo(() => (board.kind === 'node' || board.inside ? ringRoad(rect.w, rect.d, 0.35, 1.15) : undefined), [board.kind, board.inside, rect.w, rect.d])
  useEffect(() => () => road?.dispose(), [road])
  // "worker 2xl4v" becomes a small word above the part that tells nodes apart.
  const cut = board.kind === 'node' ? board.name.lastIndexOf(' ') : -1
  return (
    <group position={[rect.x, 0, rect.z]}>
      {!board.inside && <Island rect={{ ...rect, w: rect.w + 1, d: rect.d + 1 }} seed={board.id} look={look} edge={stranded ? look.down : undefined} />}
      {road && <mesh geometry={road} position={[0, GROUND + 0.015, 0]} receiveShadow>{look.flat ? <meshBasicMaterial color={look.road} toneMapped={false} /> : <meshStandardMaterial color={look.road} roughness={0.9} />}</mesh>}
      {road && board.kind === 'node' && <Traffic board={board} w={rect.w} d={rect.d} />}
      <group onClick={(e) => { if (e.delta < 6) { e.stopPropagation(); travel({ boardId: board.id }) } }}>
        <Slab w={rect.w} d={rect.d} h={0.3} y={0} color={dead ? look.dead : look.board} look={look} edge={stranded || dead ? look.down : look.flat} />
      </group>
      {overhead && <group position={[overhead.x - rect.x, 0, overhead.z - rect.z]}><Plant rect={overhead} seed={board.id} text={`System ${bytes(board.overhead)}`} look={look} dead={dead} /></group>}
      {free && free.w > 0.25 && <group position={[free.x - rect.x, 0, 0]}><Meadow rect={free} seed={board.id} text={`${bytes(board.capacity! - board.used! - (board.incoming ?? 0))} free`} look={look} dead={dead} /></group>}
      {!elsewhere && (
        <Html position={[-rect.w / 2, 0, rect.d / 2 + (board.inside ? 1.25 : 1.1)]} portal={labels} zIndexRange={[9, 0]} className="label-anchor">
          <button className="board-label" data-dead={dead || stranded} data-focus={focused} aria-label={board.name} onClick={() => travel({ boardId: board.id })}>
            {cut > 0 && <span>{board.name.slice(0, cut)}</span>}
            <b>{board.name.slice(cut + 1)}</b>
            <small data-high={!dead && ratio !== undefined && ratio > 0.85}>{dead ? 'stopped' : ratio !== undefined ? percent(ratio) : board.tiles.length}</small>
          </button>
        </Html>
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

const tileKey = new Map<string, THREE.Vector3>()

/** CPU between 0 and 1, by orders of magnitude: 1 millicore, 10, 100, a full core. */
const load = (pods: Tile['pods']) => {
  const cpu = pods.reduce((n, m) => n + (m.cpuCores ?? 0), 0)
  return THREE.MathUtils.clamp(Math.log10(Math.max(cpu, 0.001) / 0.001) / 3, 0, 1)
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
    return s.focus.boardId && s.focus.boardId !== rect.board ? 0.5 : 0
  })
  const { travel } = useStore.getState()
  const w = Math.max(0.2, rect.w - 0.24), d = Math.max(0.2, rect.d - 0.24)
  const off = dead && body.status === 'down'
  const trouble = rect.board === 'stranded' || (body.status === 'down' && !off)
  const color = off ? look.dead : trouble ? look.down : body.status === 'dormant' ? look.dormant : tile.color
  const seed = hash(tile.key)
  const box = useMemo(() => new THREE.BoxGeometry(w, 1, d).translate(0, 0.5, 0), [w, d])
  const edges = useMemo(() => (look.flat ? new THREE.EdgesGeometry(box) : undefined), [box, look.flat])
  const wall = useMemo(() => (look.flat ? undefined : parapet(w, d)), [w, d, look.flat])
  const skin = useMemo(() => (look.flat ? undefined : facade(seed, look.window)), [seed, look])
  const top = useMemo(() => printTop(w, d, body.name, body.icon, look.ink), [w, d, body.name, body.icon, look.ink])
  useEffect(() => () => { box.dispose(); edges?.dispose(); wall?.dispose() }, [box, edges, wall])
  useEffect(() => () => skin?.material.dispose(), [skin])
  useEffect(() => () => top.dispose(), [top])
  useEffect(() => () => { tileKey.delete(`${body.id}@${rect.board}`) }, [body.id, rect.board])
  useEffect(() => { document.body.style.cursor = hovered ? 'pointer' : ''; return () => { document.body.style.cursor = '' } }, [hovered])

  const height = useRef(0.2), glow = useRef(0), shade = useRef(new THREE.Color(color)), dim = useRef(0)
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
    height.current += (heightOf(tile) - height.current) * ease(4)
    const h = Math.max(0.02, height.current * rise)
    solid.current.scale.y = h
    roof.current.position.y = h
    g.visible = rise > 0.01

    dim.current += (muted - dim.current) * ease(7)
    tint.set(color)
    shade.current.lerp(tint, ease(6))
    // Lights: off in a blackout and in flight, back on at the new address.
    const power = off || trouble || body.status === 'dormant' || p < 1 ? 0 : body.status === 'degraded' && !calm ? (Math.sin(now * 9 + seed) > 0.2 ? 1 : 0.25) : 1
    const delay = off ? 2 + (seed % 7) : 5
    glow.current += (power - glow.current) * ease(delay)
    other.set(look.faded)
    if (skin) {
      const u = skin.uniforms
      u.uHeight.value = h
      u.uPower.value = glow.current * rise * (1 - dim.current * 0.85)
      u.uBusy.value = body.kind === 'app' ? 0.14 + load(tile.pods) * 0.72 : 0.35
      u.uRoof.value.copy(shade.current).lerp(BLACK, 0.42).lerp(other, dim.current * 0.94)
      skin.material.color.copy(shade.current).lerp(NIGHT, 0.45).lerp(other, dim.current * 0.94)
    } else (solid.current.material as THREE.MeshBasicMaterial).color.copy(shade.current).lerp(other, dim.current * 0.9)
    if (rim.current) {
      const alarm = trouble || body.status === 'degraded'
      if (body.status === 'degraded' && !trouble) tint.set(look.degraded)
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
    let at = tileKey.get(`${body.id}@${rect.board}`)
    if (!at) tileKey.set(`${body.id}@${rect.board}`, (at = new THREE.Vector3()))
    // Cables and the pin meet the back edge of the roof, clear of the name.
    at.set(g.position.x, g.position.y + h, g.position.z - d / 2)
  })
  const count = Math.min(tile.pods.length, 5, Math.floor(w / 0.22))
  return (
    <group
      ref={group}
      onClick={(e) => { if (e.delta < 6) { e.stopPropagation(); travel({ boardId: rect.board, bodyId: body.id }) } }}
      onPointerOver={(e) => { e.stopPropagation(); setHovered(true) }}
      onPointerOut={() => setHovered(false)}
    >
      <mesh ref={solid} geometry={box} material={skin?.material} castShadow={!look.flat} receiveShadow>
        {!skin && <meshBasicMaterial toneMapped={false} />}
        {edges && <lineSegments geometry={edges}><lineBasicMaterial color={look.flat} toneMapped={false} /></lineSegments>}
      </mesh>
      <group ref={roof}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
          <planeGeometry args={[w * 0.94, d * 0.94]} /><meshBasicMaterial ref={lid} map={top} color={look.flat ? '#fff' : '#cfd4e2'} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        {wall && <mesh geometry={wall}><meshStandardMaterial ref={rim} roughness={0.6} /></mesh>}
        <group ref={masts} position={[w / 2 - 0.1, 0, -d / 2 + 0.08]}>
          {tile.pods.slice(0, count).map((m, i) => (
            <group key={m.id} position={[-i * 0.17, 0, 0]}>
              <mesh geometry={mast}><meshBasicMaterial color={look.flat ?? '#8f9bbd'} /></mesh>
              <mesh geometry={bulb}><meshBasicMaterial toneMapped={false} color={m.status === 'healthy' ? look.healthy : m.status === 'down' ? look.down : look.degraded} /></mesh>
            </group>
          ))}
        </group>
        {selected && <group position={[0, 0, -d / 2]}><Pin look={look} /></group>}
        {hovered && !selected && (
          <Html position={[0, 0.7, -d / 2]} center portal={labels} zIndexRange={[30, 30]} className="label-anchor">
            <span className="tip" data-status={body.status}><b>{body.name}</b><small>{body.status === 'healthy' && tile.pods.length ? `${bytes(tile.bytes)}, ${cores(tile.pods.reduce((n, m) => n + (m.cpuCores ?? 0), 0))}` : body.statusReason ?? headline(body)}</small></span>
          </Html>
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
  return <mesh ref={mesh} geometry={pin} position={[0, 0.6, 0]}>{look.flat ? <meshBasicMaterial color={look.cable} /> : <meshStandardMaterial color={look.cable} emissive={look.cable} emissiveIntensity={0.7} flatShading />}</mesh>
}

function Clock() {
  useFrame(({ clock }) => { if (!reducedMotion()) clockUniform.value = clock.elapsedTime })
  return null
}

/** From the selected block to what it needs, with traffic running along it. */
function Cable({ from, to, look, packets: n }: { from: string; to: string; look: Look; packets: number }) {
  const packets = useRef<THREE.InstancedMesh>(null)
    const line = useMemo(() => new THREE.Line(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(41 * 3), 3)),
    new THREE.LineBasicMaterial({ color: look.cable, toneMapped: false, transparent: true, opacity: 0.8 }),
  ), [look.cable])
  useEffect(() => () => { line.geometry.dispose(); line.material.dispose() }, [line])
  const curve = useMemo(() => new THREE.CubicBezierCurve3(), [])
  useFrame(({ clock }) => {
    const a = tileKey.get(from), b = tileKey.get(to)
    line.visible = !!a && !!b
    if (packets.current) packets.current.visible = line.visible
    if (!a || !b) return
    const rise = 2 + a.distanceTo(b) * 0.22
    curve.v0.copy(a); curve.v3.copy(b)
    curve.v1.copy(a).setY(a.y + rise); curve.v2.copy(b).setY(b.y + rise)
    const p = line.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i <= 40; i++) { curve.getPoint(i / 40, dummy.position); p.setXYZ(i, dummy.position.x, dummy.position.y, dummy.position.z) }
    p.needsUpdate = true
    for (let i = 0; i < n; i++) {
      curve.getPoint(((reducedMotion() ? 0 : clock.elapsedTime * 0.28) + i / n + (hash(to) % 100) / 100) % 1, dummy.position)
      dummy.updateMatrix()
      packets.current?.setMatrixAt(i, dummy.matrix)
    }
    if (packets.current) packets.current.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <primitive object={line} frustumCulled={false} />
      <instancedMesh key={n} ref={packets} args={[undefined, undefined, n]} frustumCulled={false}><boxGeometry args={[0.15, 0.15, 0.15]} /><meshBasicMaterial color={look.cable} toneMapped={false} /></instancedMesh>
    </>
  )
}

/** Dependencies of the selected body, and its copies on other nodes. */
function Cables({ look }: { look: Look }) {
  const { boardId, bodyId } = useStore((s) => s.focus)
  const links = useStore((s) => s.universe!.links)
  const homes = useStore((s) => s.view.homes)
  if (!bodyId || !boardId) return null
  const from = `${bodyId}@${boardId}`
  const ends = new Set((homes.get(bodyId) ?? []).filter((b) => b !== boardId).map((b) => `${bodyId}@${b}`))
  for (const l of links) {
    if (l.kind === 'runs-on') continue
    const other = l.from === bodyId ? l.to : l.to === bodyId ? l.from : undefined
    const home = other && homes.get(other)
    if (home) ends.add(`${other}@${home.includes(boardId) ? boardId : home[0]}`)
  }
  return [...ends].slice(0, 40).map((to) => <Cable key={to} from={from} to={to} look={look} packets={ends.size > 8 ? 2 : 5} />)
}

export function Scene({ theme, look }: { theme: ThemeScene; look: Look }) {
  const layout = useStore((s) => s.layout)
  const view = useStore((s) => s.view)
  const [ready, setReady] = useState(false)
  const home = useCallback((el: HTMLDivElement | null) => { if (el) { labels.current = el; setReady(true) } }, [])
  if (!layout) return null
  const { bounds } = layout
  const shade = Math.max(bounds.w, bounds.d) * 0.62
  return (
    <>
      {ready && (
        <Canvas className="canvas" shadows={{ type: THREE.PCFShadowMap }} dpr={[1, 2]} camera={{ fov: FOV, near: 1, far: 600 }} gl={{ antialias: !!look.flat, powerPreference: 'high-performance' }} aria-hidden="true" onPointerMissed={() => useStore.getState().travel({})}>
          <color attach="background" args={[look.background]} />
          <Power />
          <Clock />
          <CameraRig layout={layout} />
          {look.light > 0 && (
            <>
              <hemisphereLight args={['#8fb0ff', '#2b2547', 1.5]} />
              <directionalLight
                key={`${bounds.w}/${bounds.d}`} castShadow intensity={look.light} color="#c9dcff" position={[bounds.x - 26, 46, bounds.z - 14]}
                shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.04}
                shadow-camera-left={-shade} shadow-camera-right={shade} shadow-camera-top={shade} shadow-camera-bottom={-shade} shadow-camera-far={140}
              >
                <object3D attach="target" position={[26, -46, 14]} />
              </directionalLight>
            </>
          )}
          <theme.Backdrop bounds={bounds} />
          {layout.chassis && view.host && <HostIsland rect={layout.chassis} host={view.host} look={look} />}
          {view.boards.map((b) => {
            const rect = layout.boards.get(b.id)
            return rect && <BoardNode key={b.id} board={b} rect={rect} overhead={layout.overhead.get(b.id)} free={layout.free.get(b.id)} look={look} />
          })}
          {view.boards.flatMap((b) => b.tiles.map((t) => {
            const rect = layout.tiles.get(t.key)
            return rect && <Building key={t.key} tile={t} rect={rect} look={look} dead={b.machine?.status === 'down'} />
          }))}
          <Cables look={look} />
          <theme.Effects />
        </Canvas>
      )}
      <div ref={home} className="labels" />
    </>
  )
}
