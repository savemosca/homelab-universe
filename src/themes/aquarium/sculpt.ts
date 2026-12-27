import * as THREE from 'three'
import type { P } from './solid.ts'

/** Clay: round pieces that run into one another, and a skin over all of them. For bodies, which a heap of separate shapes never looks like. */
export interface Lump { a: P; b: P; ra: number; rb: number; by?: P; turn?: THREE.Quaternion; soft: number; cut?: boolean; mid: THREE.Vector3; far: number }
const v = new THREE.Vector3()
export class Clay {
  lumps: Lump[] = []
  /** From `a` to `b`, with a radius at either end. */
  bone(a: P, b: P, ra: number, rb = ra, soft = 0.03) { const mid = new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); this.lumps.push({ a, b, ra, rb, soft, mid, far: mid.distanceTo(v.set(...a)) + Math.max(ra, rb) }); return this }
  /** An egg with three radii, turned by angles. */
  egg(a: P, by: P, soft = 0.03, turn: P = [0, 0, 0], cut = false) { this.lumps.push({ a, b: a, ra: 0, rb: 0, by, soft, cut, turn: turn.some(Boolean) ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)).invert() : undefined, mid: new THREE.Vector3(...a), far: Math.max(...by) }); return this }
  /** The same on both sides. */
  eggs([x, y, z]: P, by: P, soft = 0.03, [rx, ry, rz]: P = [0, 0, 0], cut = false) { return this.egg([x, y, z], by, soft, [rx, ry, rz], cut).egg([-x, y, z], by, soft, [rx, -ry, -rz], cut) }
  /** Turns what came after the first `from` lumps about a point. */
  spin(from: number, q: THREE.Quaternion, about: P) {
    const o = new THREE.Vector3(...about), back = q.clone().invert(), to = (p: P): P => v.set(...p).sub(o).applyQuaternion(q).add(o).toArray() as P
    for (const l of this.lumps.slice(from)) { const same = l.a === l.b; l.a = to(l.a); l.b = same ? l.a : to(l.b); l.mid.sub(o).applyQuaternion(q).add(o); if (l.by) l.turn = (l.turn ?? new THREE.Quaternion()).clone().multiply(back) }
    return this
  }
  /** How far a point is from the skin: less than nothing inside. */
  at(x: number, y: number, z: number): number {
    let d = 10
    for (const l of this.lumps) {
      const mx = x - l.mid.x, my = y - l.mid.y, mz = z - l.mid.z, near = Math.sqrt(mx * mx + my * my + mz * mz) - l.far
      if (l.cut ? near > l.soft - d : near > d + l.soft) continue
      let q: number
      if (l.by) { v.set(mx, my, mz); if (l.turn) v.applyQuaternion(l.turn); const [a, b, c] = l.by, k = Math.hypot(v.x / a, v.y / b, v.z / c), g = Math.hypot(v.x / (a * a), v.y / (b * b), v.z / (c * c)); q = g < 1e-6 ? -Math.min(a, b, c) : (k * (k - 1)) / g }
      else { const ex = l.b[0] - l.a[0], ey = l.b[1] - l.a[1], ez = l.b[2] - l.a[2], px = x - l.a[0], py = y - l.a[1], pz = z - l.a[2], t = Math.min(1, Math.max(0, (px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez || 1))); q = Math.hypot(px - ex * t, py - ey * t, pz - ez * t) - (l.ra + (l.rb - l.ra) * t) }
      const h = Math.max(0, l.soft - Math.abs(d + (l.cut ? q : -q))) / l.soft, round = h * h * l.soft * 0.25
      d = l.cut ? Math.max(d, -q) + round : Math.min(d, q) - round
    }
    return d
  }
  /** The skin between two corners, on a grid of `cell`: one point in every cell that it passes through. */
  skin(low: P, high: P, cell: number): THREE.BufferGeometry {
    const [nx, ny, nz] = low.map((l, i) => Math.ceil((high[i] - l) / cell) + 1), f = new Float32Array(nx * ny * nz), id = (i: number, j: number, k: number) => i + nx * (j + ny * k), B = 4
    // Whole blocks far from the skin are measured once.
    for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
      const m = this.at(low[0] + (i + 1.5) * cell, low[1] + (j + 1.5) * cell, low[2] + (k + 1.5) * cell), far = Math.abs(m) > cell * 6
      for (let c = k; c < Math.min(nz, k + B); c++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) f[id(a, b, c)] = far ? m : this.at(low[0] + a * cell, low[1] + b * cell, low[2] + c * cell)
    }
    const spot = new Int32Array(f.length).fill(-1), pos: number[] = [], index: number[] = []
    for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
      let n = 0, x = 0, y = 0, z = 0
      for (const [a, b] of EDGES) { const p = f[id(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))], q = f[id(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))]; if (p < 0 === q < 0) continue; const t = p / (p - q); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++ }
      if (n) { spot[id(i, j, k)] = pos.length / 3; pos.push(low[0] + (i + x / n) * cell, low[1] + (j + y / n) * cell, low[2] + (k + z / n) * cell) }
    }
    const step = [1, nx, nx * ny]
    for (let k = 1; k + 1 < nz; k++) for (let j = 1; j + 1 < ny; j++) for (let i = 1; i + 1 < nx; i++) { const o = id(i, j, k), inside = f[o] < 0; for (let a = 0; a < 3; a++) { if (inside === f[o + step[a]] < 0) continue; const u = step[(a + 1) % 3], w = step[(a + 2) % 3], [p, q, r, s] = [spot[o - u - w], spot[o - w], spot[o], spot[o - u]]; if (Math.min(p, q, r, s) < 0) continue; if (inside) index.push(p, q, r, p, r, s); else index.push(p, r, q, p, s, r) } }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); return g
  }
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const
