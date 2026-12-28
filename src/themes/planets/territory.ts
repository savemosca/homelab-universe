import * as THREE from 'three'
import { detail } from '../../core/detail.ts'
import { fbm, hash, seeded } from '../../../shared/rules/random.ts'

const DETAIL = { full: 26, light: 16 }

/** The faces every planet is made of, and which of them touch. */
function makeGrid(steps: number) {
  const shape = new THREE.IcosahedronGeometry(1, steps).deleteAttribute('uv') as THREE.BufferGeometry
  const p = shape.getAttribute('position'), n = p.count / 3
  const ids = new Map<string, number>(), corner = new Int32Array(p.count), around: number[][] = []
  const middle: THREE.Vector3[] = [], size = new Float64Array(n), v = new THREE.Vector3(), w = new THREE.Vector3()
  let whole = 0
  for (let f = 0; f < n; f++) {
    const m = new THREE.Vector3()
    for (let i = f * 3; i < f * 3 + 3; i++) {
      v.fromBufferAttribute(p, i)
      const key = `${Math.round(v.x * 1e4)},${Math.round(v.y * 1e4)},${Math.round(v.z * 1e4)}`
      let id = ids.get(key)
      if (id === undefined) { ids.set(key, (id = ids.size)); around.push([]) }
      corner[i] = id
      around[id].push(f)
      m.add(v)
    }
    middle.push(m.normalize())
    const a = new THREE.Vector3().fromBufferAttribute(p, f * 3)
    v.fromBufferAttribute(p, f * 3 + 1).sub(a); w.fromBufferAttribute(p, f * 3 + 2).sub(a)
    whole += size[f] = v.cross(w).length()
  }
  const near = middle.map((_, f) => {
    const seen = new Map<number, number>()
    for (let i = f * 3; i < f * 3 + 3; i++) for (const o of around[corner[i]]) if (o !== f) seen.set(o, (seen.get(o) ?? 0) + 1)
    return [...seen].filter(([, k]) => k === 2).map(([o]) => o)
  })
  return { shape, corner, around, middle, near, size: size.map((s) => s / whole) }
}
const made: Partial<Record<keyof typeof DETAIL, ReturnType<typeof makeGrid>>> = {}
export const grid = () => { const k = detail.light ? 'light' : 'full'; return (made[k] ??= makeGrid(DETAIL[k])) }

/** Something that needs a share of the surface, next to others of its group. */
export interface Claim { key: string; group: string; share: number }

class Heap {
  private items: [number, number, number][] = []
  get size() { return this.items.length }
  push(item: [number, number, number]) {
    const a = this.items
    let i = a.push(item) - 1
    while (i) { const up = (i - 1) >> 1; if (a[up][0] <= a[i][0]) break; [a[up], a[i]] = [a[i], a[up]]; i = up }
  }
  pop() {
    const a = this.items, top = a[0], last = a.pop()!
    if (a.length) {
      a[0] = last
      for (let i = 0; ;) { let k = i * 2 + 1; if (k >= a.length) break; if (k + 1 < a.length && a[k + 1][0] < a[k][0]) k++; if (a[i][0] <= a[k][0]) break; [a[k], a[i]] = [a[i], a[k]]; i = k }
    }
    return top
  }
}

/** The cheapest way over the ground, face by face. `cost` of a face is 1 or more: how many times its length a step on it counts. */
export function route(from: THREE.Vector3, to: THREE.Vector3, cost: (face: number) => number): number[] {
  const { middle, near } = grid(), at = (d: THREE.Vector3) => middle.reduce((best, m, i) => (m.dot(d) > middle[best].dot(d) ? i : best), 0)
  const start = at(from), end = at(to), spent = new Float64Array(middle.length).fill(Infinity), back = new Int32Array(middle.length).fill(-1), done = new Uint8Array(middle.length), open = new Heap()
  spent[start] = 0
  open.push([0, start, 0])
  while (open.size) {
    const f = open.pop()[1]
    if (f === end) break
    if (done[f]) continue
    done[f] = 1
    for (const n of near[f]) {
      const sum = spent[f] + middle[f].angleTo(middle[n]) * cost(n)
      if (sum < spent[n]) { spent[n] = sum; back[n] = f; open.push([sum + middle[n].angleTo(middle[end]), n, 0]) }
    }
  }
  const line = [end]
  while (line[0] !== start && back[line[0]] >= 0) line.unshift(back[line[0]])
  return line
}

/** Neighbours in one group form a continent; a very large group forms several. */
function continents(claims: Claim[]): Claim[][] {
  const groups = new Map<string, Claim[]>()
  for (const c of claims) groups.set(c.group, [...(groups.get(c.group) ?? []), c])
  return [...groups.values()].flatMap((all) => {
    const total = all.reduce((n, c) => n + c.share, 0), parts = Math.max(1, Math.min(all.length, Math.ceil(total / 0.24)) || 1)
    const out = Array.from({ length: parts }, () => ({ total: 0, list: [] as Claim[] }))
    for (const c of [...all].sort((a, b) => b.share - a.share || (a.key < b.key ? -1 : 1))) { const least = out.reduce((a, b) => (b.total < a.total ? b : a)); least.list.push(c); least.total += c.share }
    return out.map((o) => o.list)
  })
}

