import * as THREE from 'three'
import { FloatVertexAttributeTexture, MeshBVH, MeshBVHUniformStruct, SAH } from 'three-mesh-bvh'

/** What a world says about its rays, in the `userData.rays` of anything in it. */
export interface RayWorld {
  /** How far away a thing may stand and still darken a corner. */
  open: number
  /** How far off the ground a ray starts, so that it does not meet the ground. */
  lift: number
  /** Things further away than this throw no shadow. */
  far: number
  /** Light comes from the middle of the world to all sides, not from the lamp of the scene. */
  star?: boolean
  /** Smaller things are left out: they cost as much as large ones. */
  least?: number
  /** Things larger than this never move. They reach through each other, so they share one tree. */
  still?: number
}
type Solid = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
/** The tree of one shape, and where it lies among all the others. */
interface Part { bvh: MeshBVH; position: Float32Array; color: Float32Array; index: Uint32Array; bounds: Float32Array; contents: Uint32Array; ball: THREE.Sphere; root: number }
/** What a ray may meet: a thing where it is now, or all that never moves. */
interface Body { key: string; matrix: THREE.Matrix4; mesh?: Solid }
/** A shape that needs a tree. */
interface Shape { geometry: THREE.BufferGeometry; count: number }

/** More would cost every ray too much; the largest go first. */
const MOST = 128, TEXELS = 5, STUFF = 5
const one = new THREE.Matrix4(), inverse = new THREE.Matrix4(), ball = new THREE.Sphere(), at = new THREE.Vector3()
const keyOf = (g: THREE.BufferGeometry, count = g.drawRange.count) => `${g.uuid}/${count}`
/** How much of a shape is drawn from near and from afar, if that differs. Both get a tree: to make one on the way would stop the picture. */
const sizesOf = (g: THREE.BufferGeometry): number[] => (typeof g.userData.bare === 'number' ? [Infinity, g.userData.bare] : [g.drawRange.count])
/** Milliseconds without news before new shapes are taken in. Until then a thing keeps the tree it had, and one without a tree throws no shadow. */
const QUIET = 500
const data = (type: THREE.TextureDataType, format: THREE.AnyPixelFormat, inside: THREE.PixelFormatGPU) => Object.assign(new THREE.DataTexture(), { type, format, internalFormat: inside, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false })
/** New contents; a new size needs a new texture on the chip. */
function fill(t: THREE.DataTexture, a: Float32Array | Uint32Array, width: number, height: number) {
  if (t.image.width !== width || t.image.height !== height) t.dispose()
  t.image = { data: a as Float32Array<ArrayBuffer>, width, height }
  t.needsUpdate = true
}

/** All that never moves, where it stands, in its own colours. */
function together(meshes: Solid[]) {
  const position: number[] = [], color: number[] = [], index: number[] = []
  for (const { geometry: g, matrixWorld, material } of meshes) {
    const from = g.getAttribute('position'), paint = g.getAttribute('color') as THREE.BufferAttribute | undefined, base = position.length / 3, { r, g: green, b } = material.color, count = Math.min(g.index?.count ?? from.count, g.drawRange.count)
    for (let i = 0; i < from.count; i++) { at.fromBufferAttribute(from as THREE.BufferAttribute, i).applyMatrix4(matrixWorld); position.push(at.x, at.y, at.z); color.push(r * (paint?.getX(i) ?? 1), green * (paint?.getY(i) ?? 1), b * (paint?.getZ(i) ?? 1)) }
    for (let i = 0; i < count; i++) index.push(base + (g.index?.getX(i) ?? i))
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)).setAttribute('color', new THREE.Float32BufferAttribute(color, 3)).setIndex(index)
}

