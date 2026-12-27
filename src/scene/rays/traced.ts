import * as THREE from 'three'
import { FloatVertexAttributeTexture, MeshBVH, MeshBVHUniformStruct, SAH } from 'three-mesh-bvh'
import type { Facade } from '../world.ts'

/** What a surface is made of. The numbers are read in GLSL, see glsl.ts. */
const PLAIN = 0, WALLS = 1, BARE = 2, WATER = 3
const TEXELS = 5
/** Smaller moves are the end of an easing, and nobody sees them. */
const STILL = 1e-3

type Solid = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial | THREE.MeshBasicMaterial>
/** A mesh whose waves are made by its shader says so in `userData.water`, and gives their shape when asked. */
export interface Water { material: THREE.ShaderMaterial; shape(): THREE.BufferGeometry }
interface Item { mesh: Solid; geometry: THREE.BufferGeometry; copies: number; start: number; at: Float32Array; kind: number }

const world = new THREE.Matrix4(), one = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Vector3()
const isSolid = (m: THREE.Material | THREE.Material[]): m is Solid['material'] =>
  !Array.isArray(m) && !m.transparent && (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshBasicMaterial)

/**
 * The scene as rays see it: one heap of triangles in a tree of boxes, and what each is made of. The sharp picture keeps
 * the heap up to date from frame to frame; a photo takes one of its own, with everything in it that moves, and the sea.
 */
export class Traced {
  readonly photo: boolean
  /** Shared by every shader that casts rays. */
  readonly uniforms = {
    uBvh: { value: new MeshBVHUniformStruct() }, uPaint: { value: new FloatVertexAttributeTexture() }, uStuff: { value: new THREE.DataTexture() },
    uReady: { value: 0 }, uOpen: { value: 7 }, uLift: { value: 0.012 }, uLamps: { value: new THREE.DataTexture() }, uLampCount: { value: 0 },
    /** Without a lamp, as draughtsmen have it: from the upper left. */ uSunDir: { value: new THREE.Vector3(-1, 1.6, -0.9).normalize() }, uSun: { value: new THREE.Color(0) }, uAbove: { value: new THREE.Color(0) }, uBelow: { value: new THREE.Color(0) },
  }
  /** Counts the changes of shape. */
  version = 0
  private items: Item[] = []
  private bvh?: MeshBVH
  private refits = 0

  /** Ink on paper has no light in it, but throws shadows all the same. */
  readonly flat: boolean
  constructor(photo = false, flat = false) { this.photo = photo; this.flat = flat }

  /** It has a shader of its own, and may be absent. */
  sea?: THREE.Mesh
  get meshes(): Solid[] { return this.items.flatMap((i) => (i.kind === WATER ? [] : [i.mesh])) }

  /** Looks at the scene again. Cheap while nothing moves. */
  update(scene: THREE.Object3D) {
    scene.updateMatrixWorld()
    this.sea = undefined
    const found: { mesh: Solid; kind: number }[] = [], lamps: THREE.InstancedMesh[] = []
    scene.traverseVisible((o) => {
      const u = this.uniforms
      if (o instanceof THREE.DirectionalLight) {
        u.uSunDir.value.setFromMatrixPosition(o.matrixWorld).sub(p.setFromMatrixPosition(o.target.matrixWorld)).normalize()
        u.uSun.value.copy(o.color).multiplyScalar(o.intensity)
      } else if (o instanceof THREE.HemisphereLight) {
        u.uAbove.value.copy(o.color).multiplyScalar(o.intensity)
        u.uBelow.value.copy(o.groundColor).multiplyScalar(o.intensity)
      }
      if (!(o instanceof THREE.Mesh)) return
      if (o.userData.lamp) lamps.push(o as THREE.InstancedMesh)
      // On screen the water is drawn as ever, and only casts rays. A photo needs it as a shape.
      if (o.userData.water) { this.sea = o; if (this.photo) found.push({ mesh: o as Solid, kind: WATER }); return }
      if (!isSolid(o.material) || (!this.photo && (o.userData.moves || (!this.flat && o.material instanceof THREE.MeshBasicMaterial)))) return
      found.push({ mesh: o as Solid, kind: o.material.userData.facade ? WALLS : o.material instanceof THREE.MeshBasicMaterial ? BARE : PLAIN })
    })
    const same = found.length === this.items.length && found.every(({ mesh }, i) => { const it = this.items[i]; return it.mesh === mesh && it.geometry === mesh.geometry && it.copies === copiesOf(mesh) })
    if (!same) this.build(found)
    else {
      const moved = this.items.filter((it) => this.write(it))
      if (moved.length && this.bvh) {
        this.bvh.refit()
        this.refits++
        this.upload()
      } else if (this.refits) {
        // Boxes that followed what moved overlap. Once it has landed, sort them anew.
        this.refits = 0
        this.sort()
      }
    }
    this.describe()
    if (this.photo) this.light(lamps)
  }

