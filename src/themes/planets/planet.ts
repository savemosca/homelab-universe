import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Board, Tile } from '../../../shared/rules/arrange.ts'
import type { Layout, Rect } from '../../core/layout.ts'
import { detail } from '../../core/detail.ts'
import { fbm, hash, seeded } from '../../../shared/rules/random.ts'
import { grid, route, settle, type Claim } from './territory.ts'
import { elders, landmarksOf, type Landmark } from '../../../shared/rules/landmarks.ts'
import { bridge, bridgeFor, deckColor, HALF, type Bridge } from './bridges.ts'
import { monument } from './monuments.ts'
import { afloat, airborne, type Egg, type Plant, type Wild, type World } from './worlds.ts'

export interface Country {
  key: string
  tile?: Tile
  color: string
  /** Part of the surface it covers. */
  share: number
  /** A place well inside it. */
  at: THREE.Vector3
}
/** A windmill, whose sails are drawn apart because they turn. */
export interface Mover { country: number; matrix: THREE.Matrix4 }
/** A road between two countries, from one centre to the other. */
export interface Road { from: number; to: number; points: THREE.Vector3[] }
/** The countries of a planet, and which of them holds each face: its index, or -1 for empty ground. */
export interface Land { countries: Country[]; owner: Int16Array; id: string }

/** Without a limit there is no free memory to show: a part stays empty so that it looks like a planet. */
const SETTLED = 0.62
/** Who asks for ground on a board. `id` changes with any share, `keys` only when somebody comes or goes. */
export interface Claims { id: string; keys: string; board: string; claims: Claim[]; late: Claim[] }
/** Where everybody settled, whoever they are just now. */
export interface Chart { id: string; keys: string; owner: Int16Array; countries: { key: string; share: number; at: THREE.Vector3 }[] }
/** Of every board the charts used last: going back and forth in time meets the same ones again. */
const charts = new Map<string, Chart>(), CHARTS = 60

const ownTiles = (board: Board, layout: Layout) => board.tiles.filter((t) => layout.tiles.get(t.key)?.board === board.id)

/** Cheap: only asks. Areas are in proportion to memory; empty ground is free memory. */
export function claimsOf(board: Board, layout: Layout): Claims {
  const size = (r?: Rect) => (r ? r.w * r.d : 0)
  const own = ownTiles(board, layout)
  const system = size(layout.overhead.get(board.id)), taken = system + own.reduce((n, t) => n + size(layout.tiles.get(t.key)), 0)
  const total = board.capacity ? taken + size(layout.free.get(board.id)) : taken / SETTLED
  // In small steps, so that coasts stay put while readings waver.
  const share = (area: number) => (total ? Math.max(1, Math.round((area / total) * 300)) / 300 : 0)
  const claim = (t: Tile): Claim => ({ key: t.key, group: t.body.systemId, share: share(size(layout.tiles.get(t.key))) })
  // Continents are purposes, whatever the colours stand for just now: nobody moves when another view is chosen.
  // What a simulation brings lands on empty ground, and moves nobody.
  const guests = board.capacity ? own.filter((t) => t.guest) : [], residents = own.filter((t) => !guests.includes(t))
  const order = (l: Claim[]) => l.sort((a, b) => (a.key < b.key ? -1 : 1))
  const claims = order([...(system ? [{ key: 'system', group: 'system', share: share(system) }] : []), ...residents.map(claim)]), late = order(guests.map(claim))
  const say = (what: (c: Claim) => string) => [claims, late].map((l) => l.map(what).join('|')).join('/') + (detail.light ? '/light' : '')
  return { board: board.id, claims, late, id: say((c) => `${c.key}:${c.group}:${c.share.toFixed(4)}`), keys: say((c) => c.key) }
}

/** Takes a moment, unless it is known: shares out the ground. */
export function chart({ board, claims, late, id, keys }: Claims): Chart {
  const name = `${board}/${id}`
  let known = charts.get(name)
  if (known) charts.delete(name)
  else {
    const sorted = [...claims, ...late], owner = settle(claims, late, hash(board) % 9973)
    known = { id, keys, owner, countries: middles(owner, sorted.length).map((at, i) => ({ key: sorted[i].key, share: sorted[i].share, at })) }
    if (charts.size >= CHARTS) charts.delete(charts.keys().next().value!)
  }
  charts.set(name, known)
  return known
}

/** The apps as they are now, on ground that was shared out now or a little earlier. */
export function people({ id, owner, countries }: Chart, board: Board, layout: Layout, dead: boolean): Land {
  const tiles = new Map(ownTiles(board, layout).map((t) => [t.key, t]))
  return {
    id, owner,
    countries: countries.map((c) => {
      const tile = tiles.get(c.key), s = tile?.body.status
      return { ...c, tile, color: !tile ? (dead ? '#241d20' : '#77839c') : dead ? '#2a2022' : s === 'down' || board.kind === 'stranded' ? '#8a2015' : s === 'dormant' ? '#c4dcec' : tile.color }
    }),
  }
}

/** The apps of a board as countries, at once. */
export const survey = (board: Board, layout: Layout, dead: boolean): Land => people(chart(claimsOf(board, layout)), board, layout, dead)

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
  for (let i = 0; i < n * 3; i += 3) { colors[i] = c.r; colors[i + 1] = c.g; colors[i + 2] = c.b }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  // Only roofs come as a colour of their own: they follow that of their country.
  flat.userData.roof = color instanceof THREE.Color
  return flat
}

