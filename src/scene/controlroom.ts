import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { percent, statusLabel } from '../../shared/rules/format.ts'
import type { Body } from '../../shared/universe.ts'
import { reducedMotion } from '../core/store.ts'
import type { Hall, HeadsetLook, Places } from '../themes/types.ts'

/**
 * A control room as the sixties and seventies saw the future, round the table that projects the map. It is put together
 * from free models in tools/room, with its light painted on: no lamp has to be worked out while it is worn. What shows
 * something is added here, and is not made up: a lamp for every app, a screen for a machine, the hour of the map, and reels
 * that turn while readings come in.
 */
/** The middle of the room is the table. */
export const MIDDLE = -1.6
/** The model was made for eyes this high over the platform. */
const EYES = 1.4
/** From here down, the foot of the table is as long as it has to be. */
const FOOT = 0.4
/** How far lamps go from the middle of a board. */
const BOARD = 0.84

/** A headset that is its own computer gets fewer triangles and smaller pictures. */
const light = () => /Quest|OculusBrowser|Android|Mobile|Pico/i.test(navigator.userAgent)

export const css = (name: string, or: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || or

const plain = (more: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ toneMapped: false, fog: false, ...more })

/** Fetches one model and its pictures. Each mesh is called as its picture. */
async function fetchModel(files: Hall['files'], name: 'table' | 'room', color = '#ffffff') {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')])
  const size = light() ? '-light' : '', url = (file: string) => files[`./${file}`]
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url(`${name}${size}.glb`))
  scene.updateMatrixWorld(true)
  const found: THREE.Mesh[] = []
  scene.traverse((o) => { if (o instanceof THREE.Mesh) found.push(o) })
  return Promise.all(found.map(async (o) => {
    const picture = await new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).loadAsync(url(`${o.userData.name ?? o.name}${size}.webp`))
    const map = new THREE.Texture(picture)
    map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true
    // Packed numbers become metres here, as the foot of the table is made to measure.
    const packed = o.geometry.attributes.position, at = new Float32Array(packed.count * 3), p = new THREE.Vector3()
    for (let i = 0; i < packed.count; i++) p.fromBufferAttribute(packed, i).applyMatrix4(o.matrixWorld).toArray(at, i * 3)
    o.geometry.setAttribute('position', new THREE.BufferAttribute(at, 3))
    ;(o.material as THREE.Material).dispose()
    const mesh = new THREE.Mesh(o.geometry, plain({ map, color, side: THREE.DoubleSide }))
    // It is all round whoever wears the headset, and what it was packed in says nothing of its size.
    mesh.frustumCulled = false
    return mesh
  }))
}

/** So many places in a disc of this size, in rows, and how far apart. */
function disc(count: number, size: number) {
  for (let step = size * 0.32; ; step *= 0.96) {
    const cells: [number, number][] = [], n = Math.ceil(size / step)
    for (let r = n; r >= -n; r--) for (let c = -n; c <= n; c++) if (Math.hypot(c, r) * step < size - step * 0.35) cells.push([c * step, r * step])
    if (cells.length >= count) return { step, cells }
  }
}

/** What the room shows of the map. `live` says whether it is a reading of this moment. */
export interface Shown { bodies: ReadonlyMap<string, Body>; title: string; live: boolean; at: number }

const spot = (numbers: number[]) => new THREE.Matrix4().fromArray(numbers)

export class ControlRoom {
  /** Out of sight until its model is there. */
  readonly group = new THREE.Group()
  private room = new THREE.Group()
  private gone = false
  private lamps?: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private places?: Places
  private look: HeadsetLook
  private reels?: THREE.InstancedMesh
  private hands: THREE.Mesh[] = []
  private screens?: THREE.CanvasTexture
  private sign?: THREE.CanvasTexture
  private bodies?: ReadonlyMap<string, Body>
  private title?: string
  private turned = 0

  /** `down` is how far the platform is below the eyes. In a room of one's own there is only the table: `walls` says which. */
  constructor(down: number, walls: boolean, look: HeadsetLook = {}) {
    const { group, room } = this
    this.look = look
    group.position.z = MIDDLE
    room.position.y = -down
    room.visible = false
    group.add(room)
    void this.open(down, walls)
  }