function partOf(g: THREE.BufferGeometry, drawn = g.drawRange.count): Part {
  const from = g.getAttribute('position'), paint = g.getAttribute('color') as THREE.BufferAttribute | undefined, count = Math.min(g.index?.count ?? from.count, drawn)
  const position = new Float32Array(from.count * 3), color = new Float32Array(from.count * 4).fill(1), index = Uint32Array.from({ length: count - (count % 3) }, (_, i) => g.index?.getX(i) ?? i)
  for (let i = 0; i < from.count; i++) { position.set([from.getX(i), from.getY(i), from.getZ(i)], i * 3); if (paint) color.set([paint.getX(i), paint.getY(i), paint.getZ(i)], i * 4) }
  const own = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(position, 3)).setIndex(new THREE.BufferAttribute(index, 1))
  const bvh = new MeshBVH(own, { strategy: SAH, maxDepth: 30 }), box = new MeshBVHUniformStruct() as unknown as { updateFrom(b: MeshBVH): void; dispose(): void; bvhBounds: THREE.DataTexture; bvhContents: THREE.DataTexture }
  box.updateFrom(bvh)
  own.computeBoundingSphere()
  const part = { bvh, position, color, index, bounds: box.bvhBounds.image.data as unknown as Float32Array, contents: box.bvhContents.image.data as unknown as Uint32Array, ball: own.boundingSphere!.clone(), root: 0 }
  box.dispose()
  return part
}

/**
 * A world in which everything turns and swims, as rays see it. Each shape has a tree of its own that is made once, and
 * each thing says where it is now: to move costs nothing but a few numbers.
 */
