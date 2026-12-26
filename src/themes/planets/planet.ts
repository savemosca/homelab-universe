import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Board, Tile } from '../../core/arrange.ts'
import type { Layout, Rect } from '../../core/layout.ts'
import { fbm, hash, seeded } from '../../core/random.ts'
import { grid, settle, type Claim } from './territory.ts'
import type { World } from './worlds.ts'

export interface Country {
  key: string
  tile?: Tile
  color: string
  /** Part of the surface it covers. */
  share: number
  /** A place well inside it. */
  at: THREE.Vector3
}
/** The countries of a planet, and which of them holds each face: its index, or -1 for empty ground. */
export interface Land { countries: Country[]; owner: Int16Array; id: string }

/** Without a limit there is no free memory to show: a part stays empty so that it looks like a planet. */
const SETTLED = 0.62
const surveyed = new Map<string, Land>()

/** The apps of a board as countries, with areas in proportion to their memory. Empty ground is free memory. */
export function survey(board: Board, layout: Layout, dead: boolean): Land {
  const size = (r?: Rect) => (r ? r.w * r.d : 0)
  const own = board.tiles.filter((t) => layout.tiles.get(t.key)?.board === board.id)
  const system = size(layout.overhead.get(board.id)), taken = system + own.reduce((n, t) => n + size(layout.tiles.get(t.key)), 0)
  const total = board.capacity ? taken + size(layout.free.get(board.id)) : taken / SETTLED
  // In small steps, so that coasts stay put while readings waver.
  const share = (area: number) => (total ? Math.max(1, Math.round((area / total) * 300)) / 300 : 0)
  const claim = (t: Tile): Claim => ({ key: t.key, group: t.body.systemId, share: share(size(layout.tiles.get(t.key))) })
  // What a simulation brings lands on empty ground, and moves nobody.
  const guests = board.capacity ? own.filter((t) => t.guest) : [], residents = own.filter((t) => !guests.includes(t))
  const claims = [...(system ? [{ key: 'system', group: 'system', share: share(system) }] : []), ...residents.map(claim)], late = guests.map(claim)
  const all = [...claims, ...late], id = [claims, late].map((l) => l.map((c) => `${c.key}:${c.group}:${c.share.toFixed(4)}`).sort().join('|')).join('/')
  let known = surveyed.get(board.id)
  if (known?.id !== id) {
    const order = (l: Claim[]) => [...l].sort((a, b) => (a.key < b.key ? -1 : 1))
    const sorted = [...order(claims), ...order(late)], owner = settle(order(claims), order(late), hash(board.id) % 9973)
    known = { id, owner, countries: middles(owner, sorted.length).map((at, i) => ({ key: sorted[i].key, share: sorted[i].share, at, color: '' })) }
    surveyed.set(board.id, known)
  }
  const tiles = new Map(own.map((t) => [t.key, t]))
  return {
    ...known,
    countries: all.length ? known.countries.map((c) => {
      const tile = tiles.get(c.key), s = tile?.body.status
      return { ...c, tile, color: !tile ? (dead ? '#241d20' : '#77839c') : dead ? '#2a2022' : s === 'down' || board.kind === 'stranded' ? '#8a2015' : s === 'dormant' ? '#c4dcec' : tile.color }
    }) : [],
  }
}

/** For each country the face closest to its centre. */
function middles(owner: Int16Array, count: number): THREE.Vector3[] {
  const { middle, size } = grid(), sums = Array.from({ length: count }, () => new THREE.Vector3()), best = new Float64Array(count).fill(-2)
  owner.forEach((o, f) => { if (o >= 0) sums[o].addScaledVector(middle[f], size[f]) })
  sums.forEach((v) => v.normalize())
  const out = sums.map(() => new THREE.Vector3(0, 0, 1))
  owner.forEach((o, f) => { if (o >= 0) { const d = middle[f].dot(sums[o]); if (d > best[o]) { best[o] = d; out[o] = middle[f] } } })
  return out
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

type Prop = 'pine' | 'tree' | 'house' | 'dome' | 'crystal' | 'spike' | 'tower' | 'mushroom' | 'rock'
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
    case 'rock': return [paint(new THREE.IcosahedronGeometry(0.4, 0).scale(1, 0.6 + random() * 0.5, 0.8).translate(0, 0.12, 0), green)]
    case 'spike': return [paint(up(new THREE.ConeGeometry(0.2, 0.9, 5), 0.42).rotateZ((random() - 0.5) * 0.5), green)]
    case 'tower': {
      const h = 0.6 + random() * 0.8
      return [paint(up(new THREE.BoxGeometry(0.34, h, 0.34), h / 2), '#c9d6e2'), paint(up(new THREE.BoxGeometry(0.37, 0.05, 0.37), h * 0.7), '#7fe0d0')]
    }
  }
}

const v0 = new THREE.Color()