  private async open(down: number, walls: boolean) {
    const { group, room } = this
    // Without it there are still the map and the keys.
    const hall = await (this.look.hall?.() ?? import('./room/index.ts')).then((m) => m.default as Hall, (e: unknown) => { console.warn('The control room did not load.', e) })
    if (!hall || this.gone) return
    if (walls) {
      this.furnish(hall.places)
      void this.fill(hall, 'room', (all) => { room.add(...all); room.visible = true })
    }
    void this.fill(hall, 'table', (all) => {
      const near = -EYES + FOOT
      for (const { geometry } of all) {
        const p = geometry.attributes.position
        for (let i = 0; i < p.count; i++) { const y = Math.max(0, p.getY(i)); p.setY(i, y < FOOT ? -down + (y / FOOT) * (near + down) : y - EYES) }
      }
      group.add(...all)
    })
  }

  /** What shows something of the map. */
  private furnish(places: Places) {
    const { room } = this, { reels = [], clocks = [], screens = [], sign } = places
    this.places = places
    const parts: THREE.BufferGeometry[] = [], part = (g: THREE.BufferGeometry, color: string, out: number) => {
      const c = new THREE.Color(color)
      g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => c.toArray()).flat(), 3))
      parts.push(g.translate(0, 0, out))
    }
    part(new THREE.CircleGeometry(0.2, 40), '#2b211a', 0); part(new THREE.RingGeometry(0.262, 0.28, 48), '#b9ae98', 0.004); part(new THREE.CircleGeometry(0.07, 24), '#b9ae98', 0.005)
    for (let i = 0; i < 3; i++) part(new THREE.PlaneGeometry(0.06, 0.21).translate(0, 0.165, 0).rotateZ((i / 3) * Math.PI * 2), '#a89d88', 0.004)
    this.reels = new THREE.InstancedMesh(mergeGeometries(parts), plain({ vertexColors: true }), reels.length)
    for (const p of parts) p.dispose()
    this.reels.frustumCulled = false
    this.wind()

    // Two clocks over the window: the hour of the map, and that of the world.
    for (const at of clocks.slice(0, 2)) for (const [w, h] of [[0.022, 0.15], [0.013, 0.225]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2 - 0.02, w / 10), plain({ color: '#1a1512' })), holder = new THREE.Group()
      holder.applyMatrix4(spot(at)); holder.add(m); room.add(holder)
      this.hands.push(m)
    }

    const paper = (w: number, h: number) => { const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }
    const rows = Math.ceil(screens.length / 4), glass = screens.map((at, i) => {
      // As round as the glass of the set behind it.
      const g = new THREE.PlaneGeometry(0.372, 0.282, 12, 10), p = g.attributes.position, uv = g.attributes.uv
      for (let k = 0; k < uv.count; k++) {
        p.setZ(k, -0.018 * ((p.getX(k) / 0.186) ** 2 + (p.getY(k) / 0.141) ** 2))
        uv.setXY(k, ((i % 4) + uv.getX(k)) / 4, 1 - (Math.floor(i / 4) + 1 - uv.getY(k)) / rows)
      }
      return g.applyMatrix4(spot(at))
    })
    if (glass.length) {
      this.screens = paper(1024, rows * 192)
      room.add(new THREE.Mesh(mergeGeometries(glass), plain({ map: this.screens })))
      for (const g of glass) g.dispose()
    }
    if (sign) {
      this.sign = paper(1024, 160)
      const name = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3 * (160 / 1024)), plain({ map: this.sign }))
      name.applyMatrix4(spot(sign))
      room.add(name)
    }
    room.add(this.reels)
  }

  private async fill({ files }: Hall, name: 'table' | 'room', put: (all: THREE.Mesh[]) => void) {
    const all = await fetchModel(files, name, this.look.light).catch((e: unknown) => { console.warn(`The ${name} of the control room did not load.`, e); return [] })
    if (this.gone) { for (const o of all) free(o); return }
    if (all.length) put(all)
  }

  private wind() {
    const m = new THREE.Matrix4(), turn = new THREE.Matrix4()
    this.places?.reels?.forEach((at, i) => this.reels!.setMatrixAt(i, m.fromArray(at).multiply(turn.makeRotationZ(-this.turned * (i % 2 ? 0.8 : 1) + i))))
    this.reels!.instanceMatrix.needsUpdate = true
  }

  update(dt: number, { bodies, title, live, at }: Shown) {
    if (!this.places) return
    if (live && !reducedMotion()) { this.turned += dt * 0.9; this.wind() }
    ;[at, Date.now()].forEach((t, i) => {
      const d = new Date(t), minutes = d.getHours() * 60 + d.getMinutes()
      if (!this.hands[i * 2]) return
      this.hands[i * 2].rotation.z = -(minutes / 720) * Math.PI * 2; this.hands[i * 2 + 1].rotation.z = -((minutes % 60) / 60) * Math.PI * 2
    })
    if (title !== this.title) { this.title = title; this.write(title) }
    if (bodies === this.bodies) return
    this.bodies = bodies
    const all = [...bodies.values()].sort((a, b) => a.id.localeCompare(b.id))
    this.light(all.slice(0, 400))
    this.watch(all.filter((b) => b.kind === 'node').concat(all.filter((b) => b.kind === 'vm' || b.kind === 'device')).slice(0, this.places.screens?.length ?? 0))
  }

  private write(title: string) {
    if (!this.sign) return
    const canvas = this.sign.image as HTMLCanvasElement, c = canvas.getContext('2d')!
    c.fillStyle = '#14100c'; c.fillRect(0, 0, canvas.width, canvas.height)
    c.fillStyle = '#ffb35c'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.font = `600 88px ${css('--mono', 'monospace')}`; c.letterSpacing = '14px'
    c.fillText(title.toUpperCase(), 512 + 7, 84, 940)
    this.sign.needsUpdate = true
  }

  /** The screens on the desks: how full a machine is, and how it does. */
  private watch(machines: Body[]) {
    if (!this.screens) return
    const canvas = this.screens.image as HTMLCanvasElement, c = canvas.getContext('2d')!, mono = css('--mono', 'monospace')
    c.fillStyle = '#0b0d0a'; c.fillRect(0, 0, canvas.width, canvas.height)
    c.textAlign = 'center'; c.textBaseline = 'middle'
    machines.forEach((b, i) => {
      const x = (i % 4) * 256 + 128, y = Math.floor(i / 4) * 192 + 98
      c.fillStyle = b.status === 'healthy' ? '#ffb35c' : b.status === 'down' ? '#ff5f4e' : b.status === 'degraded' ? '#ffd23f' : '#9a9284'
      c.font = `600 26px ${mono}`; c.fillText(b.name.toUpperCase(), x, y - 58, 196)
      if (b.memoryRatio === undefined) { c.font = `600 30px ${mono}`; c.fillText(statusLabel[b.status].toUpperCase(), x, y + 8, 200); return }
      c.font = `600 58px ${mono}`; c.fillText(percent(b.memoryRatio), x, y - 10)
      const full = Math.round(b.memoryRatio * 12)
      for (let k = 0; k < 12; k++) { c.globalAlpha = k < full ? 1 : 0.22; c.fillRect(x - 84 + k * 14.2, y + 26, 11, 18) }
      c.globalAlpha = 1
      c.font = `500 20px ${mono}`; c.fillText(`CPU ${percent(b.cpuRatio)}`, x, y + 66)
    })
    c.fillStyle = '#0000003d'
    for (let y = 0; y < canvas.height; y += 4) c.fillRect(0, y, canvas.width, 1.5)
    this.screens.needsUpdate = true
  }

  /** A lamp for each, spread over the boards. */
  private light(all: Body[]) {
    const boards = this.places?.boards ?? []
    if (!boards.length) return
    if (this.lamps?.count !== all.length) {
      this.lamps?.removeFromParent(); this.lamps?.dispose(); this.lamps?.geometry.dispose(); this.lamps?.material.dispose()
      this.lamps = undefined
      if (!all.length) return
      this.lamps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 0.5, 1, 16).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), all.length)
      this.lamps.frustumCulled = false
      const m = new THREE.Matrix4(), place = new THREE.Matrix4(), each = Math.ceil(all.length / boards.length), { step, cells } = disc(each, BOARD)
      for (let i = 0; i < all.length; i++) {
        const [x, y] = cells[i % each]
        m.fromArray(boards[Math.floor(i / each)]).multiply(place.makeScale(step * 0.66, step * 0.66, 0.04).setPosition(x, y, 0))
        this.lamps.setMatrixAt(i, m)
      }
      this.room.add(this.lamps)
    }
    const c = new THREE.Color(), colors = new Map<string, string>()
    all.forEach((b, i) => {
      if (!colors.has(b.status)) colors.set(b.status, css(`--${b.status}`, '#6b7280'))
      this.lamps!.setColorAt(i, c.set(colors.get(b.status)!))
    })
    this.lamps!.instanceColor!.needsUpdate = true
  }

  dispose() {
    this.gone = true
    this.lamps?.dispose(); this.reels?.dispose()
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) free(o) })
    this.group.removeFromParent()
  }
}

function free({ geometry, material }: THREE.Mesh) {
  const { map } = material as THREE.MeshBasicMaterial
  geometry.dispose(); (material as THREE.Material).dispose(); map?.dispose()
  if (map?.image instanceof ImageBitmap) map.image.close()
}