type Prop = Landmark | Wild | Plant | Egg | 'fir' | 'house' | 'dome' | 'tower' | 'monument'
/** What people build, by purpose. What grows between it belongs to the planet. */
const homes: Prop[] = ['house', 'dome', 'tower']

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
    case 'lighthouse': return [paint(up(new THREE.CylinderGeometry(0.13, 0.22, 0.95, 8), 0.47), '#f6f1e4'), paint(up(new THREE.CylinderGeometry(0.17, 0.185, 0.2, 8), 0.5), roof), paint(up(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 8), 1.03), '#fff3a0'), paint(up(new THREE.ConeGeometry(0.19, 0.2, 8), 1.2), roof)]
    case 'database': return [0, 1, 2].flatMap((i) => [paint(up(new THREE.CylinderGeometry(0.4, 0.4, 0.24, 12), 0.14 + i * 0.31), '#dfe7ef'), paint(up(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 12), 0.3 + i * 0.31), roof)])
    case 'silo': return [paint(up(new THREE.CylinderGeometry(0.26, 0.26, 0.72, 10), 0.36), '#c3ccd4'), paint(up(new THREE.SphereGeometry(0.26, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0.72), '#eef3f6'), paint(up(new THREE.CylinderGeometry(0.275, 0.275, 0.08, 10), 0.42), roof)]
    case 'windmill': return [paint(up(new THREE.CylinderGeometry(0.13, 0.25, 0.85, 6), 0.42), '#efe4cc'), paint(up(new THREE.ConeGeometry(0.2, 0.22, 6), 0.95), roof), paint(new THREE.BoxGeometry(0.06, 0.06, 0.2).translate(0, 0.8, 0.18), '#6b4a30')]
    case 'twins': return [-0.22, 0.22].flatMap((x) => [paint(new THREE.BoxGeometry(0.26, 1.15, 0.26).translate(x, 0.57, 0), '#dce6ee'), paint(new THREE.BoxGeometry(0.28, 0.06, 0.28).translate(x, 0.85, 0), roof)]).concat(paint(new THREE.BoxGeometry(0.3, 0.07, 0.12).translate(0, 0.6, 0), '#9fb2c2'))
    case 'crane': return [paint(up(new THREE.BoxGeometry(0.09, 1.25, 0.09), 0.62), '#ffc21a'), paint(new THREE.BoxGeometry(1.05, 0.07, 0.07).translate(0.25, 1.2, 0), '#ffc21a'), paint(new THREE.BoxGeometry(0.16, 0.16, 0.14).translate(-0.24, 1.12, 0), '#4a4f58'), paint(new THREE.BoxGeometry(0.015, 0.9, 0.015).translate(0.5, 0.74, 0), '#d5d9de'), paint(new THREE.BoxGeometry(0.4, 0.3, 0.32).translate(0.5, 0.15, 0), '#b9a78c')]
    case 'palm': return [paint(new THREE.CylinderGeometry(0.32, 0.5, 0.14, 8), '#ecd9a2'), paint(up(new THREE.CylinderGeometry(0.03, 0.06, 0.62, 5).rotateZ(-0.16), 0.34), '#8a6238'), ...[0, 1, 2, 3, 4].map((i) => paint(new THREE.ConeGeometry(0.08, 0.42, 3).rotateZ(-Math.PI / 2 - 0.35).translate(0.2, 0, 0).rotateY((i / 5) * Math.PI * 2).translate(0.05, 0.64, 0), '#3f9a4c'))]
    case 'boat': return [paint(new THREE.CylinderGeometry(0.16, 0.09, 0.16, 6).scale(2.3, 1, 1).translate(0, 0.08, 0), '#7a4b2c'), paint(new THREE.CylinderGeometry(0.015, 0.015, 0.75, 4).translate(0, 0.48, 0), '#e8dcc4'), paint(new THREE.ConeGeometry(0.3, 0.6, 3).scale(1, 1, 0.08).translate(0.1, 0.52, 0), '#ffffff')]
    case 'pyramid': return [paint(up(new THREE.ConeGeometry(0.62, 0.72, 4), 0.34), '#e2b368'), paint(up(new THREE.ConeGeometry(0.15, 0.175, 4), 0.63), '#fff0b8')]
    case 'cactus': return [paint(up(new THREE.CylinderGeometry(0.08, 0.09, 0.8, 6), 0.4), '#4c8a4a'), paint(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 5).translate(0.2, 0.55, 0), '#5a9a55'), paint(new THREE.BoxGeometry(0.2, 0.07, 0.07).translate(0.1, 0.4, 0), '#5a9a55'), paint(new THREE.CylinderGeometry(0.05, 0.05, 0.26, 5).translate(-0.19, 0.42, 0), '#5a9a55'), paint(new THREE.BoxGeometry(0.2, 0.07, 0.07).translate(-0.1, 0.32, 0), '#5a9a55')]
    case 'iceberg': return [paint(new THREE.OctahedronGeometry(0.46, 0).scale(1, 1.3, 0.8).translate(0, 0.18, 0), '#f4fcff'), paint(new THREE.OctahedronGeometry(0.28, 0).scale(1, 1.2, 1).translate(0.36, 0.05, 0.16), '#a8def2')]
    case 'observatory': return [paint(up(new THREE.CylinderGeometry(0.4, 0.44, 0.3, 12), 0.15), '#d9dde0'), paint(up(new THREE.SphereGeometry(0.4, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0.3), '#f7f9fa'), paint(new THREE.BoxGeometry(0.12, 0.5, 0.12).rotateZ(-0.7).translate(0.26, 0.66, 0), '#3a3f47')]
    case 'airship': return [paint(new THREE.SphereGeometry(0.34, 10, 6).scale(1.9, 1, 1).translate(0, 1.35, 0), '#f3e3cf'), paint(new THREE.BoxGeometry(0.36, 0.13, 0.15).translate(0, 0.96, 0), '#6b4638'), paint(new THREE.BoxGeometry(0.2, 0.42, 0.03).translate(-0.62, 1.35, 0), '#c25a4a')]
    case 'shard': return [paint(new THREE.OctahedronGeometry(0.3, 0).scale(0.8, 1.9, 0.8).translate(0, 0.95, 0), '#d9b2ff'), paint(new THREE.OctahedronGeometry(0.13, 0).scale(0.8, 1.7, 0.8).translate(0.36, 0.72, 0.1), '#a274ff'), paint(new THREE.OctahedronGeometry(0.1, 0).scale(0.8, 1.7, 0.8).translate(-0.3, 1.15, 0.1), '#f0dcff')]
    case 'toadstool': return [paint(up(new THREE.CylinderGeometry(0.1, 0.17, 0.72, 7), 0.36), '#f1ead2'), paint(up(new THREE.SphereGeometry(0.5, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.72, 1), 0.66), '#d8528c'), ...[0, 1, 2].map((i) => paint(new THREE.SphereGeometry(0.075, 6, 4).translate(Math.cos(i * 2.1) * 0.3, 0.93, Math.sin(i * 2.1) * 0.3), '#fff2f7'))]
    case 'ship': return [paint(new THREE.CylinderGeometry(0.2, 0.13, 0.22, 6).scale(3, 1, 1).translate(0, 0.1, 0), '#b8453a'), paint(new THREE.BoxGeometry(0.9, 0.05, 0.3).translate(0, 0.22, 0), '#f4efe2'), paint(new THREE.BoxGeometry(0.26, 0.28, 0.24).translate(-0.3, 0.37, 0), '#ffffff'), paint(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 6).translate(-0.3, 0.58, 0), '#e0a030'), ...[0, 1, 2].map((i) => paint(new THREE.BoxGeometry(0.17, 0.15, 0.22).translate(0.02 + i * 0.19, 0.31, 0), ['#3f86c8', '#e8b23c', '#4a9a6a'][i]))]
    case 'buoy': return [paint(up(new THREE.CylinderGeometry(0.3, 0.36, 0.24, 8), 0.12), '#e4482e'), paint(up(new THREE.ConeGeometry(0.2, 0.6, 6), 0.52), '#fff4e4'), paint(up(new THREE.SphereGeometry(0.1, 6, 4), 0.88), '#e4482e')]
    case 'whale': return [paint(new THREE.SphereGeometry(0.36, 10, 6).scale(1.7, 0.62, 0.8).translate(0, 0.04, 0), '#3f5f7c'), paint(new THREE.CylinderGeometry(0.04, 0.14, 0.4, 6).rotateZ(-0.5).translate(-0.62, 0.2, 0), '#3f5f7c'), paint(new THREE.SphereGeometry(0.17, 6, 4).scale(0.5, 0.25, 1.9).translate(-0.74, 0.4, 0), '#4f7392'), ...[-0.4, 0, 0.4].map((a) => paint(new THREE.ConeGeometry(0.035, 0.4, 4).rotateX(Math.PI).translate(0, 0.2, 0).rotateZ(a).translate(0.24, 0.26, 0), '#e8f7ff'))]
    case 'coral': return [0, 1, 2, 3].map((i) => paint(new THREE.CylinderGeometry(0.05, 0.1, 0.55 + (i % 2) * 0.22, 5).translate(0, 0.3, 0).rotateZ((i % 2 ? 1 : -1) * (0.25 + i * 0.12)).rotateY(i * 1.7), i % 2 ? '#ffb27a' : green === '#ffffff' ? '#ff6f91' : green))
    case 'hut': return [...[[-0.2, -0.16], [0.2, -0.16], [-0.2, 0.16], [0.2, 0.16]].map(([x, z]) => paint(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 4).translate(x, 0.12, z), '#6b4a30')), paint(new THREE.BoxGeometry(0.72, 0.05, 0.56).translate(0.06, 0.32, 0), '#b98a56'), paint(new THREE.BoxGeometry(0.42, 0.28, 0.36).translate(-0.04, 0.48, 0), '#f0dcb4'), paint(new THREE.ConeGeometry(0.44, 0.36, 4).rotateY(Math.PI / 4).translate(-0.04, 0.78, 0), '#c79a4e')]
    case 'lily': return [[0, 0, 0.34], [0.52, 0.2, 0.22], [-0.2, 0.5, 0.26]].flatMap(([x, z, r], i) => [paint(new THREE.CylinderGeometry(r, r, 0.05, 8, 1, false, i, 5.5).translate(x, 0.04, z), '#5fae4c'), ...(i ? [] : [paint(new THREE.ConeGeometry(0.15, 0.2, 6).rotateX(Math.PI).translate(x, 0.17, z), '#ffb0d4')])])
    case 'raft': return [paint(new THREE.BoxGeometry(0.9, 0.09, 0.5).translate(0, 0.05, 0), '#a8763f'), paint(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 4).translate(0, 0.35, 0), '#6b4a30'), paint(new THREE.ConeGeometry(0.3, 0.22, 6).translate(0, 0.66, 0), '#f05a4a')]
    case 'reed': return [0, 1, 2, 3].map((i) => paint(new THREE.CylinderGeometry(0.018, 0.03, 0.6 + i * 0.12, 4).translate(Math.cos(i * 1.9) * 0.14, 0.35, Math.sin(i * 1.9) * 0.14), i % 2 ? '#7a5a30' : green))
    case 'igloo': return [paint(new THREE.SphereGeometry(0.44, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), '#f7fcff'), paint(new THREE.CylinderGeometry(0.19, 0.19, 0.3, 8).rotateZ(Math.PI / 2).translate(0.46, 0.1, 0), '#e2f1f8'), paint(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 8).rotateZ(Math.PI / 2).translate(0.62, 0.1, 0), '#24465c')]
    case 'penguin': return [paint(new THREE.SphereGeometry(0.3, 8, 6).scale(0.85, 1.5, 0.85).translate(0, 0.44, 0), '#26313c'), paint(new THREE.SphereGeometry(0.25, 8, 6).scale(0.7, 1.45, 0.85).translate(0.1, 0.4, 0), '#ffffff'), paint(new THREE.ConeGeometry(0.07, 0.2, 5).rotateZ(-Math.PI / 2).translate(0.32, 0.72, 0), '#ff9a2e')]
    case 'tent': return [paint(up(new THREE.ConeGeometry(0.52, 0.62, 5), 0.31), '#e8583e'), paint(up(new THREE.ConeGeometry(0.2, 0.24, 5), 0.52), '#fff0cf'), paint(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 4).translate(0, 0.72, 0), '#6b4a30')]
    case 'menhir': return [paint(new THREE.BoxGeometry(0.2, 0.75, 0.24).translate(-0.27, 0.37, 0), '#c49a68'), paint(new THREE.BoxGeometry(0.2, 0.75, 0.24).translate(0.27, 0.37, 0), '#b98d5a'), paint(new THREE.BoxGeometry(0.88, 0.17, 0.3).translate(0, 0.83, 0), '#d2ab78')]
    case 'rover': return [paint(new THREE.BoxGeometry(0.66, 0.2, 0.42).translate(0, 0.28, 0), '#e8e2d4'), paint(new THREE.BoxGeometry(0.56, 0.03, 0.6).translate(-0.1, 0.42, 0), '#2f5fa8'), paint(new THREE.BoxGeometry(0.12, 0.06, 0.12).translate(-0.1, 0.39, 0), '#8c9097'), paint(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 4).translate(0.24, 0.56, 0), '#c4c8cc'), paint(new THREE.BoxGeometry(0.16, 0.12, 0.2).translate(0.26, 0.78, 0), '#ffffff'), ...[-0.24, 0.24].flatMap((x) => [-0.24, 0.24].map((z) => paint(new THREE.CylinderGeometry(0.13, 0.13, 0.09, 8).rotateX(Math.PI / 2).translate(x, 0.13, z), '#3a3c42')))]
    case 'flag': return [paint(up(new THREE.CylinderGeometry(0.02, 0.02, 1, 4), 0.5), '#e8ecef'), paint(new THREE.BoxGeometry(0.5, 0.3, 0.02).translate(0.26, 0.84, 0), '#ff8a3c')]
    case 'balloon': return [paint(new THREE.SphereGeometry(0.4, 10, 7).scale(1, 1.15, 1).translate(0, 1.3, 0), random() < 0.5 ? '#ff7a5c' : '#5cb8d8'), paint(new THREE.CylinderGeometry(0.41, 0.41, 0.12, 10).translate(0, 1.3, 0), '#fff2d8'), paint(new THREE.ConeGeometry(0.24, 0.3, 8).rotateX(Math.PI).translate(0, 0.82, 0), '#fff2d8'), paint(new THREE.BoxGeometry(0.16, 0.13, 0.16).translate(0, 0.56, 0), '#8a5c38'), ...[-0.065, 0.065].flatMap((x) => [-0.065, 0.065].map((z) => paint(new THREE.CylinderGeometry(0.009, 0.009, 0.2, 3).translate(x, 0.7, z), '#6b4a30')))]
    case 'jelly': return [paint(new THREE.SphereGeometry(0.34, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.95, 0), '#ff9ff0'), ...[0, 1, 2, 3].map((i) => paint(new THREE.CylinderGeometry(0.02, 0.008, 0.55, 4).translate(Math.cos(i * 1.57) * 0.18, 0.68, Math.sin(i * 1.57) * 0.18), '#d9b8ff'))]
    case 'arch': return [paint(new THREE.TorusGeometry(0.42, 0.13, 5, 9, Math.PI).translate(0, 0.02, 0), '#9a78e0')]
    case 'acacia': return [paint(up(new THREE.CylinderGeometry(0.035, 0.07, 0.6, 5), 0.3), '#7a5535'), paint(up(new THREE.CylinderGeometry(0.5, 0.36, 0.14, 7), 0.66), green), paint(new THREE.CylinderGeometry(0.28, 0.2, 0.1, 7).translate(0.16, 0.77, 0.05), green)]
    case 'baobab': return [paint(up(new THREE.CylinderGeometry(0.19, 0.27, 0.7, 8), 0.35), '#a87f58'), ...[0, 1, 2, 3, 4].map((i) => paint(new THREE.CylinderGeometry(0.035, 0.07, 0.36, 4).rotateZ(-0.85).translate(0.21, 0.74, 0).rotateY(-i * 1.26), '#a87f58')), ...[0, 1, 2, 3, 4].map((i) => paint(new THREE.IcosahedronGeometry(0.19, 0).translate(Math.cos(i * 1.26) * 0.32, 0.86, Math.sin(i * 1.26) * 0.32), '#7d9a3a'))]
    case 'giraffe': return [paint(new THREE.BoxGeometry(0.42, 0.22, 0.2).translate(0, 0.5, 0), '#e8ae4a'), paint(new THREE.BoxGeometry(0.1, 0.6, 0.1).rotateZ(-0.3).translate(0.28, 0.82, 0), '#e8ae4a'), paint(new THREE.BoxGeometry(0.22, 0.1, 0.11).translate(0.42, 1.12, 0), '#c4833a'), ...[-0.15, 0.15].flatMap((x) => [-0.07, 0.07].map((z) => paint(new THREE.BoxGeometry(0.05, 0.42, 0.05).translate(x, 0.2, z), '#c4833a')))]
    case 'cabin': return [paint(up(new THREE.BoxGeometry(0.6, 0.36, 0.46), 0.18), '#8a5a34'), paint(new THREE.CylinderGeometry(0.42, 0.42, 0.7, 3).scale(1, 1, 0.75).rotateX(Math.PI / 2).rotateY(Math.PI / 2).translate(0, 0.5, 0), '#c4443a'), paint(new THREE.BoxGeometry(0.1, 0.32, 0.1).translate(0.18, 0.8, 0.1), '#8c9298')]
    case 'blossom': return [paint(up(new THREE.CylinderGeometry(0.05, 0.09, 0.45, 5), 0.22), '#5f4038'), ...[0, 1, 2].map((i) => paint(new THREE.IcosahedronGeometry(0.26, 0).translate(Math.cos(i * 2.1) * 0.17, 0.62 + i * 0.07, Math.sin(i * 2.1) * 0.17), green))]
    case 'torii': return [...[-0.3, 0.3].map((x) => paint(new THREE.CylinderGeometry(0.05, 0.06, 0.8, 6).translate(x, 0.4, 0), '#e0402e')), paint(new THREE.BoxGeometry(0.72, 0.07, 0.08).translate(0, 0.62, 0), '#e0402e'), paint(new THREE.BoxGeometry(1, 0.1, 0.14).translate(0, 0.83, 0), '#33262a')]
    case 'pagoda': return [0, 1, 2].flatMap((i) => [paint(up(new THREE.BoxGeometry(0.42 - i * 0.09, 0.26, 0.42 - i * 0.09), 0.13 + i * 0.36), '#f7ead2'), paint(up(new THREE.ConeGeometry(0.52 - i * 0.1, 0.17, 4).rotateY(Math.PI / 4), 0.33 + i * 0.36), '#b8382e')])
    case 'snowman': return [[0.28, 0.24], [0.2, 0.64], [0.14, 0.92]].map(([r, y]) => paint(up(new THREE.IcosahedronGeometry(r, 1), y), '#ffffff')).concat(paint(up(new THREE.CylinderGeometry(0.11, 0.16, 0.16, 8), 1.08), '#2c3440'), paint(new THREE.ConeGeometry(0.035, 0.2, 5).rotateZ(-Math.PI / 2).translate(0.2, 0.92, 0), '#ff8a2e'))
    case 'duck': return [paint(new THREE.SphereGeometry(0.34, 9, 6).scale(1.2, 0.8, 0.95).translate(0, 0.18, 0), '#ffd21f'), paint(new THREE.SphereGeometry(0.22, 8, 6).translate(0.22, 0.56, 0), '#ffd21f'), paint(new THREE.ConeGeometry(0.09, 0.2, 5).rotateZ(-Math.PI / 2).translate(0.5, 0.54, 0), '#ff7a1f')]
    case 'relic': return [paint(new THREE.BoxGeometry(0.6, 0.52, 0.5).rotateZ(0.22).translate(0, 0.24, 0), '#d8cdb0'), paint(new THREE.BoxGeometry(0.44, 0.34, 0.02).rotateZ(0.22).translate(-0.01, 0.27, 0.26), '#14210c'), paint(new THREE.BoxGeometry(0.1, 0.035, 0.02).rotateZ(0.22).translate(-0.12, 0.34, 0.275), '#c8ff1f')]
    // One, four, nine: the squares of the first three numbers.
    case 'monolith': return [paint(up(new THREE.BoxGeometry(0.44, 0.99, 0.11), 0.49), '#050507')]
    case 'teapot': return [paint(new THREE.SphereGeometry(0.3, 9, 6).scale(1.1, 0.9, 1.1).translate(0, 0.95, 0), '#f6f2ea'), paint(new THREE.CylinderGeometry(0.03, 0.08, 0.32, 5).rotateZ(-0.9).translate(0.42, 1.02, 0), '#f6f2ea'), paint(new THREE.TorusGeometry(0.14, 0.035, 5, 8, Math.PI).rotateZ(Math.PI / 2).translate(-0.3, 0.97, 0), '#f6f2ea'), paint(new THREE.SphereGeometry(0.06, 6, 4).translate(0, 1.26, 0), '#4a7fd0')]
    case 'sword': return [paint(new THREE.IcosahedronGeometry(0.36, 0).scale(1.1, 0.7, 0.9).translate(0, 0.14, 0), '#8c9298'), paint(new THREE.BoxGeometry(0.08, 0.6, 0.025).translate(0, 0.6, 0), '#eef4fa'), paint(new THREE.BoxGeometry(0.32, 0.055, 0.06).translate(0, 0.88, 0), '#e8b830'), paint(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 5).translate(0, 1, 0), '#7a3a2a')]
    case 'moai': return [paint(new THREE.BoxGeometry(0.36, 0.8, 0.34).translate(0, 0.4, 0), '#77756e'), paint(new THREE.BoxGeometry(0.4, 0.12, 0.42).translate(0, 0.72, 0.02), '#66645d'), paint(new THREE.BoxGeometry(0.1, 0.3, 0.14).translate(0, 0.52, 0.2), '#85837b'), paint(new THREE.BoxGeometry(0.22, 0.05, 0.05).translate(0, 0.27, 0.18), '#55534d')]
    case 'cat': return [paint(new THREE.SphereGeometry(0.28, 8, 6).scale(0.85, 1.2, 0.95).translate(0, 0.32, 0), '#22242a'), paint(new THREE.SphereGeometry(0.2, 8, 6).translate(0, 0.74, 0.05), '#22242a'), ...[-0.11, 0.11].flatMap((x) => [paint(new THREE.ConeGeometry(0.075, 0.17, 4).translate(x, 0.95, 0.03), '#22242a'), paint(new THREE.SphereGeometry(0.035, 5, 4).translate(x * 0.75, 0.77, 0.23), '#c8ff1f')]), paint(new THREE.CylinderGeometry(0.035, 0.045, 0.5, 5).rotateZ(1.1).translate(-0.34, 0.16, -0.1), '#22242a')]
    case 'fir': return [paint(up(new THREE.ConeGeometry(0.42, 0.5, 7), 0.34), '#1f7a4c'), paint(up(new THREE.ConeGeometry(0.32, 0.45, 7), 0.62), '#1f7a4c'), paint(up(new THREE.ConeGeometry(0.2, 0.38, 7), 0.9), '#1f7a4c'), paint(up(new THREE.OctahedronGeometry(0.11, 0), 1.14), '#ffe36a'), ...Array.from({ length: 9 }, (_, i) => paint(new THREE.SphereGeometry(0.045, 5, 4).translate(Math.cos(i * 2.4) * (0.36 - i * 0.03), 0.2 + i * 0.09, Math.sin(i * 2.4) * (0.36 - i * 0.03)), ['#ff5a4d', '#ffd24a', '#6fb8ff'][i % 3]))]
    case 'rock': return [paint(new THREE.IcosahedronGeometry(0.4, 0).scale(1, 0.6 + random() * 0.5, 0.8).translate(0, 0.12, 0), green)]
    case 'spike': return [paint(up(new THREE.ConeGeometry(0.2, 0.9, 5), 0.42).rotateZ((random() - 0.5) * 0.5), green)]
    case 'monument': return []
    case 'tower': {
      const h = 0.6 + random() * 0.8
      return [paint(up(new THREE.BoxGeometry(0.34, h, 0.34), h / 2), '#c9d6e2'), paint(up(new THREE.BoxGeometry(0.37, 0.05, 0.37), h * 0.7), '#7fe0d0')]
    }
  }
}