  private build(found: { mesh: Solid; kind: number }[]) {
    let start = 0, corners = 0
    this.items = found.map(({ mesh, kind }) => {
      const copies = copiesOf(mesh), geometry = kind === WATER ? (mesh.userData.water as Water).shape() : mesh.geometry, item = { mesh, geometry, copies, start, kind, at: new Float32Array(copies * 16).fill(NaN) }
      start += copies * geometry.getAttribute('position').count
      corners += copies * (geometry.index?.count ?? geometry.getAttribute('position').count)
      return item
    })
    this.uniforms.uReady.value = 0
    this.bvh = undefined
    if (!corners) return
    const g = new THREE.BufferGeometry(), index = new Uint32Array(corners), paint = new Float32Array(start * 4)
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(start * 3), 3))
    let to = 0
    this.items.forEach((it, row) => {
      const n = it.geometry.getAttribute('position').count, { index: from } = it.geometry
      const color = it.mesh.material.vertexColors ? it.geometry.getAttribute('color') : undefined
      for (let c = 0; c < it.copies; c++) {
        const base = it.start + c * n
        for (let i = 0; i < (from?.count ?? n); i++) index[to++] = base + (from ? from.getX(i) : i)
        for (let i = 0; i < n; i++) paint.set([color ? color.getX(i) : 1, color ? color.getY(i) : 1, color ? color.getZ(i) : 1, row], (base + i) * 4)
      }
    })
    g.setIndex(new THREE.BufferAttribute(index, 1))
    this.geometry = g
    for (const it of this.items) this.write(it)
    this.uniforms.uPaint.value.updateFrom(new THREE.BufferAttribute(paint, 4))
    this.sort()
  }
  private geometry = new THREE.BufferGeometry()

  private sort() {
    this.bvh = new MeshBVH(this.geometry, { strategy: SAH, maxDepth: 30 })
    this.upload()
  }
  private upload() {
    this.uniforms.uBvh.value.updateFrom(this.bvh!)
    this.uniforms.uReady.value = 1
    this.version++
  }

  /** Puts a mesh where it is now. False when it was there already. */
  private write(it: Item) {
    const { mesh, geometry, copies, at } = it, from = geometry.getAttribute('position'), to = this.geometry.getAttribute('position') as THREE.BufferAttribute
    let moved = false
    for (let c = 0; c < copies; c++) {
      world.copy(mesh.matrixWorld)
      if (mesh instanceof THREE.InstancedMesh) { mesh.getMatrixAt(c, one); world.multiply(one) }
      const e = world.elements, old = c * 16
      let here = true
      // Not `>`: what was never written is NaN.
      for (let i = 0; i < 16 && here; i++) here = Math.abs(e[i] - at[old + i]) <= STILL
      if (here) continue
      moved = true
      at.set(e, old)
      for (let i = 0; i < from.count; i++) { p.fromBufferAttribute(from, i).applyMatrix4(world); to.setXYZ(it.start + c * from.count + i, p.x, p.y, p.z) }
    }
    return moved
  }

  /** Colours and lights change without any shape changing. */
  private describe() {
    const map = this.uniforms.uStuff.value, rows = Math.max(1, this.items.length), size = rows * TEXELS * 4
    if ((map.image.data as Float32Array | null)?.length !== size) {
      map.dispose()
      map.image = { data: new Float32Array(size), width: TEXELS, height: rows }
      map.type = THREE.FloatType
      map.minFilter = map.magFilter = THREE.NearestFilter
    }
    const data = map.image.data as unknown as Float32Array
    this.items.forEach(({ mesh, kind }, row) => {
      const m = mesh.material, o = row * TEXELS * 4, set = (texel: number, c: THREE.Color, w: number, k = 1) => { const i = o + texel * 4; data[i] = c.r * k; data[i + 1] = c.g * k; data[i + 2] = c.b * k; data[i + 3] = w }
      if (kind === WATER) { data[o + 3] = kind; return }
      set(0, m.color, kind)
      if (m instanceof THREE.MeshStandardMaterial) set(1, m.emissive, 0, m.emissiveIntensity)
      const f = m.userData.facade as Facade | undefined
      if (!f) return
      set(1, f.uLight.value, f.uTime.value)
      set(2, f.uRoof.value, f.uSeed.value)
      data.set([f.uBusy.value, f.uPower.value, f.uHeight.value, 0], o + 12)
      q.setFromMatrixPosition(mesh.matrixWorld)
      data.set([q.x, q.y, q.z, 0], o + 16)
    })
    map.needsUpdate = true
  }

  private light(lamps: THREE.InstancedMesh[]) {
    const out: number[] = []
    for (const m of lamps) {
      const { uPower, uColor } = (m.userData.lamp as THREE.ShaderMaterial).uniforms, c = uColor.value as THREE.Color, k = uPower.value as number
      if (k > 0.01) for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, one); p.set(0, 0.48, 0).applyMatrix4(one).applyMatrix4(m.matrixWorld); out.push(p.x, p.y, p.z, 0, c.r * k, c.g * k, c.b * k, 0) }
    }
    const map = this.uniforms.uLamps.value
    this.uniforms.uLampCount.value = out.length / 8
    map.dispose()
    map.image = { data: out.length ? new Float32Array(out) : new Float32Array(8), width: 2, height: Math.max(1, out.length / 8) }
    map.type = THREE.FloatType
    map.minFilter = map.magFilter = THREE.NearestFilter
    map.needsUpdate = true
  }

  /** The nearest surface along a ray. For tests: the pictures ask the same of the tree in GLSL. */
  cast(from: THREE.Vector3, to: THREE.Vector3) {
    const hit = this.bvh?.raycastFirst(new THREE.Ray(from, to.clone().normalize()), THREE.DoubleSide)
    const a = hit?.face?.a
    return hit && a !== undefined ? { distance: hit.distance, mesh: this.items.findLast((it) => it.start <= a)!.mesh } : undefined
  }

  dispose() {
    const u = this.uniforms
    u.uBvh.value.dispose(); u.uPaint.value.dispose(); u.uStuff.value.dispose(); u.uLamps.value.dispose()
    u.uReady.value = 0
    this.items = []
    this.bvh = this.sea = undefined
  }
}
const copiesOf = (m: THREE.Mesh) => (m instanceof THREE.InstancedMesh ? m.count : 1)
