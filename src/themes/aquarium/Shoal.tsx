import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Board, Tile } from '../../../shared/rules/arrange.ts'
import { aside, bytes, needsAttention, percent } from '../../../shared/rules/format.ts'
import { sharesOn } from '../../../shared/rules/gpu.ts'
import { coresOf } from '../../../shared/rules/pulse.ts'
import { hash } from '../../../shared/rules/random.ts'
import { panelSize } from '../../core/layout.ts'
import { reducedMotion, relatedTo, roomLeft, useStore } from '../../core/store.ts'
import { anchors, Label, slack, useWide } from '../../scene/shared.tsx'
import { Model } from '../../scene/swap.tsx'
import { BodyPicture } from '../../ui/Icon.tsx'
import { glowTexture } from '../planets/materials.ts'
import { hot, point, setPlated, useHot } from './Animals.tsx'
import { placeAt, TIP, type Slot, type Species, type Spot } from './bay.ts'
import { shapeOf } from './animals.ts'
import { buoy, submarine } from './props.ts'
import { ringMaterial, skin } from './water.ts'
import { additive, air, AMBER, bubble, CORAL, ease, gathered, LIME, aimed, nothing, places, RED, rooms, rocky, turned, useDispose } from './shared.ts'

const ball = new THREE.IcosahedronGeometry(1, 2), dummy = new THREE.Object3D(), ring = new THREE.PlaneGeometry(2.7, 2.7), a = new THREE.Vector3(), b = new THREE.Vector3()