/** From a week before Christmas to Epiphany every planet has a tree. */
export const festive = (d: Date) => (d.getMonth() === 11 && d.getDate() >= 18) || (d.getMonth() === 0 && d.getDate() <= 6)

const v0 = new THREE.Color()

/** Ground, empty or not, and everything that stands on it, in one mesh. The radius is about 1. */
export function buildPlanet(board: Board, { countries: list, owner }: Land, world: World, dead: boolean, roads: [number, number][] = []): THREE.BufferGeometry {
  const seed = hash(board.id) % 9973, random = seeded(seed), { shape, corner, around, middle, near } = grid()
  const g = shape.clone(), p = g.getAttribute('position'), colors = new Float32Array(p.count * 3)
  const v = new THREE.Vector3(), c = new THREE.Color(), purposes = coloursOf(list, world.air, dead)
  const low = new THREE.Color(world.low), high = new THREE.Color(world.high), bare = world.surface(seed)
  const sea = dead ? undefined : world.sea, beach = new THREE.Color(sea?.beach), bed = new THREE.Color(sea?.color)
  const purposeOf = (o: number) => list[o].tile?.body.systemId
  // Steps from the coast: mountains stand inland.
  const inland = new Uint8Array(owner.length)
  let edge = middle.flatMap((_, f) => (owner[f] >= 0 && near[f].some((o) => owner[o] < 0) ? [f] : []))
  edge.forEach((f) => { inland[f] = 1 })
  for (let k = 2; k < 9 && edge.length; k++) edge = edge.flatMap((f) => near[f].filter((o) => owner[o] >= 0 && !inland[o] && (inland[o] = k)))
  const peak = (d: THREE.Vector3, k: number) => Math.min(1, k / 7) * Math.max(0, 1 - Math.abs(fbm(d.x * 3.2 + 5, d.y * 3.2, d.z * 3.2, seed) - 0.5) * 9)
  const relief = (d: THREE.Vector3, k: number) => 1.014 + fbm(d.x * 4 + 3, d.y * 4 + 3, d.z * 4 + 3, seed) * 0.035 + peak(d, k || 9) * 0.055
  /** Where two countries meet the ground is cut, so that each stands apart even in the colour of its neighbour. */
  const split = (faces: number[]) => faces.some((f) => owner[f] !== owner[faces[0]])
  // Heights by corner: neighbours must agree, or the ground would tear at the coast.
  const heights = new Float32Array(around.length)
  for (let i = 0; i < p.count; i++) {
    const id = corner[i]
    if (heights[id]) continue
    const faces = around[id]
    v.fromBufferAttribute(p, i)
    const held = owner[faces[0]] >= 0 && faces.every((f) => owner[f] >= 0)
    if (!held) { heights[id] = bare(v)[0]; continue }
    const from = Math.min(...faces.map((f) => inland[f] || 9)), land = relief(v, from)
    if (!sea) { heights[id] = split(faces) ? Math.max(1.006, land - 0.03) : Math.max(land, bare(v)[0]); continue }
    // A river between two purposes, and lakes well inside large countries.
    const river = faces.some((f) => purposeOf(owner[f]) !== purposeOf(owner[faces[0]]))
    const lake = from > 3 && fbm(v.x * 5 + 9, v.y * 5, v.z * 5, seed + 40) > 0.63 && v.angleTo(list[owner[faces[0]]].at) > 0.13
    heights[id] = river || lake ? 0.986 : split(faces) ? Math.max(1.006, land - 0.03) : land
  }
  const height = (f: number) => (heights[corner[f * 3]] + heights[corner[f * 3 + 1]] + heights[corner[f * 3 + 2]]) / 3
  const wet = (f: number) => !!sea && height(f) < 0.994
  /** Dry to its last corner, and so are its neighbours: what stands there does not hang over the water. */
  const above = (f: number) => !sea || [0, 1, 2].every((k) => heights[corner[f * 3 + k]] >= 1.003)
  const firm = (f: number) => above(f) && near[f].every(above)
  // Colour is purpose, so neighbours often share it. No two that touch get the same shade of it.
  const touching = list.map(() => new Set<number>()), tone: number[] = []
  owner.forEach((o, f) => { if (o >= 0) for (const n of near[f]) if (owner[n] >= 0 && owner[n] !== o) touching[o].add(owner[n]) })
  const tones = [0, 0.17, -0.12, 0.085, -0.06]
  list.forEach((_, i) => { tone[i] = tones.find((t) => ![...touching[i]].some((n) => tone[n] === t)) ?? 0 })
  const shades = new Float32Array(owner.length), wets = new Uint8Array(owner.length), cuts = new Uint8Array(owner.length), roofs: Roof[] = []
  for (let f = 0; f < owner.length; f++) {
    const o = owner[f], d = middle[f], shade = (hash(`${f}`) % 100) / 100 - 0.5
    if (o >= 0) {
      // `dye` gives it its colour.
      shades[f] = tone[o] + shade * 0.045 + peak(d, inland[f] || 9) * 0.07
      wets[f] = Number(wet(f))
      cuts[f] = Number(near[f].some((n) => owner[n] > o))
    } else {
      c.copy(low).lerp(high, THREE.MathUtils.clamp(bare(d)[1], 0, 1))
      // Sand, or whatever grows there, just above the water.
      if (sea && height(f) >= 0.994 && height(f) < 1.007) c.lerp(beach, 0.85)
      c.offsetHSL(0, 0, shade * 0.025)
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
  let shift: Roof['shift'] | undefined, home = 0
  const roofOf = (country: number, by: Roof['shift']) => { home = country; shift = by; roof.copy(purposes[country]).offsetHSL(...by) }
  const stood: { kind: Prop; low: number; owned: boolean }[] = []
  const stand = (f: number, kind: Prop, green: string, size: number, shape?: THREE.BufferGeometry[]) => {
    stood.push({ kind, low: Math.min(...[0, 1, 2].map((k) => heights[corner[f * 3 + k]])), owned: owner[f] >= 0 })
    // On the ground as it was built, which may be a slope.
    v.x = wet(f) ? 1.002 : height(f)
    q.setFromUnitVectors(up, middle[f]).multiply(spin.setFromAxisAngle(up, random() * 6.28))
    m.compose(middle[f].clone().multiplyScalar(v.x - (wet(f) ? 0 : 0.006)), q, new THREE.Vector3(size, size * 1.15, size))
    for (const s of shape ?? prop(kind, green, roof, random)) {
      parts.push(s.applyMatrix4(m))
      if (s.userData.roof && shift) roofs.push({ start: owners.length, count: s.getAttribute('position').count, country: home, shift })
      for (let k = s.getAttribute('position').count; k--;) owners.push(owner[f])
    }
  }
  /** A road stays on dry land for as long as that is not five times the way. Where it has to cross water it is a bridge, higher in the middle. */
  const path = (from: THREE.Vector3, to: THREE.Vector3) => {
    const all = route(from, to, (f) => (above(f) ? 1 : 5))
    // Every third step: faces zigzag, roads do not.
    const steps = all.map((_, k) => k).filter((k) => k % 3 === 0 || k === all.length - 1)
    const points = steps.map((k) => lift(all[k])), over = steps.map((k) => all.slice(Math.max(0, k - 2), k + 3).some((f) => !above(f)))
    const spans: [number, number][] = []
    for (let a = 0; a < over.length; a++) {
      if (!over[a]) continue
      let b = a
      while (over[b + 1]) b++
      const i = Math.max(0, a - 1), j = Math.min(points.length - 1, b + 1), n = j - i, low = points[i].length(), high = points[j].length(), rise = Math.min(0.03, points[i].distanceTo(points[j]) * 0.12)
      const level = (t: number) => low + (high - low) * t + Math.sin(t * Math.PI) * rise
      // Straight from bank to bank, unless a hill stands in the way.
      const straight = Array.from({ length: Math.max(0, n - 1) }, (_, k) => { const t = (k + 1) / n; return points[i].clone().lerp(points[j], t).setLength(level(t)) })
      const clear = straight.every((v) => { const d = v.clone().normalize(), f = middle.reduce((best, m, x) => (m.dot(d) > middle[best].dot(d) ? x : best), 0); return lift(f).length() < v.length() + 0.004 })
      for (let k = i + 1; k < j; k++) { if (clear) points[k].copy(straight[k - i - 1]); else points[k].setLength(Math.max(points[k].length(), level((k - i) / n))) }
      if (n) spans.push([i, j])
      a = b
    }
    return { points, spans }
  }
  const lift = (f: number) => middle[f].clone().multiplyScalar(Math.max(1, ...[0, 1, 2].map((k) => heights[corner[f * 3 + k]])) + 0.012)
  const faces: number[][] = list.map(() => []), empty: number[] = []
  owner.forEach((o, f) => { if (o < 0) empty.push(f); else if (firm(f) && near[f].every((n) => owner[n] === o)) faces[o].push(f) })
  const water = middle.flatMap((_, f) => (wet(f) && near[f].every(wet) ? [f] : [])), dry = world.gaseous ? [] : empty.filter(firm), sky = empty.filter((f) => !wet(f)), busy: THREE.Vector3[] = []
  const roomFor = (kind: string) => (afloat.has(kind) ? water : airborne.has(kind) ? sky : dry)
  const beacons: THREE.Vector3[] = [], keepers: number[] = [], sails: Mover[] = [], ways: Road[] = []
  // First what is seen from afar as well: landmarks, roads, and the sights of an empty land.
  const old = board.kind === 'node' ? elders(board.tiles).slice(0, world.monuments?.length ?? 0).map((t) => t.key) : []
  list.forEach((x, i) => {
    if (!x.tile || dead) return
    roofOf(i, [0.03, 0.15, -0.08])
    const room = Math.sqrt(x.share), near0 = [...faces[i]].sort((a, b) => middle[a].angleTo(x.at) - middle[b].angleTo(x.at)), taken = [x.at]
    if (old.includes(x.tile.key)) {
      const s = Math.min(0.13, 0.07 + room * 0.3), f = near0.find((f) => middle[f].angleTo(x.at) > s * 0.8) ?? near0.at(-1) ?? middle.reduce((best, _, f) => (owner[f] === i && (best < 0 || height(f) > height(best)) ? f : best), -1)
      // The smallest countries have no ground of their own all around: there, the highest.
      if (f >= 0) { taken.push(middle[f]); stand(f, 'monument', '', s, monument(world.monuments![old.indexOf(x.tile.key)]).map(([g, color]) => paint(g, color))) }
    }
    for (const { kind, size } of landmarksOf(x.tile).slice(0, Math.max(1, Math.round(room * 26)))) {
      const s = Math.min(0.15, 0.06 + room * 0.42) * size, f = near0.find((f) => taken.every((t) => t.angleTo(middle[f]) > s * 1.05))
      if (f === undefined) break
      taken.push(middle[f])
      stand(f, kind, '#ffffff', s)
      if (kind === 'windmill') sails.push({ country: i, matrix: m.clone() })
      if (kind === 'lighthouse') keepers.push(i), beacons.push(middle[f].clone().multiplyScalar(heights[corner[f * 3]] + s * 1.18))
    }
  })
  const built: Bridge[] = []
  for (const [from, to] of roads) if (!dead) {
    const { points: line, spans } = path(list[from].at, list[to].at)
    if (line.length > 1) ways.push({ from, to, points: line })
    const flat = new Map<string, number[]>(), add = (part: THREE.BufferGeometry) => { parts.push(part); for (let k = part.getAttribute('position').count; k--;) owners.push(from) }
    const kinds = spans.map(([i, j], n) => bridgeFor(line.slice(i + 1, j + 1).reduce((sum, p, k) => sum + p.distanceTo(line[i + k]), 0), hash(`${[list[from].key, list[to].key].sort().join()}/${n}`), built))
    for (let k = 0; k < line.length - 1; k++) {
      const a = line[k], b = line[k + 1], side = a.clone().cross(b.clone().sub(a)).normalize().multiplyScalar(HALF), n = spans.findIndex(([i, j]) => k >= i && k < j), color = n < 0 ? '#fff0c2' : deckColor(kinds[n])
      const quad = [a.clone().sub(side), b.clone().sub(side), b.clone().add(side), a.clone().sub(side), b.clone().add(side), a.clone().add(side)], xyz = flat.get(color) ?? []
      for (const q of quad) xyz.push(q.x, q.y, q.z)
      flat.set(color, xyz)
    }
    for (const [color, xyz] of flat) add(paint(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3)), color))
    spans.forEach(([i, j], n) => { for (const [g, color] of bridge(kinds[n], line.slice(i, j + 1))) add(paint(g, color)) })
  }
  if (!dead) for (const [kind, count, size] of world.sights) {
    const room = roomFor(kind), seen = Math.sqrt(room.length / owner.length)
    for (let n = Math.ceil(count * seen * 2.1), tries = n * 6; n > 0 && tries-- && room.length;) {
      const f = room[Math.floor(random() * room.length)]
      if (busy.some((b) => b.angleTo(middle[f]) < size * 1.3)) continue
      busy.push(middle[f])
      stand(f, kind, '#ffffff', size * (1.05 + random() * 0.5))
      n--
    }
  }
  if (!dead) for (const [kind, size] of [[world.egg, 0.085], [festive(new Date()) ? 'fir' : undefined, 0.13]] as const) {
    if (!kind) continue
    // Without free ground, in the largest country that has some.
    const free = roomFor(kind), land = free.length || afloat.has(kind) ? free : faces.reduce((a, b) => (b.length > a.length ? b : a), [])
    const room = land.filter((f) => busy.every((b) => b.angleTo(middle[f]) > 0.16)), f = room[Math.floor(random() * room.length)]
    if (f !== undefined) { busy.push(middle[f]); stand(f, kind, '#ffffff', size) }
  }
  const far = parts.reduce((n, x) => n + x.getAttribute('position').count, 0)
  list.forEach((x, i) => {
    const asleep = x.tile?.body.status === 'dormant', built = homes[hash(x.tile?.body.systemId ?? '') % homes.length]
    const kinds: [Prop, string][] = dead ? world.plants : !x.tile ? [['tower', '']] : asleep ? [['pine', '#eef8ff'], ['spike', '#eef8ff']] : [...world.plants, ...world.plants, [built, '']]
    roofOf(i, [0.04, 0.1, -0.14])
    for (let n = Math.min(x.tile ? 14 : 16, Math.round(x.share * (x.tile ? 170 : 80))); n-- && faces[i].length;) {
      const f = faces[i][Math.floor(random() * faces[i].length)]
      // The middle stays free, for the line to the name.
      if (middle[f].angleTo(x.at) > 0.08) stand(f, ...kinds[Math.floor(random() * kinds.length)], 0.052 + random() * 0.03)
    }
  })
  if (!dead && dry.length) for (let n = Math.round((world.wild * dry.length) / owner.length * 3); n--;) {
    const [kind, color] = world.plants[Math.floor(random() * world.plants.length)]
    roof.set(color)
    shift = undefined
    stand(dry[Math.floor(random() * dry.length)], kind, color, 0.04 + random() ** 2 * 0.06)
  }
  // Where lamps are lit at night, spread over each country and off its middle, which belongs to the name. Without `random`, which would move the trees.
  const towns = list.map((x, i) => {
    if (!x.tile || dead) return []
    const own = faces[i].length ? faces[i] : middle.flatMap((_, f) => (owner[f] === i && !wet(f) ? [f] : [])), out: number[] = []
    for (const f of [...own].sort((a, b) => hash(`${a}`) - hash(`${b}`))) {
      if (out.length >= Math.min(detail.light ? 8 : 18, 3 + x.share * 170)) break
      if ((own.length < 4 || middle[f].angleTo(x.at) > 0.05) && out.every((o) => middle[o].angleTo(middle[f]) > 0.035)) out.push(f)
    }
    return out.map((f) => middle[f].clone().multiplyScalar(height(f) + 0.012))
  })
  const merged = mergeGeometries(parts)!
  for (const x of parts) x.dispose()
  merged.userData = { stood, bare: far, beacons, towns, keepers, sails, roads: ways, deep: water.map((f) => middle[f]), owners: Int16Array.from(owners), base: (merged.getAttribute('color').array as Float32Array).slice(), dyes: { owner, shades, wets, cuts, roofs, bed, air: world.air, dead } }
  dye(merged, list)
  ;(merged.getAttribute('color').array as Float32Array).set((merged.userData as { base: Float32Array }).base)
  return merged
}

