import { CameraControls, Html } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Body } from '../../shared/universe.ts'
import type { Board, Tile } from '../core/arrange.ts'
import { bytes, headline, percent } from '../core/format.ts'
import type { Layout, Rect } from '../core/layout.ts'
import { hash } from '../core/random.ts'
import { matches, reducedMotion, useStore } from '../core/store.ts'
import type { Look, ThemeScene } from '../themes/types.ts'
import { printTop } from './labels.ts'

const FOV = 26
const ELEVATION = 1.02
const BOARD_TOP = 0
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

/** Width of the panel on the left, or height of the sheet on a phone, in pixels. */
export const panelSize = (width: number, height: number) => (width < 760 ? { x: 0, y: height * 0.44 } : { x: Math.min(430, width * 0.34), y: 0 })

function CameraRig({ layout }: { layout: Layout }) {
  const controls = useRef<CameraControls>(null)
  const { width, height } = useThree((s) => s.size)
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const boardId = useStore((s) => s.focus.boardId)
  const placed = useRef(false)
  const { bounds, boards } = layout
  const target = boardId ? boards.get(boardId) ?? bounds : bounds
  const key = [target.x, target.z, target.w, target.d].map((n) => n.toFixed(1)).join()

  useEffect(() => {
    const c = controls.current
    if (!c) return
    const panel = panelSize(width, height)
    const top = 64
    const tan = Math.tan((FOV * Math.PI) / 360), tanX = (tan * width) / height
    const freeX = (width - panel.x) / width, freeY = (height - panel.y - top) / height
    const dir = new THREE.Vector3(0, Math.sin(ELEVATION), Math.cos(ELEVATION))
    const right = new THREE.Vector3(1, 0, 0), up = new THREE.Vector3().crossVectors(dir, right)
    // The closest distance from which every corner is inside the free part of the window.
    let d = 8
    for (const sx of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) for (const y of [0, 1.6]) {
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
  return <CameraControls ref={controls} makeDefault minPolarAngle={0.1} maxPolarAngle={1.25} minAzimuthAngle={-0.9} maxAzimuthAngle={0.9} draggingSmoothTime={0.1} dollySpeed={0.6} />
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

function Chassis({ rect, host, look }: { rect: Rect; host: Body; look: Look }) {
  const group = useRef<THREE.Group>(null)
  useFrame(({ clock }) => { if (group.current) group.current.scale.x = Math.max(0.001, arrival(clock.elapsedTime, 0, 0.6)) })
  const dead = host.status === 'down'
  const inFocus = useStore((s) => !!s.focus.boardId)
  return (
    <group position={[rect.x, 0, rect.z]}>
      <group ref={group}><Slab w={rect.w} d={rect.d} h={0.7} y={-0.55} color={look.chassis} look={look} edge={dead ? look.down : look.chassisEdge} /></group>
      {!inFocus && (
        <Html position={[-rect.w / 2, -0.4, -rect.d / 2]} portal={labels} zIndexRange={[9, 0]} className="label-anchor">
          <button className="board-label chassis" onClick={() => useStore.getState().travel({ boardId: host.id })}><b>{host.name}</b><small>one physical machine</small></button>
        </Html>
      )}
    </group>
  )
}

function BoardNode({ board, rect, overhead, free, look, order }: { board: Board; rect: Rect; overhead?: Rect; free?: Rect; look: Look; order: number }) {
  const group = useRef<THREE.Group>(null)
  const { travel } = useStore.getState()
  const focused = useStore((s) => s.focus.boardId === board.id)
  const elsewhere = useStore((s) => !!s.focus.boardId && s.focus.boardId !== board.id)
  const dead = board.machine?.status === 'down'
  const stranded = board.kind === 'stranded'
  const ratio = board.capacity ? Math.min(1, ((board.used ?? 0) + (board.incoming ?? 0)) / board.capacity) : undefined
  const place = useRef(new THREE.Vector3(rect.x, 0, rect.z))
  const to = useMemo(() => new THREE.Vector3(rect.x, 0, rect.z), [rect.x, rect.z])
  useFrame(({ clock }, dt) => {
    if (!group.current) return
    const p = arrival(clock.elapsedTime, 0.25 + order * 0.07)
    place.current.lerp(to, reducedMotion() ? 1 : 1 - Math.exp(-6 * Math.min(dt, 0.1)))
    group.current.position.copy(place.current)
    group.current.position.y = (1 - p) * 16
    group.current.visible = p > 0
  })
  const edge = stranded || dead ? look.down : look.boardEdge
  return (
    <group ref={group}>
      <group
        onClick={(e) => { if (e.delta < 6) { e.stopPropagation(); travel({ boardId: board.id }) } }}
      >
        <Slab w={rect.w} d={rect.d} h={0.45} y={BOARD_TOP} color={dead ? look.dead : look.board} look={look} edge={edge} />
      </group>
      {overhead && (
        <group position={[overhead.x - rect.x, 0, overhead.z - rect.z]}>
          <Slab w={Math.max(0.05, overhead.w - 0.14)} d={overhead.d - 0.14} h={0.28} y={BOARD_TOP + 0.28} color={dead ? look.dead : look.overhead} look={look} edge={look.flat} />
          {overhead.w > 1.1 && <Printed w={overhead.w - 0.3} d={overhead.d - 0.3} text={`System and agents ${bytes(board.overhead)}`} y={0.3} color={look.flat ?? '#9fb4b2'} />}
        </group>
      )}
      {free && free.w > 0.9 && !dead && (
        <group position={[free.x - rect.x, 0, 0]}><Printed w={free.w} d={free.d - 0.4} text={`${bytes(board.capacity! - board.used! - (board.incoming ?? 0))} free`} y={0.012} color={look.free} /></group>
      )}
      {!elsewhere && (
        <Html position={[-rect.w / 2, 0, rect.d / 2 + 0.15]} portal={labels} zIndexRange={[9, 0]} className="label-anchor">
          <button className="board-label" data-dead={dead || stranded} data-focus={focused} onClick={() => travel({ boardId: board.id })}>
            <b>{board.kind === 'node' && board.name.includes(' ') ? <><span className="wide">{board.name.slice(0, board.name.lastIndexOf(' ') + 1)}</span>{board.name.slice(board.name.lastIndexOf(' ') + 1)}</> : board.name}</b>
            <small data-count={ratio === undefined}>{dead ? 'stopped' : ratio !== undefined ? <><i data-high={ratio > 0.85}><u style={{ width: percent(ratio) }} /></i>{percent(ratio)}</> : board.tiles.length}</small>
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
/** CPU as height: a quiet app is a low block, one full core is a tower. */
const heightOf = (pods: Tile['pods'], b: Body) => {
  const cpu = pods.length ? pods.reduce((n, m) => n + (m.cpuCores ?? 0), 0) : 0
  return 0.42 + Math.min(1, Math.sqrt(cpu / 0.8)) * 2.6 * Number(b.status !== 'dormant')
}

const goal = new THREE.Vector3(), tint = new THREE.Color()

function TileNode({ tile, rect, look, dead, order }: { tile: Tile; rect: Rect & { board: string }; look: Look; dead: boolean; order: number }) {
  const { body } = tile
  const group = useRef<THREE.Group>(null), solid = useRef<THREE.Mesh>(null), lid = useRef<THREE.Mesh>(null), lamps = useRef<THREE.Group>(null)
  const [hovered, setHovered] = useState(false)
  const selected = useStore((s) => s.focus.bodyId === body.id)
  const muted = useStore((s) => {
    if (s.filter) return !matches(body, s.filter)
    if (s.focus.bodyId && s.focus.boardId === rect.board) return s.focus.bodyId !== body.id
    return !!s.focus.boardId && s.focus.boardId !== rect.board
  })
  const picked = useStore((s) => !!s.filter && matches(body, s.filter))
  const { travel } = useStore.getState()
  const w = Math.max(0.2, rect.w - 0.16), d = Math.max(0.2, rect.d - 0.16)
  const color = rect.board === 'stranded' ? look.down : dead && body.status === 'down' ? look.dead : body.status === 'down' ? look.down : body.status === 'dormant' ? look.dormant : tile.color
  const geometry = useMemo(() => new RoundedBoxGeometry(w, 1, d, 2, Math.min(0.13, w / 4, d / 4)).translate(0, 0.5, 0), [w, d])
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 1, d).translate(0, 0.5, 0)), [w, d])
  const top = useMemo(() => printTop(w, d, body.name, body.icon, color), [w, d, body.name, body.icon, color])
  useEffect(() => () => { geometry.dispose(); edges.dispose() }, [geometry, edges])
  useEffect(() => () => top.dispose(), [top])
  useEffect(() => () => { tileKey.delete(`${body.id}@${rect.board}`) }, [body.id, rect.board])
  useEffect(() => { document.body.style.cursor = hovered ? 'pointer' : ''; return () => { document.body.style.cursor = '' } }, [hovered])

  const height = useRef(0.4)
  const flight = useRef({ board: rect.board, start: -10, from: new THREE.Vector3(rect.x, 0, rect.z) })
  useFrame(({ clock }, dt) => {
    const g = group.current
    if (!g || !solid.current || !lid.current) return
    const now = clock.elapsedTime, step = Math.min(dt, 0.1), f = flight.current
    const calm = reducedMotion()
    if (f.board !== rect.board) {
      f.board = rect.board
      f.from.copy(g.position)
      // One after another, as a scheduler would place them.
      f.start = calm ? -10 : now + 0.25 + (hash(tile.key) % 100) / 70
    }
    const lift = selected ? 1.3 : hovered ? 0.3 : 0
    goal.set(rect.x, lift, rect.z)
    const p = THREE.MathUtils.clamp((now - f.start) / FLIGHT, 0, 1)
    if (p < 1) {
      g.position.lerpVectors(f.from, goal, THREE.MathUtils.smootherstep(p, 0, 1))
      g.position.y += Math.sin(p * Math.PI) * (4 + f.from.distanceTo(goal) * 0.12)
    } else if (calm) g.position.copy(goal)
    else g.position.lerp(goal, 1 - Math.exp(-9 * step))

    const wanted = dead && body.status === 'down' ? 0.16 : heightOf(tile.pods, body)
    height.current = calm ? wanted : THREE.MathUtils.damp(height.current, wanted, 4, step)
    const rise = arrival(now, 0.75 + order * 0.055 + (rect.x + rect.z) % 1 * 0.5, 0.5)
    solid.current.scale.y = Math.max(0.01, height.current * rise)
    lid.current.position.y = height.current * rise + 0.012
    g.visible = rise > 0.01

    const material = solid.current.material as THREE.MeshStandardMaterial
    tint.set(color)
    if (muted) tint.lerp(faded.set(look.faded), look.flat ? 0.9 : 0.96)
    if (body.status === 'degraded' && !muted) tint.lerp(faded.set(look.degraded), calm ? 0.6 : 0.45 + Math.sin(now * 3) * 0.35)
    material.color.lerp(tint, calm ? 1 : 1 - Math.exp(-8 * step))
    if (material.emissive) {
      const glow = selected || picked ? 0.2 : hovered ? 0.16 : body.status === 'down' && !dead ? 0.5 + Math.sin(now * 5) * 0.3 : 0.05
      material.emissive.copy(material.color)
      material.emissiveIntensity = THREE.MathUtils.damp(material.emissiveIntensity, glow, 8, step)
    }
    ;(lid.current.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.damp((lid.current.material as THREE.MeshBasicMaterial).opacity, muted ? 0.08 : 1, 8, step)
    // The lamps blink with the work being done.
    lamps.current?.children.forEach((m, i) => {
      const busy = tile.pods[i]?.cpuCores ?? 0
      m.visible = !dead && (calm || Math.sin(now * (1.5 + Math.min(1, busy * 4) * 16) + i * 2 + order) > -0.75)
    })
    let at = tileKey.get(`${body.id}@${rect.board}`)
    if (!at) tileKey.set(`${body.id}@${rect.board}`, (at = new THREE.Vector3()))
    at.set(g.position.x, g.position.y + height.current, g.position.z)
  })
  const count = Math.min(tile.pods.length, 6, Math.floor(w / 0.24))
  return (
    <group
      ref={group}
      onClick={(e) => { if (e.delta < 6) { e.stopPropagation(); travel({ boardId: rect.board, bodyId: body.id }) } }}
      onPointerOver={(e) => { e.stopPropagation(); setHovered(true) }}
      onPointerOut={() => setHovered(false)}
    >
      <mesh ref={solid} geometry={geometry} castShadow receiveShadow>
        {look.flat ? <meshBasicMaterial color={color} toneMapped={false} /> : <meshStandardMaterial color={color} roughness={0.48} metalness={0.05} />}
        {look.flat && <lineSegments geometry={edges}><lineBasicMaterial color={look.flat} toneMapped={false} /></lineSegments>}
      </mesh>
      <mesh ref={lid} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w * 0.96, d * 0.96]} /><meshBasicMaterial map={top} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <group ref={lamps} position={[-w / 2 + 0.16, 0.16, d / 2 + 0.005]}>
        {tile.pods.slice(0, count).map((m, i) => (
          <mesh key={m.id} position={[i * 0.2, 0, 0]}><planeGeometry args={[0.11, 0.11]} /><meshBasicMaterial toneMapped={false} color={m.status === 'healthy' ? look.healthy : m.status === 'down' ? look.down : look.degraded} /></mesh>
        ))}
      </group>
      {hovered && !selected && (
        <Html position={[0, 3.4, -d / 2]} center portal={labels} zIndexRange={[30, 30]} className="label-anchor">
          <span className="tip" data-status={body.status}><b>{body.name}</b><small>{body.status === 'healthy' && tile.pods.length ? bytes(tile.bytes) : body.statusReason ?? headline(body)}</small></span>
        </Html>
      )}
    </group>
  )
}
const faded = new THREE.Color()

/** From the selected block to what it needs, with traffic running along it. */
function Cable({ from, to, look }: { from: string; to: string; look: Look }) {
  const packets = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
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
    for (let i = 0; i < 6; i++) {
      curve.getPoint(((reducedMotion() ? 0 : clock.elapsedTime * 0.28) + i / 6) % 1, dummy.position)
      dummy.updateMatrix()
      packets.current?.setMatrixAt(i, dummy.matrix)
    }
    if (packets.current) packets.current.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <primitive object={line} frustumCulled={false} />
      <instancedMesh ref={packets} args={[undefined, undefined, 6]} frustumCulled={false}><boxGeometry args={[0.17, 0.17, 0.17]} /><meshBasicMaterial color={look.cable} toneMapped={false} /></instancedMesh>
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
  return [...ends].slice(0, 40).map((to) => <Cable key={to} from={from} to={to} look={look} />)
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
          <CameraRig layout={layout} />
          {look.light > 0 && (
            <>
              <hemisphereLight args={['#dfeaff', '#1a2220', 0.7]} />
              <directionalLight
                key={`${bounds.w}/${bounds.d}`} castShadow intensity={look.light} color="#fff1dc" position={[bounds.x - 26, 46, bounds.z - 14]}
                shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.04}
                shadow-camera-left={-shade} shadow-camera-right={shade} shadow-camera-top={shade} shadow-camera-bottom={-shade} shadow-camera-far={140}
              >
                <object3D attach="target" position={[26, -46, 14]} />
              </directionalLight>
            </>
          )}
          <theme.Backdrop bounds={bounds} />
          {layout.chassis && view.host && <Chassis rect={layout.chassis} host={view.host} look={look} />}
          {view.boards.map((b, i) => {
            const rect = layout.boards.get(b.id)
            return rect && <BoardNode key={b.id} board={b} rect={rect} overhead={layout.overhead.get(b.id)} free={layout.free.get(b.id)} look={look} order={i} />
          })}
          {view.boards.flatMap((b, i) => b.tiles.map((t) => {
            const rect = layout.tiles.get(t.key)
            return rect && <TileNode key={t.key} tile={t} rect={rect} look={look} dead={b.machine?.status === 'down'} order={i} />
          }))}
          <Cables look={look} />
          <theme.Effects />
        </Canvas>
      )}
      <div ref={home} className="labels" />
    </>
  )
}
