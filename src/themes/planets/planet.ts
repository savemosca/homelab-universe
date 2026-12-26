import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Board, Tile } from '../../core/arrange.ts'
import { districts, type Layout, type Rect } from '../../core/layout.ts'
import { fbm, hash, seeded } from '../../core/random.ts'

/** The map of a machine goes all the way round its planet, and leaves the poles to the sea. */
const LON = Math.PI, LAT = 0.86

/** From the map (-0.5..0.5 both ways) to the sphere. Areas keep their proportions. */
export function toSphere(u: number, v: number, out = new THREE.Vector3()): THREE.Vector3 {
  const lon = u * 2 * LON, y = -v * 2 * LAT, k = Math.sqrt(Math.max(0, 1 - y * y))
  return out.set(Math.sin(lon) * k, y, Math.cos(lon) * k)
}
export const toMap = (d: THREE.Vector3): [number, number] => [Math.atan2(d.x, d.z) / (2 * LON), -d.y / (2 * LAT)]

export interface Country { key: string; tile?: Tile; u: number; v: number; w: number; h: number; color: string }

/** The blocks of a board as countries round its planet, with the same areas. What no country covers is sea: free memory. */
export function countries(board: Board, layout: Layout, dead: boolean): Country[] {
  const size = (r?: Rect) => (r ? r.w * r.d : 0)
  const own = board.tiles.filter((t) => layout.tiles.get(t.key)?.board === board.id)
  // What a simulation brings lands in the sea, and moves nobody.
  const guests = board.capacity ? own.filter((t) => t.guest) : [], residents = own.filter((t) => !guests.includes(t))
  const areaOf = (list: Tile[]) => list.reduce((n, t) => n + size(layout.tiles.get(t.key)), 0)
  const system = size(layout.overhead.get(board.id)), total = system + areaOf(own) + size(layout.free.get(board.id))
  if (!total) return []
  const W = 2 * LON, H = 2 * LAT, out: Country[] = []
  let x = -W / 2
  const strip = (area: number): Rect => { const w = (W * area) / total; x += w; return { x: x - w / 2, z: 0, w, d: H } }
  const on = (r: Rect) => ({ u: r.x / W, v: r.z / H, w: r.w / W, h: r.d / H })
  if (system) out.push({ key: 'system', ...on(strip(system)), color: dead ? '#241d20' : '#77839c' })
  for (const list of [residents, guests]) {
    if (!list.length) continue
    const plots = districts(list, (l) => l.map((t) => ({ key: t.key, weight: size(layout.tiles.get(t.key)) })), strip(areaOf(list)))
    for (const tile of list) {
      const s = tile.body.status
      out.push({ key: tile.key, tile, ...on(plots.get(tile.key)!), color: dead ? '#2a2022' : s === 'down' || board.kind === 'stranded' ? '#8a2015' : s === 'dormant' ? '#c4dcec' : tile.color })
    }
  }
  return out
}

/** Borders wander a little, as rivers and mountains make them. */
const wander = (d: THREE.Vector3, seed: number): [number, number] => {
  const [u, v] = toMap(d)
  const x = u + (fbm(d.x * 5, d.y * 5, d.z * 5, seed) - 0.5) * 0.024
  return [x - Math.round(x), v + (fbm(d.x * 5 + 9, d.y * 5, d.z * 5, seed) - 0.5) * 0.075]
}
export function countryAt(list: Country[], d: THREE.Vector3, seed: number): Country | undefined {
  const [u, v] = wander(d, seed)
  return list.find((c) => Math.abs(u - c.u) <= c.w / 2 && Math.abs(v - c.v) <= c.h / 2)
}

function paint(g: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const flat = g.index ? g.toNonIndexed() : g
  if (flat !== g) g.dispose()
  flat.deleteAttribute('uv')
  flat.computeVertexNormals()
  const c = new THREE.Color(color), n = flat.getAttribute('position').count, colors = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3)
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return flat
}

type Prop = 'pine' | 'tree' | 'house' | 'dome' | 'crystal' | 'spike' | 'tower' | 'mushroom'
const scenery: Prop[][] = [['tree', 'house', 'tree'], ['pine', 'house', 'pine'], ['crystal', 'dome', 'mushroom'], ['tree', 'dome', 'house'], ['mushroom', 'house', 'tree'], ['pine', 'tower', 'tree']]
const leaf = ['#2f8f4a', '#1f7a4c', '#8df0e0', '#5aa83a', '#ff7f9f', '#3c8a5c']