/** A roof, or what else has the colour of its country: its corners, and how far it is from that colour. */
interface Roof { start: number; count: number; country: number; shift: [number, number, number] }
interface Dyes { owner: Int16Array; shades: Float32Array; wets: Uint8Array; cuts: Uint8Array; roofs: Roof[]; bed: THREE.Color; air: string; dead: boolean }
const coloursOf = (list: Country[], air: string, dead: boolean) => list.map((x) => (x.tile || dead ? new THREE.Color(x.color) : new THREE.Color(x.color).lerp(v0.set(air), 0.5).offsetHSL(0, 0, -0.1)))
export const tintOf = (list: Country[]) => list.map((c) => c.color).join()

/** Gives the countries of a planet that stands their colours. To build it anew for that would stop the picture. `light` shows them. */
export function dye(planet: THREE.BufferGeometry, list: Country[]) {
  const { owner, shades, wets, cuts, roofs, bed, air, dead } = planet.userData.dyes as Dyes, base = (planet.userData.base as Float32Array).slice()
  const colours = coloursOf(list, air, dead), c = new THREE.Color()
  for (let f = 0; f < owner.length; f++) {
    if (owner[f] < 0) continue
    c.copy(colours[owner[f]]).offsetHSL(0, 0, shades[f])
    // A dark line where two countries meet, since neighbours often share a colour.
    if (wets[f]) c.lerp(bed, 0.75)
    else if (cuts[f]) c.multiplyScalar(0.42)
    for (let i = f * 9; i < f * 9 + 9; i += 3) c.toArray(base, i)
  }
  for (const { start, count, country, shift } of roofs) {
    c.copy(colours[country]).offsetHSL(...shift)
    for (let i = start; i < start + count; i++) c.toArray(base, i * 3)
  }
  Object.assign(planet.userData, { base, tint: tintOf(list) })
}

/** Gives every country its light, 1 being its own colour. The first value is for the sea and free ground. `share` is how far the ground is from the colours it had, `from`, to its own. */
export function light(planet: THREE.BufferGeometry, glow: Float32Array, from?: Float32Array, share = 1) {
  const { owners, base } = planet.userData as { owners: Int16Array; base: Float32Array }, old = share < 1 && from?.length === base.length ? from : base
  const color = planet.getAttribute('color') as THREE.BufferAttribute, out = color.array as Float32Array
  for (let i = 0, j = 0; i < owners.length; i++) {
    const k = glow[owners[i] + 1]
    for (const end = j + 3; j < end; j++) out[j] = (old[j] + (base[j] - old[j]) * share) * k
  }
  color.needsUpdate = true
}