/** Ground, empty or not, and everything that stands on it, in one mesh. The radius is about 1. */
export function buildPlanet(board: Board, { countries: list, owner }: Land, world: World, dead: boolean): THREE.BufferGeometry {
  const seed = hash(board.id) % 9973, random = seeded(seed), { shape, corner, around, middle, near } = grid()
  const g = shape.clone(), p = g.getAttribute('position'), colors = new Float32Array(p.count * 3)
  const v = new THREE.Vector3(), c = new THREE.Color(), purposes = list.map((x) => (x.tile || dead ? new THREE.Color(x.color) : new THREE.Color(x.color).lerp(v0.set(world.air), 0.5).offsetHSL(0, 0, -0.1)))
  const low = new THREE.Color(world.low), high = new THREE.Color(world.high), bare = world.surface(seed)
  // Steps from the coast: mountains stand inland.
  const inland = new Uint8Array(owner.length)
  let edge = middle.flatMap((_, f) => (owner[f] >= 0 && near[f].some((o) => owner[o] < 0) ? [f] : []))
  edge.forEach((f) => { inland[f] = 1 })
  for (let k = 2; k < 9 && edge.length; k++) edge = edge.flatMap((f) => near[f].filter((o) => owner[o] >= 0 && !inland[o] && (inland[o] = k)))
  const peak = (d: THREE.Vector3, k: number) => Math.min(1, k / 7) * Math.max(0, 1 - Math.abs(fbm(d.x * 3.2 + 5, d.y * 3.2, d.z * 3.2, seed) - 0.5) * 9)
  const relief = (d: THREE.Vector3, k: number) => 1.014 + fbm(d.x * 4 + 3, d.y * 4 + 3, d.z * 4 + 3, seed) * 0.035 + peak(d, k || 9) * 0.055
  // Heights by corner: neighbours must agree, or the ground would tear at the coast.
  const heights = new Float32Array(around.length)
  for (let i = 0; i < p.count; i++) {
    const id = corner[i]
    if (heights[id]) continue
    const faces = around[id]
    v.fromBufferAttribute(p, i)
    heights[id] = faces.every((f) => owner[f] >= 0) ? Math.max(relief(v, Math.min(...faces.map((f) => inland[f] || 9))), bare(v)[0]) : bare(v)[0]
  }
  for (let f = 0; f < owner.length; f++) {
    const o = owner[f], d = middle[f], shade = (hash(`${f}`) % 100) / 100 - 0.5
    if (o >= 0) {
      c.copy(purposes[o]).offsetHSL(0, 0, ((hash(list[o].key) % 100) / 100 - 0.5) * 0.17 + shade * 0.045 + peak(d, inland[f] || 9) * 0.07)
      // A dark line where two countries meet, since neighbours often share a colour.
      if (near[f].some((n) => owner[n] > o)) c.multiplyScalar(0.55)
    } else {
      const shore = world.water && near[f].some((n) => owner[n] >= 0 || near[n].some((m) => owner[m] >= 0))
      c.copy(low).lerp(high, THREE.MathUtils.clamp(bare(d)[1] + (shore ? 0.7 : 0), 0, 1)).offsetHSL(0, 0, shade * 0.025)
    }
    for (let i = f * 3; i < f * 3 + 3; i++) {
      v.fromBufferAttribute(p, i).multiplyScalar(heights[corner[i]])
      p.setXYZ(i, v.x, v.y, v.z)
      c.toArray(colors, i * 3)
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()

  // Which country every corner belongs to, so that some can be darkened later.
  const owners: number[] = []
  for (const o of owner) owners.push(o, o, o)
  const parts: THREE.BufferGeometry[] = [g]
  const up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), spin = new THREE.Quaternion(), roof = new THREE.Color()
  const stand = (f: number, kind: Prop, green: string, size: number) => {
    // On the ground as it was built, which may be a slope.
    v.set(0, 0, 0)
    for (let i = f * 3; i < f * 3 + 3; i++) v.x += heights[corner[i]] / 3
    q.setFromUnitVectors(up, middle[f]).multiply(spin.setFromAxisAngle(up, random() * 6.28))
    m.compose(middle[f].clone().multiplyScalar(v.x - 0.006), q, new THREE.Vector3(size, size * 1.15, size))
    for (const s of prop(kind, green, roof, random)) {
      parts.push(s.applyMatrix4(m))
      for (let k = s.getAttribute('position').count; k--;) owners.push(owner[f])
    }
  }
  const faces: number[][] = list.map(() => []), empty: number[] = []
  owner.forEach((o, f) => { if (o < 0) empty.push(f); else if (near[f].every((n) => owner[n] === o)) faces[o].push(f) })
  list.forEach((x, i) => {
    const kinds: Prop[] = dead ? ['spike'] : !x.tile ? ['tower'] : x.tile.body.status === 'dormant' ? ['pine', 'spike'] : scenery[hash(x.tile.body.systemId) % scenery.length]
    const green = dead ? '#1c1416' : x.tile?.body.status === 'dormant' ? '#eef8ff' : leaf[hash(x.tile?.body.systemId ?? '') % leaf.length]
    roof.copy(purposes[i]).offsetHSL(0.04, 0.1, -0.14)
    for (let n = Math.min(x.tile ? 5 : 12, Math.round(x.share * (x.tile ? 80 : 60))); n-- && faces[i].length;) {
      const f = faces[i][Math.floor(random() * faces[i].length)]
      // The middle stays free, for the line to the name.
      if (middle[f].angleTo(x.at) > 0.08) stand(f, kinds[Math.floor(random() * kinds.length)], green, 0.052 + random() * 0.03)
    }
  })
  if (world.wild && !dead) {
    const [kind, color, count] = world.wild
    roof.set(color)
    for (let n = Math.round((count * empty.length) / owner.length * 2); n--;) stand(empty[Math.floor(random() * empty.length)], kind, color, 0.04 + random() ** 2 * 0.07)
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