/** Each stands on y = 0 and is about 1 tall. */
function prop(kind: Prop, green: string, roof: THREE.Color, random: () => number): THREE.BufferGeometry[] {
  const up = (g: THREE.BufferGeometry, y: number) => g.translate(0, y, 0)
  switch (kind) {
    case 'pine': return [paint(up(new THREE.CylinderGeometry(0.07, 0.09, 0.3, 5), 0.15), '#6b4a30'), paint(up(new THREE.ConeGeometry(0.34, 0.6, 6), 0.52), green), paint(up(new THREE.ConeGeometry(0.24, 0.5, 6), 0.85), green)]
    case 'tree': return [paint(up(new THREE.CylinderGeometry(0.06, 0.09, 0.45, 5), 0.22), '#7a5535'), paint(up(new THREE.IcosahedronGeometry(0.36, 0), 0.68), green)]
    case 'house': return [paint(up(new THREE.BoxGeometry(0.5, 0.42, 0.42), 0.21), '#f6ecd6'), paint(up(new THREE.ConeGeometry(0.46, 0.36, 4).rotateY(Math.PI / 4), 0.6), roof)]
    case 'dome': return [paint(new THREE.SphereGeometry(0.36, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), '#eef4f7'), paint(up(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 4), 0.45), roof)]
    case 'crystal': return [0, 1].map((i) => paint(new THREE.OctahedronGeometry(0.2, 0).scale(0.7, 2.6 - i * 0.8, 0.7).rotateZ(i * 0.5 - 0.2).translate(i * 0.22, 0.4, 0), i ? roof : green))
    case 'mushroom': return [paint(up(new THREE.CylinderGeometry(0.08, 0.11, 0.42, 6), 0.21), '#fff4e4'), paint(up(new THREE.SphereGeometry(0.32, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1), 0.4), roof)]
    case 'spike': return [paint(up(new THREE.ConeGeometry(0.2, 0.9, 5), 0.42).rotateZ((random() - 0.5) * 0.5), green)]
    case 'tower': {
      const h = 0.6 + random() * 0.8
      return [paint(up(new THREE.BoxGeometry(0.34, h, 0.34), h / 2), '#c9d6e2'), paint(up(new THREE.BoxGeometry(0.37, 0.05, 0.37), h * 0.7), '#7fe0d0')]
    }
  }
}

const DETAIL = 26