/** The leader breathes: more, and faster, the harder the CPU works. */
function Bubbles({ busy, seed }: { busy: number; seed: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null), risen = useRef(0), n = 4 + Math.round(busy * 18)
  useFrame((_, dt) => {
    if (!mesh.current) return
    if (!reducedMotion()) risen.current += Math.min(dt, 0.1) * (0.06 + busy * 0.26)
    for (let i = 0; i < n; i++) {
      const p = (risen.current + ((i * 0.618) % 1)) % 1, w = 0.05 + p * 0.16
      dummy.position.set(0.42 + Math.sin(p * 11 + i * 2.4) * w, 0.12 + p * 1.7, 0.1 + Math.cos(p * 9 + i * 2.4) * w)
      dummy.scale.setScalar((0.012 + ((i * 7 + seed) % 5) * 0.006 + p * 0.016) * Math.min(1, (1 - p) * 5)); dummy.updateMatrix(); mesh.current.setMatrixAt(i, dummy.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh key={n} ref={mesh} args={[bubble, air, n]} frustumCulled={false} raycast={nothing} />
}

/** On a machine with a GPU the leader has light organs, as the fish of the deep have. They burn as the GPU works. */
function Glow({ heat, size }: { heat: number; size: number }) {
  const all = useRef<THREE.Group>(null), now = useRef(0)
  useFrame(({ clock }, dt) => { now.current += (heat - now.current) * Math.min(1, dt * 0.8); const h = THREE.MathUtils.smoothstep(now.current, 0.02, 0.7), t = reducedMotion() ? 0 : clock.elapsedTime; all.current?.children.forEach((s, i) => { (s as THREE.Sprite).material.opacity = 0.18 + h * (0.6 + 0.25 * Math.sin(t * (2 + h * 5) - i * 1.1)); s.scale.setScalar((0.1 + h * 0.22) * size) }) })
  return <group ref={all}>{[0.3, 0.17, 0.04, -0.09, -0.22].map((z) => <sprite key={z} position={[0, -0.09 * size, z * size]} raycast={nothing}><spriteMaterial map={glowTexture()} color="#58f0ff" {...additive} depthTest={false} /></sprite>)}</group>
}
/** A pearl for every graphics card. The small ones round it are the shares, and those that are taken shine. */
const Pearls = ({ cards, shares, taken }: { cards: number; shares: number; taken: number }) => <>{Array.from({ length: Math.min(4, cards) }, (_, i) => {
  const t = 1.05 + i * 0.4, n = Math.min(16, shares)
  return <group key={i} position={[Math.cos(t) * 1.36, 0, Math.sin(t) * 1.36]} scale={0.3}>
    <mesh raycast={nothing}><icosahedronGeometry args={[0.26, 1]} /><meshStandardMaterial flatShading color="#fff6ff" emissive="#c9b6ff" emissiveIntensity={0.35} roughness={0.15} /></mesh>
    {Array.from({ length: n }, (_, k) => { const u = (k / n) * Math.PI * 2, on = k + i * shares < taken; return <mesh key={k} position={[Math.sin(u) * 0.5, 0, Math.cos(u) * 0.5]} raycast={nothing}><octahedronGeometry args={[Math.min(0.1, 0.9 / shares), 0]} /><meshStandardMaterial flatShading color={on ? '#d9f6ff' : '#3a4452'} emissive={on ? '#8fe4ff' : '#000'} emissiveIntensity={on ? 1.6 : 0} /></mesh> })}
  </group>
})}</>

/** Places that nobody has taken: clear bubbles that swim along. */
function Free({ slots, board }: { slots: Slot[]; board: string }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  useFrame(() => { slots.forEach((s, i) => { const p = placeAt(s, turned.get(board) ?? 0, 0); dummy.position.set(p.x, p.y, p.z); dummy.scale.setScalar(0.125); dummy.updateMatrix(); mesh.current?.setMatrixAt(i, dummy.matrix) }); if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true })
  return <instancedMesh key={slots.length} ref={mesh} args={[ball, air, slots.length]} frustumCulled={false} raycast={nothing} />
}

/** The animal in the middle: the machine itself. When it stops, it goes to the bottom. */
function Leader({ species, dead, busy, spot, ground, pointedAt, gpu, away }: { ground: (s: Spot) => number;  species: Species; dead: boolean; busy: number; spot: Spot; pointedAt: boolean; gpu?: number; away: boolean }) {
  const { material, uniforms } = useMemo(skin, []), all = useRef<THREE.Group>(null), sunk = useRef(0), size = species === 'manta' ? 0.95 : 1.12
  useDispose(material)
  useFrame(({ clock }, dt) => {
    const t = reducedMotion() ? 0 : clock.elapsedTime
    if (!all.current) return
    sunk.current += (Number(dead) - sunk.current) * ease(0.9, dt)
    const d = sunk.current, drop = (spot.y - ground(spot) - 0.8) / spot.r
    all.current.position.set(Math.sin(t * 0.23) * 0.05 * (1 - d), Math.sin(t * 0.5) * 0.04 * (1 - d) - drop * d, 0)
    all.current.rotation.set((spot.pitch ?? 0) * (1 - d) + 0.04 * Math.sin(t * 0.4), (spot.yaw ?? 0) + Math.sin(t * 0.5) * 0.05 * (1 - d), d * 2.6 + Math.sin(t * 0.31) * 0.06, 'YXZ')
    if (!dead && !reducedMotion()) uniforms.uPhase.value += Math.min(dt, 0.1) * (1.1 + busy * 5)
    material.color.set(dead ? '#55666a' : '#e2f1f2'); material.emissive.setScalar(pointedAt ? 0.4 : 0.16); uniforms.uDim.value += ((away ? 0.45 : 0) - uniforms.uDim.value) * ease(5, dt)
  })
  return <group ref={all}><mesh geometry={shapeOf(species)} material={material} scale={size} raycast={nothing} />{gpu !== undefined && !dead && <Glow heat={gpu} size={size} />}</group>
}

/** Small fish that keep close to the leader: one for each agent that every node carries. */
function Pilots({ count, load }: { count: number; load: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null), n = Math.min(12, count)
  useFrame(({ clock }) => { const t = reducedMotion() ? 0 : clock.elapsedTime; for (let i = 0; i < n; i++) { dummy.position.set(-0.3 + (i % 6) * 0.11 + Math.sin(t * (0.6 + load) + i) * 0.015, -0.27 - Math.floor(i / 6) * 0.07 - (i % 2) * 0.03, 0.1); dummy.rotation.set(0, 1.35, 0); dummy.scale.set(0.012, 0.018, 0.045); dummy.updateMatrix(); mesh.current?.setMatrixAt(i, dummy.matrix) } dummy.rotation.set(0, 0, 0); if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true })
  return n ? <instancedMesh key={n} ref={mesh} args={[undefined, undefined, n]} frustumCulled={false} raycast={nothing}><octahedronGeometry args={[1, 0]} /><meshStandardMaterial color="#dff2ee" flatShading /></instancedMesh> : null
}

/** Closed to new apps by order of somebody: buoys on a chain, all the way round. */
function Closed() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  useFrame(({ clock }) => { const t = reducedMotion() ? 0 : clock.elapsedTime; for (let i = 0; i < 12; i++) { const q = (i / 12) * Math.PI * 2; dummy.position.set(Math.cos(q) * 1.4, Math.sin(t + i * 0.9) * 0.02, Math.sin(q) * 1.4); dummy.scale.setScalar(1); dummy.updateMatrix(); mesh.current?.setMatrixAt(i, dummy.matrix) } if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true })
  return <><instancedMesh ref={mesh} args={[buoy(), rocky, 12]} frustumCulled={false} raycast={nothing} /><mesh rotation={[Math.PI / 2, 0, 0]} raycast={nothing}><torusGeometry args={[1.4, 0.008, 3, 36]} /><meshBasicMaterial color="#ffb3a0" /></mesh></>
}

const PLAIN = { theme: rocky }
/** An update waits for an app here: one boat circles, however many there are. */
function Waiting() {
  const all = useRef<THREE.Group>(null)
  useFrame(({ clock }) => { const t = reducedMotion() ? 1 : clock.elapsedTime * 0.14; all.current?.position.set(Math.cos(t) * 1.55, 0.95 + Math.sin(t * 5) * 0.04, Math.sin(t) * 1.55); if (all.current) all.current.rotation.y = -t })
  return <group ref={all}><Model name="delivery" skins={PLAIN} scale={0.3}><mesh geometry={submarine()} material={rocky} raycast={nothing} /></Model><sprite position={[0, 0, 0.24]} scale={0.3} raycast={nothing}><spriteMaterial map={glowTexture()} color="#fff0b0" opacity={0.8} {...additive} /></sprite></group>
}

/** Small cleaners go to and fro between the chosen app and those of its shoal that it needs, or that need it: the harder both work, the faster. */
function Cleaners({ board, chosen }: { board: Board; chosen: string }) {
  const links = useStore((s) => s.universe!.links), names = board.tiles.map((t) => t.body.id).join(), mesh = useRef<THREE.InstancedMesh>(null), way = useRef<number[]>([])
  const pairs = useMemo(() => { const at = new Map(board.tiles.map((t) => [t.body.id, t.body])), seen = new Set<string>(); return links.flatMap((l) => { const p = at.get(l.from), q = at.get(l.to), id = [l.from, l.to].sort().join(); if (l.kind === 'runs-on' || (l.from !== chosen && l.to !== chosen) || !p || !q || p === q || seen.has(id)) return []; seen.add(id); return [{ from: p.id, to: q.id, pace: 0.14 + Math.min(0.6, coresOf(p) + coresOf(q)) }] }).slice(0, 12) }, [links, names, chosen]) // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => {
    if (!mesh.current) return
    pairs.forEach(({ from, to, pace }, i) => {
      const p = anchors.get(`${from}@${board.id}`), q = anchors.get(`${to}@${board.id}`)
      way.current[i] = (way.current[i] ?? i * 0.37) + (reducedMotion() ? 0 : Math.min(dt, 0.1) * pace)
      for (let k = 0; k < 3; k++) {
        const w = (way.current[i] + k * 0.055) % 2, u = w < 1 ? w : 2 - w
        if (p && q) { a.lerpVectors(p, q, u); a.y += Math.sin(u * Math.PI) * 0.5; b.copy(w < 1 ? q : p); dummy.position.copy(a); dummy.lookAt(b); dummy.scale.set(0.05, 0.07, 0.17) } else dummy.scale.setScalar(1e-5)
        dummy.updateMatrix(); mesh.current!.setMatrixAt(i * 3 + k, dummy.matrix)
      }
    })
    dummy.rotation.set(0, 0, 0)
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return pairs.length ? <instancedMesh key={pairs.length} ref={mesh} args={[undefined, undefined, pairs.length * 3]} frustumCulled={false} raycast={nothing}><octahedronGeometry args={[1, 0]} /><meshStandardMaterial color="#4fd0ff" emissive="#1c8fff" emissiveIntensity={0.7} flatShading /></instancedMesh> : null
}

/** From which nothing comes back: apps that would fit nowhere. */
function Whirl() {
  const material = useDispose(useMemo(() => new THREE.ShaderMaterial({ ...additive, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 } }, vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uTime;varying vec2 vU;void main(){float y=vU.y,s=.5+.5*sin(vU.x*25.13+y*14.+uTime*3.),t=.5+.5*sin(vU.x*62.8-y*20.+uTime*4.);gl_FragColor=vec4(mix(vec3(1.,.2,.08),vec3(1.,.7,.5),s*t)*(s*.5+t*.25)*smoothstep(0.,.15,y)*smoothstep(1.,.5,y)*.8,1.);
      #include <colorspace_fragment>
    }` }), []))
  useFrame(({ clock }) => { if (!reducedMotion()) material.uniforms.uTime.value = clock.elapsedTime })
  return <mesh material={material} position={[0, 0.1, 0]} raycast={nothing}><cylinderGeometry args={[1.3, 0.35, 2.1, 40, 1, true]} /></mesh>
}

export function Shoal({ board, spot, free, ground, leader, away }: { ground: (s: Spot) => number; board: Board; spot: Spot; free: Slot[]; leader?: Species; away: boolean }) {
  const { travel } = useStore.getState(), focused = useStore((s) => s.focus.boardId === board.id), wide = useWide(), clear = useStore((s) => s.phase !== 'intro'), calmly = useStore((s) => !s.impact), chosen = useStore((s) => s.focus.bodyId), over = useHot(), [pointedAt, aim] = useState(false), group = useRef<THREE.Group>(null)
  const dead = board.machine?.status === 'down', stranded = board.kind === 'stranded', bad = dead || stranded, near = focused && !wide
  const ratio = board.capacity ? Math.min(1, ((board.used ?? 0) + (board.incoming ?? 0)) / board.capacity) : undefined, attention = calmly ? board.tiles.filter((t) => needsAttention(t.body)).length : 0, busy = board.machine?.cpuRatio
  const tip = spot.still ? 0 : TIP
  // One that you look at slows its shoal down, so that it can be caught.
  const held = board.tiles.some((t) => t.key === over || (focused && t.body.id === chosen))
  const light = useDispose(useMemo(ringMaterial, [])), pace = useRef(0), gauge = useRef<THREE.Group>(null)
  useEffect(() => { places.set(board.id, { position: new THREE.Vector3(spot.x, spot.y, spot.z), scale: spot.r }); return () => { places.delete(board.id); aimed.delete(board.id) } }, [board.id, spot])
  useEffect(() => { spot.held = dead }, [spot, dead])
  useEffect(() => { if (near) aimed.delete(board.id) }, [near, board.id])
  useFrame(({ camera }, dt) => {
    // The ring is tipped towards whoever looks, from wherever that is.
    if (gauge.current && spot.roams) gauge.current.scale.setScalar(gauge.current.scale.x + (0.74 * THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(rooms.get(board.id) ?? 4, 1.2, 3), 1.2, 3, 0.62, 1) - gauge.current.scale.x) * ease(1.5, dt))
    gauge.current?.rotation.set(tip, spot.roams ? Math.atan2(camera.position.x - spot.x, camera.position.z - spot.z) : 0, 0, 'YXZ')
    gathered.set(board.id, (gathered.get(board.id) ?? 0) + (Number(focused) - (gathered.get(board.id) ?? 0)) * ease(0.9, dt))
    group.current?.position.set(spot.x, spot.y, spot.z); places.get(board.id)?.position.set(spot.x, spot.y, spot.z)
    const u = light.uniforms
    u.uRatio.value += ((dead ? 0 : ratio ?? 0) - u.uRatio.value) * ease(2.5, dt); u.uColor.value.set((ratio ?? 0) > 0.85 ? AMBER : LIME); u.uDim.value += (Number(away) * 0.6 - u.uDim.value) * ease(5, dt)
    pace.current += ((dead ? 0 : held ? 0.015 : stranded ? 0.7 : 0.07 + (busy ?? 0.1) * 0.3) - pace.current) * ease(3, dt)
    if (!reducedMotion()) turned.set(board.id, (turned.get(board.id) ?? (hash(board.id) % 628) / 100) + pace.current * Math.min(dt, 0.1))
  })
  const gpu = board.machine?.gpu, taken = useStore((s) => (gpu ? sharesOn(s.bodies.values(), board.id).reduce((n, x) => n + x.shares, 0) : 0))
  const cut = board.kind === 'node' ? board.name.lastIndexOf(' ') : -1
  return (
    <>
      <group ref={group} scale={spot.r}>
        {!near && <mesh scale={spot.roams ? 0.9 : [1.15, spot.still ? 0.4 : 0.9, 1.15]} visible={false} onClick={(e) => { if (e.delta < slack()) { e.stopPropagation(); travel({ boardId: board.id }) } }} onPointerOver={() => { aim(true); aimed.add(board.id); document.body.style.cursor = 'pointer' }} onPointerOut={() => { aim(false); aimed.delete(board.id); document.body.style.cursor = '' }}><sphereGeometry args={[1, 16, 10]} /></mesh>}
        <group ref={gauge} scale={spot.roams ? 0.74 : 1}>
          {ratio !== undefined && <mesh geometry={ring} material={light} rotation={[-Math.PI / 2, 0, 0]} raycast={nothing} />}
          {bad && <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={nothing}><ringGeometry args={[1.2, 1.23, 64]} /><meshBasicMaterial color={RED} toneMapped={false} side={THREE.DoubleSide} /></mesh>}
          {!dead && board.machine?.cordoned && <Closed />}
          {free.length > 0 && !away && <Free slots={free} board={board.id} />}
          {!dead && gpu && <Pearls {...gpu} taken={taken} />}
        </group>
        {leader && <Leader ground={ground} species={leader} dead={dead} busy={busy ?? 0} spot={spot} pointedAt={pointedAt} gpu={board.machine?.gpuRatio} away={away} />}
        {!dead && !away && busy !== undefined && <Bubbles busy={busy} seed={hash(board.id) % 5} />}
        {!dead && near && leader && <Pilots count={board.agents.length} load={busy ?? 0} />}
        {!bad && calmly && near && board.tiles.some((t) => t.body.update) && <Waiting />}
        {stranded && <Whirl />}
        {clear && <Label center position={[0, spot.still ? -0.62 : spot.roams ? -0.62 : -0.98, 0.4]} zIndexRange={[9, 0]}>
          <button className="board-label planet aq-shoal" data-board={board.id} data-away={away && !wide} tabIndex={away && !wide ? -1 : 0} data-kind={ratio === undefined ? 'group' : 'machine'} data-dead={bad} data-focus={focused} aria-label={board.name} onClick={() => travel({ boardId: board.id })}>
            {cut > 0 && <span>{board.name.slice(0, cut)}</span>}<b>{board.name.slice(cut + 1)}</b>
            <small data-high={!dead && ratio !== undefined && ratio > 0.85}>{dead ? 'stopped' : ratio !== undefined ? percent(ratio) : board.tiles.length}</small>
            {attention > 0 && <em>{attention} to look at</em>}
          </button>
        </Label>}
      </group>
      {!dead && near && chosen && <Cleaners board={board} chosen={chosen} />}
      {near && clear && <Plates board={board} spot={spot} chosen={chosen} />}
    </>
  )
}

export const PLATE = { at: 1.62, height: 46 }
/** How large a shoal in focus may be: half the width in radii, with the plates, and its radius in pixels. */
export function closeUp(width: number, height: number) {
  const free = width - panelSize(width, height).x, side = width < 760 ? 1.4 : Math.max(1.5, (0.475 * free * PLATE.at) / Math.max(120, free / 2 - 185))
  return { side, radius: Math.min((0.475 * free) / side, (0.465 * (height - 64)) / 1.25) }
}
/** Names stand still at both sides, in the order in which their animals lie, and a line leads to each. */
function Plates({ board, spot, chosen }: { board: Board; spot: Spot; chosen?: string }) {
  const { width, height } = useThree((s) => s.size), over = useHot(), universe = useStore((s) => s.universe), { travel } = useStore.getState(), moving = useStore((s) => s.moving)
  useStore(roomLeft)
  const controls = useThree((s) => s.controls) as unknown as { getTarget(v: THREE.Vector3): THREE.Vector3 } | null
  const face = useRef<THREE.Group>(null), gap = PLATE.height / closeUp(width, height).radius, room = width >= 760
  const first = (t: Tile) => Number(t.body.id === chosen) * 4 + Number(needsAttention(t.body)) * 2
  const shown = room ? board.tiles.map((tile, x) => ({ tile, x })).sort((p, q) => first(q.tile) - first(p.tile) || q.tile.bytes - p.tile.bytes).slice(0, 8).sort((p, q) => p.x - q.x) : [], half = Math.ceil(shown.length / 2)
  const list = [shown.slice(0, half), shown.slice(half)].flatMap((column, side) => column.map(({ tile }, i) => ({ tile, x: side ? PLATE.at : -PLATE.at, y: ((column.length - 1) / 2 - i) * gap + 0.12 })))
  const keys = list.map((p) => p.tile.key).join('|')
  useEffect(() => { setPlated(keys.split('|')); return () => setPlated([]) }, [keys])
  const lines = useDispose(useMemo(() => new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(14 * 12), 3)).setAttribute('color', new THREE.BufferAttribute(new Float32Array(14 * 16), 4)), [])), tint = useMemo(() => new THREE.Color(), []), shine = useRef(0)
  useFrame(({ camera }, dt) => {
    if (!face.current) return
    if (spot.roams && controls) {
      // Round what the eye follows, not round the leader, and as large on the screen from any distance: so none ends up behind the panel.
      controls.getTarget(face.current.position)
      face.current.scale.setScalar((closeUp(width, height).radius * 2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360) * camera.position.distanceTo(face.current.position)) / height)
    } else { face.current.position.set(spot.x, spot.y, spot.z); face.current.scale.setScalar(spot.r) }
    shine.current += (Number(!moving) - shine.current) * ease(moving ? 10 : 4, dt)
    face.current.quaternion.copy(camera.quaternion); face.current.updateMatrixWorld()
    const p = lines.getAttribute('position') as THREE.BufferAttribute, c = lines.getAttribute('color') as THREE.BufferAttribute
    list.forEach(({ tile, x, y }, i) => {
      const at = anchors.get(`${tile.body.id}@${board.id}`), on = tile.body.id === chosen || tile.key === hot.key, k = shine.current * (on ? 1 : 0), bend = Math.sign(x) * 1.4
      if (at) face.current!.worldToLocal(a.copy(at)); else a.set(x, y, 0)
      tint.set(on ? CORAL : '#cfeff5')
      ;[[x, y, 0], [bend, y, 0], [bend, y, 0], [a.x, a.y, a.z]].forEach(([px, py, pz], n) => { p.setXYZ(i * 4 + n, px, py, pz); c.setXYZW(i * 4 + n, tint.r, tint.g, tint.b, k) })
    })
    lines.setDrawRange(0, list.length * 4); p.needsUpdate = c.needsUpdate = true
  })
  return (
    <group ref={face} scale={spot.r}>
      <lineSegments geometry={lines} frustumCulled={false} raycast={nothing} renderOrder={5}><lineBasicMaterial vertexColors transparent depthTest={false} depthWrite={false} toneMapped={false} fog={false} /></lineSegments>
      {list.map(({ tile, x, y }, i) => { const { body } = tile; return (
        <Label key={tile.key} position={[x, y, 0]} zIndexRange={[12, 0]}>
          <button className="plate" data-away={moving} style={{ transitionDelay: moving ? '0s' : `${i * 0.035}s` }} title={body.name} data-long={body.name.length > (body.badge ? 15 : 18)} data-side={x < 0 ? 'left' : 'right'} data-on={body.id === chosen || tile.key === over} data-faint={!!chosen && body.id !== chosen && !relatedTo(universe, chosen).has(body.id)} data-status={body.status}
            onClick={() => travel({ boardId: board.id, bodyId: body.id })} onPointerEnter={() => point(tile.key)} onPointerLeave={() => point()}>
            <BodyPicture body={body}><i style={{ background: tile.color }} /></BodyPicture>
            <span>{body.name}{' '}<small>{body.status === 'down' || body.status === 'degraded' ? body.status : tile.bytes ? bytes(tile.bytes) : aside(body)}</small></span>
          </button>
        </Label>) })}
    </group>
  )
}