let along = new Float64Array(0)
/** Cuts land among countries: in two, across its length, again and again. The cuts wander. */
function divide(land: number[], list: { index: number; share: number }[], owner: Int16Array, seed: number) {
  if (!land.length) return
  if (list.length === 1) { for (const f of land) owner[f] = list[0].index; return }
  const { middle, size } = grid(), total = list.reduce((n, c) => n + c.share, 0)
  let cut = 1, sum = list[0].share
  while (cut < list.length - 1 && sum + list[cut].share / 2 < total / 2) sum += list[cut++].share
  const centre = new THREE.Vector3()
  for (const f of land) centre.addScaledVector(middle[f], size[f])
  centre.normalize()
  const side = new THREE.Vector3(Math.abs(centre.y) > 0.9 ? 1 : 0, Math.abs(centre.y) > 0.9 ? 0 : 1, 0).cross(centre).normalize(), other = new THREE.Vector3().crossVectors(centre, side)
  let axis = side, widest = -1
  for (let i = 0; i < 6; i++) {
    const a = side.clone().multiplyScalar(Math.cos((i / 6) * Math.PI)).addScaledVector(other, Math.sin((i / 6) * Math.PI))
    let spread = 0
    for (const f of land) spread += middle[f].dot(a) ** 2
    if (spread > widest) { widest = spread; axis = a }
  }
  // One value for each face of the grid, which is sorted by before the next cut writes its own.
  const at = (along = along.length === middle.length ? along : new Float64Array(middle.length))
  for (const f of land) { const d = middle[f]; at[f] = d.dot(axis) + (fbm(d.x * 4 + 7, d.y * 4, d.z * 4, seed) - 0.5) * 0.34 }
  const sorted = [...land].sort((a, b) => at[a] - at[b]), room = land.reduce((n, f) => n + size[f], 0) * (sum / total)
  let k = 0
  for (let got = 0; k < sorted.length - 1 && (got += size[sorted[k]]) < room; k++);
  divide(sorted.slice(0, k + 1), list.slice(0, cut), owner, seed + 1)
  divide(sorted.slice(k + 1), list.slice(cut), owner, seed + 2)
}

/**
 * Shares out the surface: continents grow from places far from each other, with ragged coasts, and are then cut into
 * countries. `late` come after everybody else and settle in what is left. Returns the claim of every face, or -1.
 */
export function settle(claims: Claim[], late: Claim[], seed: number): Int16Array {
  const { middle, near, size } = grid(), n = middle.length
  const owner = new Int16Array(n).fill(-1), land = new Int16Array(n).fill(-1), random = seeded(seed)
  const all = [...claims, ...late], index = new Map(all.map((c, i) => [c.key, i])), centres: THREE.Vector3[] = []
  let first = 0
  for (const wave of [claims, late]) {
    const parts = continents(wave).map((list) => ({ list, share: list.reduce((s, c) => s + c.share, 0), got: 0, faces: [] as number[] })).sort((a, b) => b.share - a.share)
    const heap = new Heap()
    const cost = (f: number, part: number) => {
      const d = middle[f], o = (first + part) * 13.7
      return d.angleTo(centres[first + part]) / Math.sqrt(parts[part].share + 0.004) + (fbm(d.x * 2.6 + o, d.y * 2.6, d.z * 2.6, seed) - 0.5) * 5 + (fbm(d.x * 8, d.y * 8 + o, d.z * 8, seed) - 0.5) * 1.6
    }
    parts.forEach((_, i) => {
      // Of many free places, the one farthest from the other continents.
      let best = -1, far = -1
      for (let k = 0; k < 40; k++) {
        const f = Math.floor(random() * n)
        if (land[f] >= 0) continue
        const d = centres.length ? Math.min(...centres.map((c) => c.angleTo(middle[f]))) : 1
        if (d > far) { far = d; best = f }
      }
      if (best < 0) best = Math.max(0, land.indexOf(-1))
      centres.push(middle[best])
      heap.push([0, best, i])
    })
    const grow = () => {
      while (heap.size) {
        const [, f, i] = heap.pop(), part = parts[i]
        if (land[f] >= 0 || part.got >= part.share) continue
        land[f] = first + i
        part.got += size[f]
        part.faces.push(f)
        for (const o of near[f]) if (land[o] < 0) heap.push([cost(o, i), o, i])
      }
    }
    grow()
    // One that was shut in goes on overseas.
    parts.forEach((part, i) => {
      for (let tries = 0; part.share - part.got > 0.002 && tries < 30; tries++) {
        let best = -1, least = Infinity
        for (let f = 0; f < n; f++) if (land[f] < 0) { const c = cost(f, i); if (c < least) { least = c; best = f } }
        if (best < 0) break
        heap.push([0, best, i])
        grow()
      }
    })
    parts.forEach((part) => divide(part.faces, part.list.map((c) => ({ index: index.get(c.key)!, share: c.share })), owner, seed + hash(part.list[0].group) % 997))
    first += parts.length
  }
  return owner
}
