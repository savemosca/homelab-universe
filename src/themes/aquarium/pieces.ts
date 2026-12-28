import * as THREE from 'three'

/**
 * Cuts a large shape of flat faces into pieces that stand side by side, so that only those in view have to be drawn. Each
 * corner also gets `mid`: the middle of its face, and how far the face reaches from there in the water, where the shape is
 * `grow` times as large. See `wet` in `water.ts`.
 */
export function pieces(whole: THREE.BufferGeometry, grow = 1, across = 3): THREE.BufferGeometry[] {
  const g = whole.index ? whole.toNonIndexed() : whole, p = g.getAttribute('position'), v = new THREE.Vector3(), a = new THREE.Vector3(), box = new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute), size = box.getSize(new THREE.Vector3())
  const cell = Math.max(size.x, size.z) / across + 1e-6, mids = new Float32Array(p.count * 4), sorted = new Map<number, number[]>()
  for (let f = 0; f < p.count; f += 3) {
    a.set(0, 0, 0)
    for (let i = f; i < f + 3; i++) a.addScaledVector(v.fromBufferAttribute(p, i), 1 / 3)
    let far = 0
    for (let i = f; i < f + 3; i++) far = Math.max(far, a.distanceTo(v.fromBufferAttribute(p, i)))
    for (let i = f; i < f + 3; i++) mids.set([a.x, a.y, a.z, far * grow], i * 4)
    const key = Math.floor((a.x - box.min.x) / cell) * across * 2 + Math.floor((a.z - box.min.z) / cell)
    const list = sorted.get(key)
    if (list) list.push(f); else sorted.set(key, [f])
  }
  const pick = (from: ArrayLike<number>, n: number, faces: number[]) => {
    const out = new Float32Array(faces.length * 3 * n)
    faces.forEach((f, at) => { for (let k = 0; k < 3 * n; k++) out[at * 3 * n + k] = from[f * n + k] })
    return new THREE.BufferAttribute(out, n)
  }
  const out = [...sorted.values()].map((faces) => {
    const piece = new THREE.BufferGeometry().setAttribute('mid', pick(mids, 4, faces))
    // Flat faces need no normals: the picture works them out.
    for (const name of ['position', 'color']) { const from = g.getAttribute(name); piece.setAttribute(name, pick(from.array, from.itemSize, faces)) }
    piece.computeBoundingSphere()
    return piece
  })
  if (g !== whole) g.dispose()
  return out
}

/** The same shape with fewer faces, for whoever is too small on the screen to tell: corners that are close together become one. */
export function coarse(whole: THREE.BufferGeometry, across = 9): THREE.BufferGeometry {
  const g = whole.index ? whole.toNonIndexed() : whole, p = g.getAttribute('position'), size = new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute).getSize(new THREE.Vector3()), cell = Math.max(size.x, size.y, size.z) / across
  // A flat animal, such as the manta, keeps its thickness: along that way the cells are smaller.
  const [cx, cy, cz] = size.toArray().map((s) => Math.min(cell, s / 3 || cell))
  const groups = new Map<string, number[]>(), of: number[][] = []
  for (let i = 0; i < p.count; i++) {
    const key = `${Math.round(p.getX(i) / cx)},${Math.round(p.getY(i) / cy)},${Math.round(p.getZ(i) / cz)}`
    let group = groups.get(key)
    if (!group) groups.set(key, (group = [0, 0, 0, 0]))
    group[0] += p.getX(i); group[1] += p.getY(i); group[2] += p.getZ(i); group[3]++
    of.push(group)
  }
  // What is thinner than a cell, such as a tusk or a bill, would shrink to a line and vanish. It stays as it was.
  const keep: number[] = [], solid = new Set<number[]>(), line = new Set<number[]>(), thin = new Set<number>()
  const kinds = Array.from({ length: p.count / 3 }, (_, f) => new Set(of.slice(f * 3, f * 3 + 3)))
  for (const k of kinds) if (k.size > 1) for (const group of k) (k.size === 3 ? solid : line).add(group)
  kinds.forEach((k, n) => {
    const f = n * 3, fine = k.size < 3 && [...k].some((group) => line.has(group) && !solid.has(group))
    // Where it meets the rest it takes the corner of the rest, so that no gap opens.
    if (fine) for (let i = f; i < f + 3; i++) if (!solid.has(of[i])) thin.add(i)
    if (fine || k.size === 3) keep.push(f, f + 1, f + 2)
  })
  const out = new THREE.BufferGeometry()
  for (const name of Object.keys(g.attributes)) {
    const from = g.getAttribute(name), n = from.itemSize, to = new Float32Array(keep.length * n)
    keep.forEach((i, at) => { for (let k = 0; k < n; k++) to[at * n + k] = name === 'position' && !thin.has(i) ? of[i][k] / of[i][3] : from.array[i * n + k] })
    out.setAttribute(name, new THREE.BufferAttribute(to, n))
  }
  if (g !== whole) g.dispose()
  return out
}