/** Ground, sea and everything that stands on it, in one mesh. The radius is 1. */
export function buildPlanet(board: Board, list: Country[], dead: boolean): THREE.BufferGeometry {
  const seed = hash(board.id) % 9973, random = seeded(seed)
  const cold = board.id === 'idle'
  const g = new THREE.IcosahedronGeometry(1, DETAIL)
  g.deleteAttribute('uv')
  const p = g.getAttribute('position'), even = p.clone(), colors = new Float32Array(p.count * 3)
  const v = new THREE.Vector3(), mid = new THREE.Vector3(), c = new THREE.Color(), purposes = new Map(list.map((x) => [x.key, new THREE.Color(x.color)]))
  const relief = (d: THREE.Vector3) => 1.012 + fbm(d.x * 4 + 3, d.y * 4 + 3, d.z * 4 + 3, seed) * 0.045
  const sea = new THREE.Color(dead ? '#160c0d' : cold ? '#6f9dbd' : board.kind === 'stranded' ? '#2a0d0c' : '#1b56b8'), shallow = new THREE.Color(dead ? '#2b1410' : cold ? '#9cc4dc' : '#2f7fd0')
  // Heights by corner: neighbours must agree, or the ground would tear at the coast.
  const heights = new Map<string, number>()
  const heightAt = (d: THREE.Vector3) => {
    const id = `${Math.round(d.x * 1e4)},${Math.round(d.y * 1e4)},${Math.round(d.z * 1e4)}`
    let h = heights.get(id)
    if (h === undefined) heights.set(id, (h = countryAt(list, d, seed) ? relief(d) : 1))
    return h
  }
  for (let f = 0; f < p.count; f += 3) {
    mid.set(0, 0, 0)
    for (let i = f; i < f + 3; i++) mid.add(v.fromBufferAttribute(p, i))
    mid.normalize()
    const at = countryAt(list, mid, seed)
    const shade = (hash(`${f}`) % 100) / 100 - 0.5
    if (at) c.copy(purposes.get(at.key)!).offsetHSL(0, 0, ((hash(at.key) % 100) / 100 - 0.5) * 0.2 + shade * 0.05)
    // A dark line where two countries meet, since neighbours often share a colour.
    if (at && [f, f + 1, f + 2].some((i) => { const n = countryAt(list, v.fromBufferAttribute(even, i).normalize(), seed); return n && n !== at })) c.multiplyScalar(0.55)
    if (!at) c.copy(sea).lerp(shallow, THREE.MathUtils.clamp(fbm(mid.x * 2, mid.y * 2, mid.z * 2, seed + 5) * 1.8 - 0.5, 0, 1)).offsetHSL(0, 0, shade * 0.025)
    for (let i = f; i < f + 3; i++) {
      v.fromBufferAttribute(p, i).normalize()
      v.multiplyScalar(heightAt(v))
      p.setXYZ(i, v.x, v.y, v.z)
      c.toArray(colors, i * 3)
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()

  // Which country every corner belongs to, so that some can be darkened later.
  const owners: number[] = []
  for (let f = 0; f < p.count; f += 3) {
    mid.set(0, 0, 0)
    for (let i = f; i < f + 3; i++) mid.add(v.fromBufferAttribute(p, i))
    const at = countryAt(list, mid.normalize(), seed), n = at ? list.indexOf(at) : -1
    owners.push(n, n, n)
  }
  const parts: THREE.BufferGeometry[] = [g]
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), spin = new THREE.Quaternion(), roof = new THREE.Color()
  for (const x of list) {
    const area = x.w * x.h, n = Math.min(x.tile ? 5 : 12, Math.round(area * (x.tile ? 80 : 60)))
    const kinds: Prop[] = dead ? ['spike'] : !x.tile ? ['tower'] : x.tile.body.status === 'dormant' ? ['pine', 'spike'] : scenery[hash(x.tile.body.systemId) % scenery.length]
    const green = dead ? '#1c1416' : x.tile?.body.status === 'dormant' ? '#eef8ff' : leaf[hash(x.tile?.body.systemId ?? '') % leaf.length]
    roof.copy(purposes.get(x.key)!).offsetHSL(0.04, 0.1, -0.14)
    for (let i = 0; i < n; i++) {
      const a = (random() - 0.5) * 0.82, b = (random() - 0.5) * 0.82
      // The middle stays free, for the line to the name.
      if (x.tile && Math.abs(a) * x.w < 0.02 && Math.abs(b) * x.h < 0.03) continue
      toSphere(x.u + a * x.w, x.v + b * x.h, dir)
      if (countryAt(list, dir, seed) !== x) continue
      const size = 0.052 + random() * 0.03
      q.setFromUnitVectors(up, dir).multiply(spin.setFromAxisAngle(up, random() * 6.28))
      m.compose(dir.clone().multiplyScalar(relief(dir) - 0.006), q, new THREE.Vector3(size, size * 1.15, size))
      for (const s of prop(kinds[Math.floor(random() * kinds.length)], green, roof, random)) {
        parts.push(s.applyMatrix4(m))
        const n = list.indexOf(x), count = s.getAttribute('position').count
        for (let k = 0; k < count; k++) owners.push(n)
      }
    }
  }
  const merged = mergeGeometries(parts)!
  for (const x of parts) x.dispose()
  merged.userData = { bare: p.count, owners, base: (merged.getAttribute('color').array as Float32Array).slice() }
  return merged
}

/** Darkens the sea and every country that is not lit. */
export function light(planet: THREE.BufferGeometry, lit: (country: number) => boolean) {
  const { owners, base } = planet.userData as { owners: number[]; base: Float32Array }
  const color = planet.getAttribute('color') as THREE.BufferAttribute, known = new Map<number, number>()
  owners.forEach((n, i) => {
    let k = known.get(n)
    if (k === undefined) known.set(n, (k = lit(n) ? 1 : 0.2))
    color.setXYZ(i, base[i * 3] * k, base[i * 3 + 1] * k, base[i * 3 + 2] * k)
  })
  color.needsUpdate = true
}