export class Afloat {
  readonly uniforms = {
    uBvh: { value: new MeshBVHUniformStruct() }, uPaint: { value: new FloatVertexAttributeTexture() }, uStuff: { value: data(THREE.FloatType, THREE.RGBAFormat, 'RGBA32F') }, uBodies: { value: data(THREE.FloatType, THREE.RGBAFormat, 'RGBA32F') },
    uReady: { value: 0 }, uCount: { value: 0 }, uOpen: { value: 5 }, uLift: { value: 0.012 }, uFar: { value: 1e9 }, uStar: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color(0) }, uAbove: { value: new THREE.Color(0) }, uBelow: { value: new THREE.Color(0) },
  }
  /** Counts the changes of what is there, not of where it is. */
  version = 0
  meshes: Solid[] = []
  /** Water that light lies on, though it stops no ray. */
  films: THREE.Mesh[] = []
  private parts = new Map<string, Part>()
  private was = new WeakMap<THREE.Object3D, THREE.Matrix4>()
  private seen = ''
  private bodies: Body[] = []
  /** Shapes that say when they are gone, and those that did. */
  private watched = new WeakSet<THREE.BufferGeometry>()
  private gone = new Set<string>()
  /** The tree each thing used last. */
  private last = new WeakMap<THREE.Object3D, string>()
  private wanting = ''
  private since = 0
  /** Whether now is a good moment for work that takes one. Without it everything is done at once and exactly, as for a photo. */
  private rests?: () => boolean
  constructor(rests?: () => boolean) { this.rests = rests }

  update(scene: THREE.Object3D) {
    scene.updateMatrixWorld()
    const u = this.uniforms, found: { mesh: Solid; r: number }[] = []
    let still = Infinity, least = 0.02
    this.films = []
    scene.traverseVisible((o) => {
      const world = o.userData.rays as RayWorld | undefined
      if (world) { u.uOpen.value = world.open; u.uLift.value = world.lift; u.uFar.value = world.far; u.uStar.value = Number(!!world.star); still = world.still ?? Infinity; least = world.least ?? 0.02 }
      if (o instanceof THREE.DirectionalLight) {
        u.uSunDir.value.setFromMatrixPosition(o.matrixWorld).sub(at.setFromMatrixPosition(o.target.matrixWorld)).normalize()
        u.uSun.value.copy(o.color).multiplyScalar(o.intensity)
      } else if (o instanceof THREE.HemisphereLight) {
        u.uAbove.value.copy(o.color).multiplyScalar(o.intensity)
        u.uBelow.value.copy(o.groundColor).multiplyScalar(o.intensity)
      }
      if (!(o instanceof THREE.Mesh)) return
      if (o.userData.film) { this.films.push(o); return }
      if (o instanceof THREE.InstancedMesh || !(o.material instanceof THREE.MeshStandardMaterial) || o.material.transparent || o.userData.moves) return
      const g = o.geometry as THREE.BufferGeometry
      if (!g.getAttribute('position')) return
      if (!g.boundingSphere) g.computeBoundingSphere()
      const r = g.boundingSphere!.radius * o.matrixWorld.getMaxScaleOnAxis()
      // While it grows out of nothing it is not there yet.
      if (r > least && Math.abs(o.matrixWorld.determinant()) > 1e-9) found.push({ mesh: o as Solid, r })
    })
    this.meshes = found.sort((a, b) => b.r - a.r).slice(0, MOST).map((f) => f.mesh)
    const rocks = this.meshes.filter((_, i) => found[i].r > still)
    this.bodies = this.meshes.slice(rocks.length).map((mesh) => ({ key: keyOf(mesh.geometry), matrix: mesh.matrixWorld, mesh }))
    if (rocks.length) this.bodies.unshift({ key: rocks.map((m) => `${keyOf(m.geometry)}@${m.matrixWorld.elements.slice(12, 15).map((n) => n.toFixed(2)).join()}`).join(), matrix: one })
    this.take(rocks)
    const now = this.meshes.map((m) => m.id).sort((a, b) => a - b).join()
    if (now !== this.seen) { this.seen = now; this.version++ }
    this.place()
  }

  /** Sees to it that everything has a tree, now or soon. */
  private take(rocks: Solid[]) {
    const wanted = new Map<string, Shape | undefined>()
    for (const { key, mesh } of this.bodies) {
      wanted.set(key, mesh && { geometry: mesh.geometry, count: mesh.geometry.drawRange.count })
      if (mesh && this.rests) for (const count of sizesOf(mesh.geometry)) wanted.set(keyOf(mesh.geometry, count), { geometry: mesh.geometry, count })
    }
    const missing = [...wanted.keys()].filter((k) => !this.parts.has(k)), news = missing.join()
    if (news !== this.wanting) { this.wanting = news; this.since = performance.now() }
    if (missing.length) {
      const first = !this.parts.size, calm = performance.now() - this.since > QUIET && !!this.rests?.()
      if (!this.rests || first) { for (const k of missing) this.parts.set(k, this.make(wanted.get(k), rocks)); this.gather(wanted) }
      // One in a picture, and all of them to the chip together.
      else if (calm) {
        const next = missing.find((k) => !this.made.has(k))
        if (next) this.made.set(next, this.make(wanted.get(next), rocks))
        else { for (const k of missing) this.parts.set(k, this.made.get(k)!); this.made.clear(); this.gather(wanted) }
      }
    }
    if (this.rests) this.bodies = this.bodies.flatMap((b) => {
      if (this.parts.has(b.key)) { if (b.mesh) this.last.set(b.mesh, b.key); return [b] }
      const old = b.mesh && this.last.get(b.mesh)
      return old && this.parts.has(old) ? [{ ...b, key: old }] : []
    })
  }
  /** Trees that are not on the chip yet. */
  private made = new Map<string, Part>()
  private make(shape: Shape | undefined, rocks: Solid[]) { return shape ? partOf(shape.geometry, shape.count) : partOf(together(rocks)) }

  /** All trees behind each other in the same textures. What is out of sight just now comes back, so its tree stays until its shape is gone. */
  private gather(wanted: Map<string, Shape | undefined>) {
    for (const shape of wanted.values()) if (shape && !this.watched.has(shape.geometry)) {
      this.watched.add(shape.geometry)
      shape.geometry.addEventListener('dispose', () => { this.gone.add(shape.geometry.uuid) })
    }
    for (const k of this.parts.keys()) if (!wanted.has(k) && (!this.rests || k.includes('@') || this.gone.has(k.slice(0, k.indexOf('/'))))) this.parts.delete(k)
    this.gone.clear()
    const parts = [...this.parts.values()], sum = (n: (p: Part) => number) => parts.reduce((all, p) => all + n(p), 0)
    const nodes = sum((p) => p.contents.length / 2), corners = sum((p) => p.position.length / 3), wide = 2048, high = (texels: number) => Math.max(1, Math.ceil(texels / wide))
    const bounds = new Float32Array(high(nodes * 2) * wide * 4), contents = new Uint32Array(high(nodes) * wide * 2), position = new Float32Array(corners * 3), color = new Float32Array(corners * 4), index = new Uint32Array(sum((p) => p.index.length))
    let node = 0, corner = 0, entry = 0
    for (const p of parts) {
      p.root = node
      // Both are padded to squares, and not to the same.
      bounds.set(p.bounds.subarray(0, p.contents.length * 4), node * 8); position.set(p.position, corner * 3); color.set(p.color, corner * 4)
      for (let i = 0; i < p.contents.length; i += 2) {
        const what = p.contents[i]
        contents[node * 2 + i] = what
        // A leaf points at its triangles, a fork at its other half.
        contents[node * 2 + i + 1] = p.contents[i + 1] + (what >>> 16 ? entry / 3 : node)
      }
      for (let i = 0; i < p.index.length; i++) index[entry + i] = p.index[i] + corner
      node += p.contents.length / 2; corner += p.position.length / 3; entry += p.index.length
    }
    const u = this.uniforms, tree = u.uBvh.value as unknown as { position: FloatVertexAttributeTexture; index: { updateFrom(a: THREE.BufferAttribute): void }; bvhBounds: THREE.DataTexture; bvhContents: THREE.DataTexture }
    tree.position.updateFrom(new THREE.BufferAttribute(position, 3))
    tree.index.updateFrom(new THREE.BufferAttribute(index, 1))
    Object.assign(tree.bvhBounds, { type: THREE.FloatType, format: THREE.RGBAFormat, internalFormat: 'RGBA32F', minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false })
    Object.assign(tree.bvhContents, { type: THREE.UnsignedIntType, format: THREE.RGIntegerFormat, internalFormat: 'RG32UI', minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false })
    fill(tree.bvhBounds, bounds, wide, high(nodes * 2)); fill(tree.bvhContents, contents, wide, high(nodes))
    u.uPaint.value.updateFrom(new THREE.BufferAttribute(color, 4))
  }

  private place() {
    const u = this.uniforms, n = this.bodies.length, rows = Math.max(1, n)
    u.uCount.value = n
    u.uReady.value = Number(n > 0)
    const sized = (t: THREE.DataTexture, texels: number) => { if (t.image.width !== texels || t.image.height !== rows) fill(t, new Float32Array(rows * texels * 4), texels, rows); t.needsUpdate = true; return t.image.data as unknown as Float32Array }
    const bodies = sized(u.uBodies.value, TEXELS), stuff = sized(u.uStuff.value, STUFF)
    this.bodies.forEach(({ key, matrix, mesh }, i) => {
      const part = this.parts.get(key)!, o = i * TEXELS * 4, e = inverse.copy(matrix).invert().elements, c = mesh?.material
      ball.copy(part.ball).applyMatrix4(matrix)
      bodies.set([ball.center.x, ball.center.y, ball.center.z, ball.radius, e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14], part.root, 0, 0, 0], o)
      if (!c) stuff.set([1, 1, 1, 0, 0, 0, 0, 0], i * STUFF * 4)
      else stuff.set([c.color.r, c.color.g, c.color.b, 0, c.emissive.r * c.emissiveIntensity, c.emissive.g * c.emissiveIntensity, c.emissive.b * c.emissiveIntensity, 0], i * STUFF * 4)
    })
  }

  /** Where a thing was in the last picture: what is known about its light goes with it. */
  before(o: THREE.Object3D) { return this.was.get(o) ?? o.matrixWorld }
  /** The picture is done. */
  remember() {
    for (const o of [...this.meshes, ...this.films]) { const m = this.was.get(o); if (m) m.copy(o.matrixWorld); else this.was.set(o, o.matrixWorld.clone()) }
  }

  /** The nearest surface along a ray. For tests: the pictures ask the same in GLSL. */
  cast(from: THREE.Vector3, to: THREE.Vector3) {
    let best: { distance: number; mesh?: THREE.Mesh } | undefined
    for (const { key, matrix, mesh } of this.bodies) {
      const ray = new THREE.Ray(from.clone(), to.clone().normalize()), hit = this.parts.get(key)!.bvh.raycastFirst(ray.applyMatrix4(inverse.copy(matrix).invert()), THREE.DoubleSide)
      const distance = hit && hit.point.applyMatrix4(matrix).distanceTo(from)
      if (distance !== null && distance !== undefined && distance < (best?.distance ?? Infinity)) best = { distance, mesh }
    }
    return best
  }

  dispose() {
    const u = this.uniforms
    u.uBvh.value.dispose(); u.uPaint.value.dispose(); u.uStuff.value.dispose(); u.uBodies.value.dispose()
    u.uReady.value = u.uCount.value = 0
    this.parts.clear(); this.made.clear()
    this.meshes = []; this.films = []; this.bodies = []
  }
}
