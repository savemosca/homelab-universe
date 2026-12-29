import * as THREE from 'three'
import { fbm, seeded } from '../../../shared/rules/random.ts'
import { detail } from '../../core/detail.ts'
import { amphora } from './jar.ts'
import { bottom, level, type Bay } from './bay.ts'
import { archOf, grotto, ROWS, type Post } from './course.ts'
import { ARCH, beside, CAVE, caveWide, grounds, lampsBehind, standing } from './solids.ts'
import { shaded, Solid, type Coat, type P } from './solid.ts'
import { extent, hang, picture, PICTURED, wordsOf, type Sign } from './neon.ts'

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d), tube = (a: number, b: number, h: number, n = 7) => new THREE.CylinderGeometry(a, b, h, n), rock = (r: number, n = 0) => new THREE.IcosahedronGeometry(r, n)
const c = (hex: string): Coat => [hex, 0]

/** The sand as it is drawn, in flat faces, by the bay it lies in. */
const sands = new WeakMap<Bay, (x: number, z: number) => number | undefined>()
/** How high the sand is that one sees there. Between two corners of a face it is not where `bottom` says. */
export const sandAt = (bay: Bay, x: number, z: number) => sands.get(bay)?.(x, z) ?? bottom(x, z, bay.wreck)
/** `p`: the corners of a plane of `nx` by `nz` cells, each moved by less than half a cell. */
function faces(p: ArrayLike<number>, nx: number, nz: number, wide: number, deep: number, back: number) {
  const w = nx + 1, on = (a: number, b: number, c: number, x: number, z: number) => {
    const ax = p[a * 3], az = p[a * 3 + 2], bx = p[b * 3] - ax, bz = p[b * 3 + 2] - az, cx = p[c * 3] - ax, cz = p[c * 3 + 2] - az, d = bx * cz - cx * bz, u = ((x - ax) * cz - cx * (z - az)) / d, v = (bx * (z - az) - (x - ax) * bz) / d
    return u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 ? p[a * 3 + 1] + u * (p[b * 3 + 1] - p[a * 3 + 1]) + v * (p[c * 3 + 1] - p[a * 3 + 1]) : undefined
  }
  return (x: number, z: number) => {
    const i = Math.floor(((x + wide / 2) / wide) * nx), j = Math.floor(((z - back) / deep) * nz)
    for (let m = Math.max(0, j - 1); m <= Math.min(nz - 1, j + 1); m++) for (let n = Math.max(0, i - 1); n <= Math.min(nx - 1, i + 1); n++) {
      const a = m * w + n, y = on(a, a + w, a + 1, x, z) ?? on(a + w, a + w + 1, a + 1, x, z)
      if (y !== undefined) return y
    }
  }
}

/** Sand to the glass, with dunes and stones, and weeds at the sides. */
export function buildFloor(bay: Bay) {
  const { tank, half, wreck } = bay
  const deep = tank.front - tank.back, step = detail.light ? 3.4 : 1.7, nx = Math.round((tank.x * 2) / step), nz = Math.round(deep / step), g = new THREE.PlaneGeometry(tank.x * 2, deep, nx, nz).rotateX(-Math.PI / 2).translate(0, 0, (tank.front + tank.back) / 2)
  const p = g.getAttribute('position'), r = seeded(77), tint = new THREE.Color(), inner = (x: number, z: number) => Math.abs(x) < tank.x - 0.1 && z < tank.front - 0.1 && z > tank.back + 0.1
  for (let i = 0; i < p.count; i++) { const e = inner(p.getX(i), p.getZ(i)) ? step * 0.5 : 0, x = p.getX(i) + (r() - 0.5) * e, z = p.getZ(i) + (r() - 0.5) * e; p.setXYZ(i, x, bottom(x, z, wreck), z) }
  sands.set(bay, faces(p.array.slice(), nx, nz, tank.x * 2, deep, tank.back))
  const flat = g.toNonIndexed(), q = flat.getAttribute('position'), colors = new Float32Array(q.count * 3)
  for (let f = 0; f < q.count; f += 3) { tint.set('#8cb0b8').multiplyScalar(0.46 + r() * 0.07 + Math.min(0.12, Math.max(-0.22, (q.getY(f) - level(q.getZ(f))) * 0.07))); for (let k = 0; k < 3; k++) tint.toArray(colors, (f + k) * 3) }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3)); flat.computeVertexNormals(); g.dispose()
  // Behind the front glass one sees what the bottom is made of, in layers. Only from the room.
  const cut = new Solid(), N = 60
  for (let i = 0; i < N; i++) { const x = (k: number) => (k / N) * tank.x * 2 - tank.x, y = (k: number, layer: number) => { const top = bottom(x(k), tank.front, wreck) + 0.6; return top + (tank.floor - top) * layer }; for (const [k, hex] of ['#c9b487', '#a98f68', '#6f6a5c'].entries()) cut.fan([[x(i), y(i, k / 3), tank.front - 0.2], [x(i), y(i, (k + 1) / 3), tank.front - 0.2], [x(i + 1), y(i + 1, (k + 1) / 3), tank.front - 0.2], [x(i + 1), y(i + 1, k / 3), tank.front - 0.2]], c(hex)) }
  // Nothing grows through anything else, nor where the diver walks.
  const taken: { x: number; z: number; r: number }[] = [...grounds(bay), ...lampsBehind(bay).map((p) => ({ ...p, r: 0.6 }))], { walk, carry } = standing(bay)
  const free = (x: number, z: number, need = 0.5) => (!wreck || Math.hypot((x - wreck.x) * 0.7, z - wreck.z) > 11) && taken.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + need) && Math.hypot((x - walk.x) / (walk.rx + 2.4 + need), (z - walk.z) / (walk.rz + 2.2 + need)) > 1 && !(Math.abs(z - carry.z) < 1.4 + need && x < carry.from + 2 && x > carry.to - 2)
  const weeds = new Solid(), stones = new Solid()
  for (let i = 0; i < (detail.light ? 70 : 150); i++) {
    const x = (r() * 2 - 1) * Math.min(tank.x - 3, half.x + 26), z = tank.back + 3 + r() * (half.z * 2 + 40), y = bottom(x, z, wreck), edge = Math.abs(x) > half.x + 2
    // Before the shoals and the city it stays bare.
    if (!free(x, z, edge ? 1.6 : 0.6) || (!edge && i % 5)) continue
    taken.push({ x, z, r: edge ? 1.4 : 0.5 })
    if (i % 4 === 0) { const k = 0.4 + r() * (edge ? 2.6 : 0.4); stones.add(rock(k, 1).scale(1, 0.7, 1).rotateY(r() * 6).translate(x, y, z), c(i % 8 ? '#54686c' : '#6b7f7d')); continue }
    // Tall forests only at the edges, where they hide nothing.
    const blades = 3 + Math.floor(r() * 4), high = edge ? 4 + r() * 8 : 0.5 + r() * 0.7, hue = ['#2f8f6a', '#3fae72', '#7aa84a', '#a8563f'][Math.floor(r() * 4)]
    for (let b = 0; b < blades; b++) { const a = r() * 6.28, w = high * 0.035 + 0.07, bx = x + Math.cos(a) * w * 5, bz = z + Math.sin(a) * w * 5, h = high * (0.7 + r() * 0.4), n = 5; for (let k = 0; k < n; k++) { const at = (j: number, side: number): P => [bx + Math.cos(a) * side * w * (1 - j / (n + 0.5)) + Math.sin(j * 1.4 + b) * w, (j / n) * h, bz + Math.sin(a) * side * w * (1 - j / (n + 0.5))]; weeds.lift(Math.min(y, bottom(bx, bz, wreck)) - 0.12).fan([at(k, -1), at(k, 1), at(k + 1, 1), at(k + 1, -1)], c(hue), ([, q]) => [0.012 * q * q, 0, 0]) } }
  }
  /** Between the eye, when it looks to a side, and what stands there. */
  const before = (x: number, z: number) => bay.behind !== undefined && Math.abs(x) < 47 && Math.abs(z - beside(bay)) < 14
  // From here to the front glass one looks over it, and passes it on the way in: a garden, with what is left of a temple.
  const garden = new Solid(), put = (g: THREE.BufferGeometry, hex: string, x: number, y: number, z: number, turn = 0) => garden.add(g.rotateY(turn).translate(x, y, z), c(hex)), hues = ['#ff8f6b', '#e86f8f', '#b68cf0', '#ffc65c', '#5fd0c0']
  // Reefs along both sides, outside of what one sees from the place of the overview: they frame the way in, and hide nobody.
  for (let i = 0; i < (detail.light ? 14 : 30); i++) {
    const side = i % 2 ? 1 : -1, z = half.z + 8 + (Math.floor(i / 2) / (detail.light ? 7 : 15)) * (tank.front - half.z - 16) + r() * 3, clear = Math.max(half.x * 0.42, (bay.eye * 1.25 - z) * 0.62), x = side * Math.min(tank.x - 4, clear + 2 + r() * (tank.x - clear)), big = 1.6 + r() * 2.2
    if (!free(x, z, big * 1.5) || before(x, z) || (bay.behind && z > bay.behind - 20 && Math.abs(x) < 34)) continue
    taken.push({ x, z, r: big * 1.5 })
    for (let n = 0; n < 5; n++) { const k = big * (1 - n * 0.13), dx = (r() - 0.5) * big * 1.7, dz = (r() - 0.5) * big * 1.5, y = bottom(x + dx, z + dz, wreck) + n * big * 0.36; put(rock(k, 1).scale(1.15, 0.72, 1), ['#54686c', '#6b7f7d', '#4a5d62', '#5f7e6e'][n % 4], x + dx, y, z + dz, r() * 6.28)
      for (let q = 0; q < 3; q++) { const a = r() * 6.28, cx = x + dx + Math.cos(a) * k * 0.6, cz = z + dz + Math.sin(a) * k * 0.6, cy = y + k * 0.45, hue = hues[Math.floor(r() * hues.length)], h = 0.7 + r() * 1.5
        if (q === 0) for (let b = 0; b < 5; b++) put(tube(0.07, 0.16, h, 5).translate(0, h / 2, 0).rotateZ(0.2 + r() * 0.5).rotateY((b / 5) * 6.28), hue, cx, cy, cz)
        else if (q === 1) for (let b = 0; b < 3; b++) put(new THREE.CylinderGeometry(0.34, 0.2, h, 7, 1, true).translate(0, h / 2, 0), hue, cx + (r() - 0.5) * 0.9, cy, cz + (r() - 0.5) * 0.9)
        else { put(new THREE.CylinderGeometry(0.9 + r() * 0.5, 0.15, 0.22, 8), hue, cx, cy + 0.6, cz); put(tube(0.12, 0.2, 0.7, 5), hue, cx, cy + 0.25, cz) } } }
  }
  for (let i = 0; i < (detail.light ? 70 : 190); i++) {
    const x = (r() * 2 - 1) * (tank.x - 4), z = half.z + 6 + r() * Math.max(4, tank.front - half.z - 11), side = before(x, z) ? 0.4 : Math.min(1, Math.abs(x) / half.x), y = bottom(x, z, wreck) - 0.1, k = 0.7 + r() * 0.8 + side * 0.9, hue = hues[Math.floor(r() * hues.length)], turn = r() * 6.28, need = [k * 0.8, k * 0.8, k * 0.8, k * 0.75, k * 1.2, k * 1.2, i % 2 ? 1.3 : 2.4][i % 9] ?? 0.7
    if (!free(x, z, need)) continue
    taken.push({ x, z, r: need })
    switch (i % 9) {
      case 0: case 1: for (let b = 0; b < 5; b++) { const h = k * (1.1 + r()), a = (b / 5) * 6.28, lean = 0.2 + r() * 0.5; put(tube(0.07 * k, 0.17 * k, h, 5).translate(0, h / 2, 0).rotateZ(lean).rotateY(a), hue, x, y, z); for (const [up, q, long] of [[0.42, 0.8, 0.42], [0.66, -0.75, 0.34]]) put(tube(0.035 * k, 0.085 * k, h * long, 4).translate(0, h * long * 0.5, 0).rotateZ(q).translate(0, h * up, 0).rotateZ(lean).rotateY(a), hue, x, y, z); put(new THREE.ConeGeometry(0.072 * k, 0.2 * k, 5).translate(0, h + 0.09 * k, 0).rotateZ(lean).rotateY(a), '#fff0dc', x, y, z) } break
      case 2: for (let b = 0; b < 4; b++) { const h = k * (0.7 + r() * 1.2); put(new THREE.CylinderGeometry(0.24 * k, 0.15 * k, h, 7, 1, true).translate(0, h / 2, 0), hue, x + (r() - 0.5) * k * 1.1, y, z + (r() - 0.5) * k * 1.1) } break
      case 3: put(brain(k * 0.75).scale(1, 0.68, 1), hue, x, y, z, turn); break
      case 5: if (i % 2 === 0) { for (const g of seaFan(k * 1.35)) put(g, i % 4 ? '#b68cf0' : '#e8b65c', x, y, z, turn); put(tube(0.07 * k, 0.13 * k, 0.4 * k, 5).translate(0, 0.1 * k, 0), '#7a4f9a', x, y, z); for (let b = 0; b < 5; b++) put(tube(0.012 * k, 0.05 * k, 1.12 * k, 3).translate(0, 0.62 * k, 0).rotateZ((b - 2) * 0.42), '#7a4f9a', x, y, z, turn); break }
      // falls through: every other one is a stone.
      case 4: put(rock(k * 1.1, 1).scale(1.2, 0.65, 1), i % 2 ? '#54686c' : '#6b7f7d', x, y, z, turn); break
      case 6: { const h = side > 0.75 ? 7 + r() * 4 : 1.4 + r() * 1.4; if (i % 2) { put(tube(0.62, 0.72, h, 9).translate(0, h / 2, 0), '#b9bfae', x, y, z); put(box(1.9, 0.4, 1.9).translate(0, 0.2, 0), '#a4ab9c', x, y, z); if (side > 0.75) put(box(1.8, 0.45, 1.8).translate(0, h, 0), '#a4ab9c', x, y, z) } else put(tube(0.6, 0.6, 5, 9).rotateZ(Math.PI / 2).translate(0, 0.45, 0), '#b9bfae', x, y, z, turn); break }
      default: { const high = side > 0.8 ? 6 + r() * 9 : 0.8 + r() * 1.6, kelp = ['#2f8f6a', '#3fae72', '#7aa84a', '#a8563f'][Math.floor(r() * 4)]; for (let b = 0; b < 5; b++) { const a = r() * 6.28, w = high * 0.03 + 0.08, bx = x + Math.cos(a) * w * 6, bz = z + Math.sin(a) * w * 6, h = high * (0.7 + r() * 0.4); for (let n = 0; n < 5; n++) { const at = (j: number, q: number): P => [bx + Math.cos(a) * q * w * (1 - j / 5.5) + Math.sin(j * 1.4 + b) * w, (j / 5) * h, bz + Math.sin(a) * q * w * (1 - j / 5.5)]; weeds.lift(Math.min(y, bottom(bx, bz, wreck) - 0.12)).fan([at(n, -1), at(n, 1), at(n + 1, 1), at(n + 1, -1)], c(kelp), ([, q]) => [0.012 * q * q, 0, 0]) } } }
    }
  }
  // Meadows of low grass, and a few things that somebody lost: jars and an anchor.
  for (let i = 0; i < (detail.light ? 50 : 150); i++) { const x = (r() * 2 - 1) * (tank.x - 3), z = half.z + 5 + r() * (tank.front - half.z - 7), hue = ['#3f9a5c', '#2f8f6a', '#6fae58'][i % 3]; for (let b = 0; b < 7; b++) { const bx = x + (r() - 0.5) * 2.2, bz = z + (r() - 0.5) * 2.2, h = 0.5 + r() * 0.9, a = r() * 6.28, y = bottom(bx, bz, wreck) - 0.05; garden.tri([bx - Math.cos(a) * 0.09, y, bz - Math.sin(a) * 0.09], [bx + Math.cos(a) * 0.09, y, bz + Math.sin(a) * 0.09], [bx + (r() - 0.5) * 0.6, y + h, bz + (r() - 0.5) * 0.6], c(hue)) } }
  for (let i = 0; i < 9; i++) { const x = [-0.3, 0.22, -0.12, 0.36, 0.05, -0.2, 0.28, -0.36, 0.12][i] * tank.x, z = tank.front - 6 - i * 3.4, y = bottom(x, z, wreck), a = r() * 6.28; if (!free(x, z, 1)) continue; taken.push({ x, z, r: 1.6 }); const lie = 1.25 + r() * 0.3; for (const g of amphora()) put(g.scale(1.15, 1.05, 1.15).translate(0, 1, 0).rotateZ(lie), '#c47a4e', x, y + 0.36, z, a) }
  { let x = tank.x * 0.3, z = tank.front - 13; for (let n = 0; n < 40 && !free(x, z, 2); n++) { x -= 1.1; z -= n % 3 } const y = bottom(x, z, wreck) + 0.4, lean = (g: THREE.BufferGeometry) => put(g.rotateZ(0.5).rotateX(-0.35), '#6d6257', x, y, z, 0.5); lean(tube(0.17, 0.28, 5.4, 6).translate(0, 2.4, 0))
    // Its stock stands across its arms, so that one of the two always digs in.
    lean(tube(0.12, 0.12, 3.8, 6).rotateX(Math.PI / 2).translate(0, 4.5, 0)); for (const q of [-1, 1]) { lean(rock(0.24).translate(0, 4.5, q * 1.9)); lean(new THREE.ConeGeometry(0.62, 1.35, 4).scale(0.3, 1, 1).rotateZ(-q * 0.42).translate(q * 1.86, 1.35, 0)) }
    lean(new THREE.TorusGeometry(2.1, 0.22, 5, 8, 2.3).rotateZ(-Math.PI / 2 - 1.15).translate(0, 1.95, 0)); lean(new THREE.TorusGeometry(0.46, 0.1, 4, 9).translate(0, 5.5, 0))
    // What is left of its chain.
    for (let i = 0; i < 5; i++) put(new THREE.TorusGeometry(0.24, 0.07, 3, 6).scale(0.75, 1.1, 1).rotateY(i % 2 ? 1.57 : 0), '#6d6257', x - 3.1, y + 3.85 - i * 0.42, z - 0.2) }
  weeds.lift(0)
  return { floor: flat, cut: cut.build(), weeds: weeds.build(), stones: stones.build(), garden: garden.build() }
}

/** A brain coral: a ball with winding furrows. */
function brain(k: number) {
  const g = rock(k, detail.light ? 1 : 2), p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i) / k, p.getY(i) / k, p.getZ(i) / k], u = 1 + 0.075 * Math.sin(8 * x + 2.6 * Math.sin(5 * z) + 4 * y); p.setXYZ(i, x * k * u, y * k * u, z * k * u) }
  return g
}
/** A sea fan, seen from both sides: flat, with a ragged edge. */
function seaFan(k: number) {
  const g = new THREE.CircleGeometry(k, 11, 0.45, Math.PI - 0.9), p = g.getAttribute('position')
  for (let i = 1; i < p.count; i++) { const u = [0.86, 1, 0.9, 1.06, 0.96, 1.1][Math.min(i - 1, p.count - 1 - i)]; p.setXY(i, p.getX(i) * u, p.getY(i) * u) }
  return [g, g.clone().rotateY(Math.PI)]
}

/** The hull, rib by rib, in its own measures: about one long. */
const RIBS: [z: number, wide: number, deck: number, keel: number][] = [[-0.5, 0.1, 0.33, 0.07], [-0.4, 0.14, 0.31, 0.02], [-0.26, 0.165, 0.2, 0], [-0.1, 0.175, 0.17, 0], [0.08, 0.17, 0.17, 0], [0.24, 0.14, 0.19, 0.01], [0.38, 0.085, 0.23, 0.04], [0.5, 0.008, 0.29, 0.12]]
const rib = (i: number, t: number): P => { const [z, w, top, low] = RIBS[i]; return [Math.sign(t) * w * Math.abs(t) ** 0.55, low + (top - low) * Math.abs(t) ** 1.9, z] }
/** On its skin, at `t` from the keel, 0, to the rail, 1. */
const skinAt = (z: number, t: number): P => { let i = 0; while (i < RIBS.length - 2 && z > RIBS[i + 1][0]) i++; const a = rib(i, t), b = rib(i + 1, t), k = (z - RIBS[i][0]) / (RIBS[i + 1][0] - RIBS[i][0]); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, z] }
export const onHull = (y: number, z: number): P => { let low = 0, high = 1; for (let n = 0; n < 14; n++) { const t = (low + high) / 2; if (skinAt(z, t)[1] < y) low = t; else high = t } return [skinAt(z, low)[0], y, z] }
/** Where the hull is broken open: planks are missing, and behind them it is dark. Somebody lives there, see `Moray`. */
export const GASH: P = onHull(0.125, -0.12)
/** Of each plank there, from the lowest up: where it breaks off and where it goes on, along its lower and its upper edge. */
const BROKEN: ([number, number, number, number] | undefined)[] = [undefined, undefined, undefined, [-0.137, -0.146, -0.108, -0.096], [-0.172, -0.158, -0.082, -0.07], [-0.183, -0.176, -0.055, -0.071], [-0.166, -0.181, -0.066, -0.048], [-0.15, -0.141, -0.088, -0.1]]
/** The ship that everything grew from, bow to the right, about one long. Its ports are lit from inside. */
export function buildWreck() {
  const s = new Solid(), W = ['#7b5238', '#6b4630', '#8b6043'], K = 7, at = (i: number, k: number) => rib(i, (k / K) * 2 - 1)
  for (let i = 0; i + 1 < RIBS.length; i++) for (let k = 0; k < K; k++) { if ((i === 2 || i === 3) && k > 4) continue; s.fan([at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)], c(W[(i * 3 + k * 2) % 3])) }
  // The side towards the reader is planked where it is broken, so that the hole has the shape that breaking wood has.
  BROKEN.forEach((gone, n) => {
    const low = 3 / 7 + (n / 8) * (4 / 7), up = low + (4 / 7) / 8, plank = (a: number, b: number, a2: number, b2: number, tone: number) => s.fan([skinAt(a, low), skinAt(b, low), skinAt(b2, up), skinAt(a2, up)], c(W[tone % 3])), joint = -0.1
    if (!gone) { plank(-0.26, joint, -0.26, joint, n); plank(joint, 0.08, joint, 0.08, n + 1); return }
    plank(-0.26, gone[0], -0.26, gone[1], n); plank(gone[2], 0.08, gone[3], 0.08, n + 1)
  })
  // The dark behind it: a hold with no front, and a frame of the ship that still stands in it.
  const dark = c('#010304'), hold = (x: number, y: number, z: number): P => [x, y, z], [z0, z1, y0, y1, back] = [-0.215, -0.02, 0.058, 0.163, 0.02], edge = (y: number, z: number): P => { const [x] = onHull(y, z); return [x - 0.003, y, z] }
  s.fan([hold(back, y0, z0), hold(back, y0, z1), hold(back, y1, z1), hold(back, y1, z0)], dark)
  for (const y of [y0, y1]) s.fan([hold(back, y, z0), hold(back, y, z1), edge(y, z1), edge(y, z0)], dark)
  for (const z of [z0, z1]) s.fan([hold(back, y0, z), hold(back, y1, z), edge(y1, z), edge((y0 + y1) / 2, z), edge(y0, z)], dark)
  for (const z of [-0.163, -0.073]) { const [x] = onHull(0.12, z); s.add(box(0.012, 0.12, 0.009).rotateZ(-0.3).translate(x - 0.014, 0.115, z), c('#3a281c')) }
  for (let k = 1; k < K; k++) s.tri(at(0, 0), at(0, k), at(0, k + 1), c(W[k % 3]))
  for (let i = 0; i < 10; i++) { const z = -0.24 + i * 0.056; if (i === 4 || i === 7) continue; s.add(box(0.31 - Math.max(0, i - 6) * 0.03, 0.01, 0.046).rotateZ((i % 3) * 0.015).translate(0, 0.165, z), c(W[i % 3])) }
  // Bands of thicker planks along her sides, which stop where she is broken open.
  for (const [t, w] of [[0.52, 0.035], [0.95, 0.045]]) for (const side of [-1, 1]) for (let i = 0; i + 1 < RIBS.length; i++) { if (side > 0 && t > 0.6 && (i === 2 || i === 3)) continue; const on = (k: number, u: number): P => { const [x, y, z] = rib(k, side * u); return [x + side * 0.005, y, z] }; s.fan([on(i, t - w), on(i + 1, t - w), on(i + 1, t + w), on(i, t + w)], c('#4b3020')) }
  // Before the mast a low deck, and rails around both castles.
  s.add(box(0.17, 0.05, 0.13).translate(0, 0.25, 0.345), c('#7a5038')).add(box(0.19, 0.012, 0.15).translate(0, 0.28, 0.345), c('#94694a'))
  const rail = (x: number, y: number, from: number, to: number, n: number) => { for (const q of [-1, 1]) { s.add(box(0.008, 0.008, to - from).translate(q * x, y + 0.035, (from + to) / 2), c('#c79a5a')); for (let i = 0; i < n; i++) s.add(box(0.007, 0.035, 0.007).translate(q * x, y + 0.017, from + ((to - from) * i) / (n - 1)), c('#6b4a35')) } }
  rail(0.09, 0.286, 0.28, 0.41, 4); rail(0.132, 0.382, -0.395, -0.31, 3)
  // The highest deck, right at the stern, with its windows and a lantern.
  s.add(box(0.23, 0.075, 0.11).translate(0, 0.418, -0.452), c('#6b4630')).add(box(0.26, 0.013, 0.13).translate(0, 0.46, -0.452), c('#94694a')); rail(0.122, 0.466, -0.51, -0.395, 3)
  for (const [y, n, w] of [[0.42, 3, 0.05], [0.318, 4, 0.045]]) for (let i = 0; i < n; i++) s.add(box(w - 0.012, 0.042, 0.008).translate((i - (n - 1) / 2) * w * 1.1, y, y > 0.4 ? -0.509 : -0.487), c('#d8a94e'))
  s.add(tube(0.004, 0.005, 0.05, 4).translate(0, 0.49, -0.512), c('#56361e')).add(tube(0.016, 0.011, 0.032, 6).translate(0, 0.53, -0.512), c('#d8a94e'))
  // The castle at the stern, masts, torn sails, a bowsprit and a wheel.
  s.add(box(0.25, 0.12, 0.17).translate(0, 0.31, -0.4), c('#7a5038')).add(box(0.28, 0.015, 0.2).translate(0, 0.375, -0.4), c('#94694a')).add(tube(0.008, 0.013, 0.26, 5).rotateX(1.15).translate(0, 0.33, 0.6), c('#5e3f2c'))
  for (const [z, h, lean] of [[-0.14, 0.62, 0.06], [0.14, 0.42, -0.12]]) { s.add(tube(0.009, 0.015, h, 6).translate(0, h / 2, 0).rotateZ(lean).translate(0, 0.15, z), c('#5e3f2c')); for (const q of [0.55, 0.85]) s.add(tube(0.005, 0.006, 0.34 - q * 0.12, 4).rotateZ(Math.PI / 2).translate(0, h * q, 0).rotateZ(lean).translate(0, 0.15, z), c('#6b4a35')) }
  // A look-out on each mast, the ropes that hold them, and a third, small mast that broke off.
  for (const [z, h, lean, wide] of [[-0.14, 0.62, 0.06, 0.165], [0.14, 0.42, -0.12, 0.15]]) {
    const at = (u: number): P => [-Math.sin(lean) * h * u, 0.15 + Math.cos(lean) * h * u, z]; s.add(tube(0.034, 0.022, 0.022, 7).rotateZ(lean).translate(...at(0.7)), c('#7a5038'))
    for (const q of [-1, 1]) for (const k of q > 0 && z < 0 ? [0.05, 0.09] : [-0.05, 0, 0.05]) s.link([q * wide, 0.175, z + k], at(0.68), 0.0022, 0.0018, '#4b3a2c')
  }
  s.add(tube(0.008, 0.012, 0.2, 5).rotateZ(-0.08).translate(0.008, 0.56, -0.45), c('#5e3f2c')).add(tube(0.004, 0.005, 0.24, 4).rotateX(0.9).translate(0.01, 0.6, -0.44), c('#6b4a35'))
  s.fan([[-0.13, 0.62, -0.13], [0.1, 0.64, -0.13], [0.13, 0.5, -0.1], [0.05, 0.53, -0.08], [0.01, 0.42, -0.07], [-0.07, 0.5, -0.09]], c('#cfc7ad')).fan([[-0.1, 0.45, 0.15], [0.08, 0.47, 0.15], [0.03, 0.36, 0.19], [-0.06, 0.38, 0.19]], c('#bfb79d'))
  s.add(tube(0.005, 0.008, 0.065).translate(0, 0.395, -0.34), c('#56361e'))
  for (let i = 0; i < 4; i++) s.add(box(0.004, 0.078, 0.004).rotateZ(i * Math.PI / 4).translate(0, 0.42, -0.33), c('#dba668'))
  s.add(new THREE.TorusGeometry(0.03, 0.005, 4, 10).translate(0, 0.42, -0.33), c('#c79a5a'))
  const ports = [-0.42, -0.3, 0.07, 0.2].map((z): P => { const [x, y] = z < -0.35 ? [0.127, 0.3] : onHull(0.115, z); return [x + 0.002, y, z] })
  for (const [x, y, z] of ports) for (const side of [-1, 1]) s.add(new THREE.TorusGeometry(0.017, 0.005, 4, 8).rotateY(Math.PI / 2).translate(side * x, y, z), c('#d8a94e'))
  return { hull: s.build(), ports }
}

const one = <T,>(make: () => T) => { let kept: T | undefined; return () => (kept ??= make()) }
export const chest = one(() => new Solid().add(box(0.62, 0.28, 0.4).translate(0, 0.14, 0), c('#8f5a34')).add(new THREE.CylinderGeometry(0.2, 0.2, 0.62, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI).rotateX(-0.35).translate(0, 0.3, -0.05), c('#a96f40')).add(box(0.52, 0.06, 0.3).translate(0, 0.29, 0.03), c('#ffd35a')).add(box(0.07, 0.3, 0.42).translate(-0.2, 0.145, 0), c('#d9a63f')).add(box(0.07, 0.3, 0.42).translate(0.2, 0.145, 0), c('#d9a63f')).add(box(0.1, 0.12, 0.05).translate(0, 0.2, 0.21), c('#ffe7a0')).build())
export const hook = one(() => new Solid().add(new THREE.TorusGeometry(0.16, 0.026, 5, 10, Math.PI * 1.15).rotateZ(Math.PI * 0.95), c('#ff4a2a')).add(tube(0.001, 0.045, 0.13, 4).rotateZ(-0.45).translate(-0.13, 0.075, 0), c('#ff4a2a')).add(tube(0.024, 0.024, 0.5, 5).translate(0.16, 0.25, 0), c('#ff4a2a')).build())
/** The line it hangs on, one long: whoever draws it stretches it to the surface. */
export const line = one(() => new Solid().add(tube(0.006, 0.006, 1, 3).translate(0.16, 0.5, 0), c('#ffd9cc')).build())
/** The same as a bare line, which is a pixel wide from any distance: from afar the other is thinner than that, and falls to pieces. */
export const thread = one(() => new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0.16, 0, 0), new THREE.Vector3(0.16, 1, 0)]))
/** So far below the top of the tank the surface is drawn. */
export const BRIM = 0.4
/** Where on an animal its hook hangs, and where on it the line begins. */
export const HOOK = 0.5, EYE = HOOK + 0.49
/** How long that line is, measured in its animal: from the hook up to the surface, however deep the animal swims and however large it is. */
export const lineTo = (surface: number, y: number, size: number) => Math.max(0.01, (surface - y) / Math.max(0.001, size) - EYE)
export const submarine = one(() => { const s = new Solid().loft([[0.62, 0.03, 0.03], [0.55, 0.14, 0.14], [0.38, 0.21, 0.21], [0, 0.23, 0.23], [-0.36, 0.17, 0.17], [-0.6, 0.05, 0.05]], (r, a) => c(r === 2 ? '#f4b63c' : a > 0.5 ? '#d98f22' : '#ffc94d'), undefined, 12); s.add(tube(0.09, 0.12, 0.2, 8).translate(0, 0.28, 0.05), c('#ffd772')).add(tube(0.014, 0.014, 0.2, 5).translate(0, 0.46, 0.05), c('#cf8b2a')).add(box(0.03, 0.03, 0.1).translate(0, 0.55, 0.08), c('#cf8b2a'))
  for (const x of [-1, 1]) for (const [z, width] of [[0.26, 0.208], [0.04, 0.216], [-0.18, 0.19]]) {
    s.add(tube(0.068, 0.068, 0.055, 9).rotateZ(Math.PI / 2).translate(x * width, 0.03, z), c('#754725'))
    s.add(tube(0.05, 0.05, 0.036, 9).rotateZ(Math.PI / 2).translate(x * (width + 0.014), 0.03, z), c('#dff9ff'))
  }
  s.add(tube(0.033, 0.046, 0.14, 8).rotateX(Math.PI / 2).translate(0, 0, -0.63), c('#6b4928'))
  for (let i = 0; i < 4; i++) s.add(box(0.05, 0.21, 0.015).rotateY(0.44).translate(0, 0.11, 0).rotateZ(i * Math.PI / 2).translate(0, 0, -0.66), c('#8f6a2a'))
  s.pair([[0, 0, -0.36], [0.23, 0, -0.58], [0, 0, -0.55]], c('#efa736'))
  return s.fan([[0, 0.05, -0.4], [0, 0.26, -0.62], [0, 0.05, -0.58]], c('#d98f22')).build() })
export const crate = one(() => {
  const s = new Solid().add(box(0.3, 0.26, 0.3), c('#c7955a'))
  for (const sign of [-1, 1]) {
    s.add(box(0.32, 0.035, 0.32).translate(0, sign * 0.115, 0), c('#8a5f34'))
    s.add(box(0.035, 0.33, 0.02).rotateZ(0.92).translate(0, 0, sign * 0.15), c('#935d32'))
  }
  return s.build()
})
export const starfish = one(() => { const s = new Solid(); for (let i = 0; i < 5; i++) {
  // Blunt arms with a ridge along each, as a common starfish has them.
  const a = (i / 5) * Math.PI * 2, at = (far: number, side: number, z: number): P => [Math.sin(a) * far + Math.cos(a) * side, Math.cos(a) * far - Math.sin(a) * side, z], top: P = [0, 0, 0.26], mid = at(0.6, 0, 0.18), end = at(0.95, 0, 0.09)
  for (const q of [-1, 1]) { const hex = q < 0 ? '#ff9d5c' : '#ff7d4a', root = at(0.27, q * 0.196, 0.02), wide = at(0.6, q * 0.15, 0), tip = at(0.94, q * 0.085, 0), nose = at(1.02, 0, 0); for (const f of [[top, mid, wide, root], [mid, end, tip, wide], [end, nose, tip]]) s.fan(q < 0 ? [...f].reverse() : f, c(hex)) } } return s.build() })
export const buoy = one(() => new Solid().add(rock(0.075, 1), c('#ff5238')).add(tube(0.079, 0.079, 0.03, 12), c('#ffffff')).build())

/** A giant of a hall that no longer stands, who holds up a ring. */
function titan(s: Solid, x: number, y: number, z: number, k: number, hex: string) {
  const put = (g: THREE.BufferGeometry) => s.add(g.scale(k, k, k).translate(x, y, z), c(hex))
  put(box(3.4, 5, 2.4).translate(0, 2.5, 0)); put(tube(1.5, 1, 3.4, 6).scale(1, 1, 0.7).translate(0, 6.6, 0)); put(tube(0.5, 0.42, 1.9, 6).translate(0, 9.15, 0)); put(box(0.9, 0.35, 1).translate(0, 10, 0))
  for (const q of [-1, 1]) { put(tube(0.34, 0.5, 3, 5).translate(0, 1.5, 0).rotateZ(-q * 0.75).translate(q * 1.15, 7.9, 0)); put(tube(0.24, 0.34, 3, 5).translate(0, 1.5, 0).rotateZ(q * 0.42).translate(q * 3.1, 10, 0)) }
  for (const side of [-1, 1]) put(rock(0.38).translate(side * 1.86, 12.8, 0))
  put(new THREE.TorusGeometry(1.9, 0.22, 5, 14).translate(0, 14, 0))
}
/**
 * Towers in steps that stand close together, dark in the haze, with two lines of green light down
 * their fronts, giants between them, and tunnels of glass from one to the next. The shoals swim along the streets between the rows: a tower that
 * would stand in their way is not there, or is a little lower. Every row of windows has a place; who lights them is another matter. `lights` shine by themselves.
 */
export function buildCity({ half, high, routes, tank }: Pick<Bay, 'half' | 'high' | 'routes' | 'tank'>) {
  const s = new Solid(), lights = new Solid(), washes: Wash[] = [], roofs: P[] = [], r = seeded(1946), rows: P[][] = [], posts: Post[] = [], towers: { x: number; y: number; z: number; w: number }[] = [], width = (half.x + 19) * 2, STEP = 5.6, n = Math.floor(width / STEP)
  const way: THREE.Vector3[] = []; for (const route of routes.values()) for (let q = 0; q < route.length; q += 0.9) { const p = new THREE.Vector3(); route.at(q, p); if (p.z < ROWS[0] + 7) way.push(p) }
  const tower = stackOf(tank.top), fronts: Front[] = []
  posts.push({ x: tower.x, z: tower.z, r: tower.r, top: tank.top })
  ROWS.forEach((line, row) => { let edge = -Infinity; for (let k = 0; k < n; k++) {
    // Each row stands in the gaps of the one before it, and the further back the higher, so that one sees them all.
    const i = row * n + k, x = ((k + 0.5 + (row % 2 ? 0.5 : 0)) / n - 0.5) * width + (r() - 0.5) * 1.6, z = line + (r() - 0.5) * 0.4, main = (i * 7 + row) % 11 === 3, w = main ? 4.6 : 2.7 + r() * 1.5, wish = high * (main ? 0.66 + r() * 0.28 : 0.2 + row * 0.075 + r() * 0.27)
    // A tower is wider than deep, so it counts as two posts side by side: a street may pass close to its front.
    const feet = [-1, 1].map((q) => x + q * (w / 2 - 1.2))
    let tall = wish, roof = Infinity; if (x - w / 2 < edge + 0.35 || (Math.abs(x - tower.x) < w / 2 + tower.r + 1 && Math.abs(z - tower.z) < tower.r + 2.2)) continue
    for (const p of way) { const d = Math.min(...feet.map((f) => Math.hypot(p.x - f, p.z - z))); if (d < 2.95) roof = Math.min(roof, p.y - 3) }
    tall = Math.min(tall, roof)
    // One that would be cut down to a stump makes room for a crossing instead.
    if (tall < wish * 0.6 || tall < 3.4) continue
    // Along a street they stand taller than whoever swims there.
    if (tall === wish) for (const p of way) if (p.y < high * 0.36 && Math.hypot(p.x - x, p.z - z) < 5.5) tall = Math.min(roof, Math.max(tall, p.y + (row ? 5 : 2.5) + (i % 3)))
    edge = x + w / 2
    const tone = ['#17414b', '#133841', '#1b4a53', '#15404c'][i % 4], fine = row < 4, steps = tall > high * 0.45 ? [[1, 0.36], [0.74, 0.32], [0.5, 0.2], [0.27, 0.12]] : [[1, 0.52], [0.74, 0.3], [0.44, 0.18]]
    for (const f of feet) posts.push({ x: f, z, r: 1.8, top: tall })
    let y = -4
    for (const [f, h] of steps) {
      const up = (tall + 4) * h, d = 2.8 * f
      s.add(box(w * f, up, d).translate(x, y + up / 2, z), c(tone))
      // Buttresses that end above the step, and a ledge.
      if (fine) for (const q of [-0.5, 0.5]) for (const e of [-0.5, 0.5]) s.add(box(0.32, up + 0.8, 0.32).translate(x + q * w * f, y + up / 2 + 0.4, z + e * d), c(tone))
      // Lamps on the ledge below throw their light up the wall.
      if (row < 4 && f < 1 && (f > 0.6 || main || i % 2)) washes.push({ x, y: y + 0.05, z: z + d / 2 + 0.06, w: w * f, h: Math.min(up * 0.85, 4.2) })
      s.add(box(w * f + 0.24, 0.22, d + 0.24).translate(x, y + up - 0.11, z), c('#235661'))
      if (f < 0.8 && f > 0.4 && i % 3 !== 1) for (const e of [-1, 1]) for (const q of [-1, 1]) for (let m = 0; m < Math.floor(up / 1.7); m++) lights.add(box(0.12, 1.3, 0.08).translate(x + q * 0.24, y + 0.9 + m * 1.7, z + e * (d / 2 + 0.05)), c(i % 7 === 2 ? '#c9603c' : '#2fae8b'))
      if (f > 0.7) for (let line = 1.2; line < up - 0.8; line += 1.25) if (y + line > 2.5) rows.push([1, -1].flatMap((e) => [-0.3, -0.12, 0.12, 0.3].map((q): P => [x + q * w * f, y + line, z + e * (d / 2 + 0.03)])))
      y += up
    }
    s.add(tube(0.03, 0.15, main ? 3.6 : 1.7, 5).translate(x, y + (main ? 1.7 : 0.8), z), c('#2a5a5e'))
    if (main) { lights.add(rock(0.16, 1).translate(x, y + 3.6, z), c('#ff8a5c')); for (const q of [0.28, 0.34]) lights.add(box(w * 0.8, 0.1, 0.08).translate(x, (tall + 4) * q - 4, z + 1.45), c('#d8a04e')) }
    towers.push({ x, y: tall, z, w })
    if (row > 0 && row < 4 && main) roofs.push([x, tall * 0.62, z + 1.5])
    if (row < 2) fronts.push({ x, z: z + 1.4, w, top: tall, ledge: (tall + 4) * steps[0][1] - 4, main, row })
  } })
  // Two giants, where there is room between the streets.
  for (const x of [-0.72, 0.2, 0.86]) { const p = { x: x * half.x, z: ROWS[0] + 4 }; if (way.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 4.5 || q.y > 14)) { titan(s, p.x, -2.4, p.z, 0.72, '#23474a'); posts.push({ ...p, r: 2.6, top: 9.5 }) } }
  // One of them carries the world, in gold, with two rings around it.
  const chosen = fronts.filter((f) => !f.main && f.row === 0).sort((a, b) => Math.abs(Math.abs(a.x) - half.x * 0.45) - Math.abs(Math.abs(b.x) - half.x * 0.45))[0]
  if (chosen) { const { x, z: front, top, w } = chosen, z = front - 1.4, k = Math.min(1.7, w * 0.45), y = top + k + 1.1; chosen.globe = true; s.add(tube(k * 0.5, k * 0.9, 1.5, 8).translate(x, top + 0.4, z), c('#235661')); s.add(rock(k, 1).translate(x, y, z), c('#a8742c')); for (const [turn, lean] of [[0.35, 0.3], [-0.5, 0.15]]) lights.add(new THREE.TorusGeometry(k * 1.32, 0.05, 4, 20).rotateX(Math.PI / 2 + lean).rotateZ(turn).translate(x, y, z), c('#ffb84a')) }
  const beacon = buildStack(s, lights, tower, tank.top)
  // Tunnels, low between neighbours and now and then high up, never across a street that is in use.
  towers.forEach((a, i) => { const b = towers[i + 1]; if (!b || Math.hypot(a.x - b.x, a.z - b.z) > 9) return; for (const at of [1.4 + (i % 2) * 1.6, i % 3 === 0 ? Math.min(a.y, b.y) * 0.55 : 0]) {
    if (!at || way.some((p) => Math.abs(p.y - at) < 2.6 && p.x > Math.min(a.x, b.x) - 1 && p.x < Math.max(a.x, b.x) + 1 && Math.abs(p.z - (a.z + b.z) / 2) < 3)) continue
    const long = Math.hypot(b.x - a.x, b.z - a.z), turn = -Math.atan2(b.z - a.z, b.x - a.x); s.add(tube(0.4, 0.4, long, 8).rotateZ(Math.PI / 2).rotateY(turn).translate((a.x + b.x) / 2, at, (a.z + b.z) / 2), c('#2c6f78')); lights.add(box(long * 0.96, 0.05, 0.05).rotateY(turn).translate((a.x + b.x) / 2, at + 0.41, (a.z + b.z) / 2), c('#3f9c98')) } })
  // Rows light up all over the city, the same ones from one reading to the next. The nearest come first: they are seen best.
  const order = rows.map((row) => ({ row, n: r() + (row[0][2] < ROWS[2] ? 1 : 0) })).sort((a, b) => a.n - b.n)
  return { towers: s.build(), lights: lights.build(), posts, fronts, tower, /** What of the tower is above the water. */ beacon, washes, roofs, /** Windows, `ROW` at a time. */ windows: order.flatMap(({ row }) => row) }
}

/** The face of a tower towards the reader, where a sign may hang. `ledge`: where its first step ends. */
export interface Front { x: number; z: number; w: number; top: number; ledge: number; main: boolean; /** Nobody stands before the first. */ row: number; /** Its roof is taken. */ globe?: boolean }
/** Light that climbs a wall from below. */
export interface Wash { x: number; y: number; z: number; w: number; h: number }
export function buildWashes(washes: Wash[]) {
  const p: number[] = [], k: number[] = [], light = new THREE.Color('#3fe0b4'), corner = (x: number, y: number, z: number, b: number) => { p.push(x, y, z); k.push(light.r * b, light.g * b, light.b * b) }
  // Three lamps on each ledge, brightest at their feet and between nothing and nothing at the sides.
  for (const { x, y, z, w, h } of washes) for (const q of [-0.32, 0, 0.32]) { const near = THREE.MathUtils.mapLinear(z, ROWS[0], ROWS[3], 0.8, 0.22), at = x + q * w, half = w * 0.2; for (const side of [-1, 1]) { corner(at, y, z, near); corner(at + side * half * 0.6, y, z, near * 0.15); corner(at + side * half, y + h, z, 0); corner(at, y, z, near); corner(at + side * half, y + h, z, 0); corner(at, y + h, z, 0) } }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('color', new THREE.Float32BufferAttribute(k, 3))
}
const FRAMES = ['#ff5a3c', '#35e0d0', '#ffc24a', '#ff6fae']
/** Every group of apps has its name in the city, in its own colour: large ones stand on ledges, the others hang down along the towers. */
export function signsOf(fronts: Front[], groups: { name: string; color: string }[]): Sign[] {
  const words = wordsOf(groups.map((g) => g.name)).flatMap((text, i) => (text ? [{ text, color: neon(groups[i].color) }] : [])), out: Sign[] = [], free = [...fronts]
  // Far from each other: of all places that are left, the one with most room around it.
  const seen = (f: Front, s: Sign) => { const { w, h } = extent(s.text.length, s.size, s.upright); return fronts.every((o) => o.row >= f.row || Math.abs(o.x - s.x) > (o.w + w) / 2 + 1.2 || o.top + 0.5 < s.y - h / 2) }
  const fits = (f: Front, text: string): Sign | undefined => {
    const flat = f.main && f.w * 1.15 >= extent(text.length, 0.8, false).w, size = flat ? Math.min(1.5, (f.w * 1.15) / extent(text.length, 1, false).w) : Math.min(1.25, (f.top - 2.2) / extent(text.length, 1, true).h, f.w * 0.42)
    if (size < 0.62) return
    const { w, h } = extent(text.length, size, !flat)
    return flat ? { text, color: '', x: f.x, y: f.ledge + 0.35 + h / 2, z: f.z + 0.3, size, upright: false } : { text, color: '', x: f.x + f.w / 2 - w * 0.35, y: Math.max(f.top * 0.5, f.top - 0.6 - h / 2), z: f.z + 0.35, size, upright: true }
  }
  for (const { text, color } of words) {
    let best: { f: Front; sign: Sign; room: number } | undefined
    for (const f of free) { if (f.globe) continue; const sign = fits(f, text); if (!sign || !seen(f, sign)) continue; const room = Math.min(24, ...out.map((o) => Math.abs(o.x - sign.x))) + sign.size * 5 + (f.main ? 1.5 : 0) - Math.abs(sign.x) * 0.06; if (!best || room > best.room) best = { f, sign, room } }
    if (!best || (out.length && Math.min(...out.map((o) => Math.abs(o.x - best.sign.x))) < 2.6)) continue
    free.splice(free.indexOf(best.f), 1)
    out.push({ ...best.sign, color })
  }
  return out
}
/** Pictures in light, on fronts that carry no name. */
export function picturesOf(fronts: Front[], signs: Sign[]) {
  const out: { x: number; y: number; z: number; size: number }[] = []
  for (const f of [...fronts].sort((a, b) => b.top - a.top)) {
    const size = Math.min(1.25, f.w * 0.34), y = f.ledge - size - 0.7, z = f.z + 0.28
    if (out.length >= PICTURED || f.globe || y - size < 2 || fronts.some((o) => o.row < f.row && Math.abs(o.x - f.x) < (o.w + size * 2) / 2 + 1 && o.top > y - size)) continue
    if (signs.some((s) => Math.abs(s.x - f.x) < 4) || out.some((o) => Math.abs(o.x - f.x) < 9)) continue
    out.push({ x: f.x, y, z, size })
  }
  return out
}
/** The colour of a group as gas in a tube has it: full, and never dark. */
const neon = (hex: string) => { const hsl = new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 }); return `#${new THREE.Color().setHSL(hsl.h, Math.max(0.85, hsl.s), Math.min(0.68, Math.max(0.58, hsl.l))).getHexString()}` }
export function buildSigns(signs: Sign[], pictures: ReturnType<typeof picturesOf> = []) {
  const back = new Solid(), glow = new Solid()
  signs.forEach((sign, i) => hang(sign, back, glow, FRAMES[i % FRAMES.length]))
  pictures.forEach((p, i) => picture(i, p.x, p.y, p.z, p.size, glow))
  return { back: back.build(), glow: glow.build() }
}

/** The tower that reaches above the surface. `lamp`: how high its light is. */
export interface Stack { x: number; z: number; r: number; lamp: number }
/** How high over the water its lamp is. */
export const LAMP = 8.9
/** In the middle of the last row, so that the whole city stands before it. No street goes there. */
const stackOf = (top: number): Stack => ({ x: 0, z: ROWS[5], r: 2.5, lamp: top + LAMP })
function buildStack(city: Solid, streets: Solid, { x, z, r }: Stack, top: number) {
  let s = city, lights = streets
  const A = 8, put = (g: THREE.BufferGeometry, y: number, hex: string) => s.add(g.translate(x, y, z), c(hex)), shaft = (y0: number, y1: number, a: number, b: number, hex: string) => put(tube(b, a, y1 - y0, A).rotateY(Math.PI / A), (y0 + y1) / 2, hex)
  const ribs = (y0: number, y1: number, wide: number, thick: number, hex: string) => { for (let k = 0; k < A; k++) { const a = (k / A) * Math.PI * 2; s.add(box(thick, y1 - y0, thick * 1.5).translate(0, (y0 + y1) / 2, wide).rotateY(a).translate(x, 0, z), c(hex)) } }
  // Narrower at every step, all the way up: the first two among the roofs of the city.
  const ring = (y: number, wide: number, high = 0.34) => put(tube(wide, wide, high, A).rotateY(Math.PI / A), y, '#2f6169'), first = top * 0.4, second = top * 0.7
  shaft(-4, first, r, r * 0.95, '#17414b'); ribs(-4, first + 0.9, r * 0.92, 0.42, '#1f535e'); ring(first, r * 1.02)
  shaft(first, second, r * 0.88, r * 0.83, '#1b4a53'); ribs(first, second + 0.9, r * 0.8, 0.4, '#245762'); ring(second, r * 0.9)
  shaft(second, top, r * 0.77, r * 0.72, '#1b4a53'); ribs(second, top - 0.42, r * 0.7, 0.38, '#245762')
  // Between the ribs a line of light, as on its neighbours.
  const wall = (y: number) => r * THREE.MathUtils.mapLinear(y, second, top, 0.77, 0.72)
  for (let k = 0; k < A; k++) for (let y = second + 1.6; y < top - 1.5; y += 2.1) if ((k + Math.round(y)) % 3) lights.add(box(0.16, 1.35, 0.1).translate(0, y, wall(y)).rotateY(((k + 0.5) / A) * Math.PI * 2).translate(x, 0, z), c('#2fae8b'))
  // Out of the waves: a heavy foot, a shaft of stone with a tall dark panel on each side, two storeys that step back, and a globe on a thin mast. It stands on the surface, at 0, so that another model can take its place.
  const head = s = new Solid(), lamps = lights = new Solid(), turned = Math.PI / A, side = Math.cos(turned); x = z = 0
  const each = (g: () => THREE.BufferGeometry, y: number, out: number, hex: string, by = 0, into = s) => { for (let k = 0; k < A; k++) into.add(g().translate(0, y, out).rotateY((k / A) * Math.PI * 2 + by), c(hex)) }
  shaft(-0.45, 1.2, 2.05, 1.95, '#1f4d58'); ring(1.25, 2.02, 0.2)
  shaft(1.2, 5.2, 1.78, 1.56, '#2a616c'); each(() => box(0.26, 4.1, 0.26).rotateX(-0.055), 3.25, 1.67, '#3a7882', turned)
  each(() => box(0.6, 3.1, 0.1).rotateX(-0.05), 3.2, 1.67 * side, '#10303a'); each(() => box(0.06, 2.5, 0.06).rotateX(-0.05), 3.2, 1.67 * side + 0.06, '#3fae96', 0, lights)
  ring(5.25, 1.62, 0.18); shaft(5.2, 6.5, 1.28, 1.24, '#255863'); each(() => box(0.18, 1.4, 0.18), 5.9, 1.26, '#3a7882', turned)
  ring(6.52, 1.3, 0.14); shaft(6.5, 7.3, 0.98, 0.96, '#2a616c'); each(() => box(0.46, 0.34, 0.08), 6.95, 0.97 * side, '#0a2027'); ring(7.36, 1, 0.14)
  put(tube(0.07, 0.15, 1.1, 5), 7.95, '#8a7a4c')
  for (let k = 0; k < 3; k++) s.add(new THREE.TorusGeometry(0.56, 0.05, 4, 6, Math.PI * 0.42).rotateZ(-Math.PI / 2).translate(0, LAMP, 0).rotateY((k / 3) * Math.PI * 2), c('#8a7a4c'))
  return { stone: shaded(head.build()), glow: lamps.build() }
}
/** Windows in one row, on both faces of a tower. An app that runs lights one row. */
export const ROW = 8

interface Frame { x: number; y: number; z: number; /** Across. */ nx: number; nz: number; /** Out of the mouth at the far end. */ fx: number; fz: number; foot: number }
interface Vault { long: number; /** Radius of the room in it, and how high that is, as a share. */ inner: number; flat: number; wall: number; roof: number; /** Without a way out at its end. */ blind: boolean; frame: (u: number) => Frame }
/** One mass of rock with a room in it: an outer skin, the wall inside, and a lip that joins the two at every mouth. */
/** What is inside a grotto: nothing that one could see. It takes no light and no haze, or the haze would fill the hole with the colour of open water. */
const gloom = (u: number) => (u > 0.8 ? '#02070a' : '#010304')
function vault(s: Solid, den: Solid | undefined, wreck: Bay['wreck'], { long, inner, flat, wall, roof, blind, frame }: Vault, seed: number): Post {
  const S = Math.max(4, Math.round(long * 1.5)), A = 20, r = seeded(seed), lit = blind, rough = (p: P, k: number, f: number): number => (fbm(p[0] * f + seed, p[1] * f, p[2] * f, 5) - 0.5) * 2 * k
  // A grotto closes like half an egg, and its mouth is small in a large face of rock: from outside one sees that it goes in, not how far.
  const wide = (u: number) => (blind ? caveWide(u) : 1 + 0.14 * Math.abs(u) ** 3), slim = (u: number) => (blind ? (u < 0 ? Math.sqrt(Math.max(0, 1 - u * u)) : 1 - 0.1 * u * u) : 0.8 + 0.2 * Math.sqrt(Math.max(0, 1 - u * u)))
  const tunnel = (u: number, v: number): P => { const f = frame(u), a = -0.75 + v * (Math.PI + 1.5), R0 = inner * wide(u), q: P = [f.x + f.nx * Math.cos(a) * R0, f.y - 0.2 + Math.sin(a) * R0 * flat, f.z + f.nz * Math.cos(a) * R0], k = 1 + rough(q, 0.14, 0.42); return [f.x + (q[0] - f.x) * k, Math.max(f.foot, f.y + (q[1] - f.y) * k), f.z + (q[2] - f.z) * k] }
  const shell = (u: number, v: number): P => { const f = frame(u), a = v * Math.PI, w = slim(u), W = (inner + wall) * w * (1 + 0.22 * (1 - Math.sin(a)) ** 2), H = (f.y - f.foot + inner * flat + roof) * w, out = blind ? u * wall : 0, q: P = [f.x + f.nx * Math.cos(a) * W + f.fx * out, f.foot + Math.sin(a) ** 0.8 * H, f.z + f.nz * Math.cos(a) * W + f.fz * out], k = (rough(q, 1.1, 0.23) + rough(q, 0.45, 0.7)) * Math.min(1, w * 2), up = Math.sin(a); return [q[0] + f.nx * Math.cos(a) * k, q[1] + k * up, q[2] + f.nz * Math.cos(a) * k] }
  // Stone is lighter where it looks up, with moss on it; inside it takes the light of what grows there.
  const tint = new THREE.Color(), stone = (pts: P[], within: number, u: number) => {
    const m = pts.reduce((n, p) => n + p[1], 0) / pts.length, [a, b, d] = pts.map((p) => new THREE.Vector3(...p)), up = Math.abs(b.clone().sub(a).cross(d.clone().sub(a)).normalize().y), grain = rough([pts[0][0], m, pts[0][2]], 1, 0.9)
    if (within) tint.set(lit ? '#0c181d' : '#27343a').lerp(new THREE.Color('#2f8f92'), lit ? 0.6 * Math.max(0, -u - 0.05) ** 1.3 : 0.1).multiplyScalar(1 + grain * 0.25)
    else tint.set('#4c6166').lerp(new THREE.Color(up > 0.72 ? '#5f8f6c' : '#71858a'), up > 0.72 ? 0.65 : 0.4 + grain * 0.5).multiplyScalar(0.92 + grain * 0.2)
    if (within && den) {
      // Seen from inside only, so that it never stands before somebody whom one follows through the rock.
      const f = frame(0), mid = a.clone().add(b).add(d).divideScalar(3), out = b.clone().sub(a).cross(d.clone().sub(a)).dot(mid.clone().sub(new THREE.Vector3(f.x, f.y, f.z))) > 0
      den.fan(out ? [...pts].reverse() : pts, c(gloom(u))); return
    }
    s.fan(pts, c(`#${tint.getHexString()}`))
  }
  // At the closed tip both edges meet at a single point. Only the first triangle has area.
  for (let i = 0; i < S; i++) {
    const u0 = (i / S) * 2 - 1, u1 = ((i + 1) / S) * 2 - 1
    for (let j = 0; j < A; j++) {
      const v0 = j / A, v1 = (j + 1) / A
      for (const [skin, within] of [[shell, 0], [tunnel, 1]] as const) {
        const p = skin(u0, v0), q = skin(u1, v0), t = skin(u1, v1), w = skin(u0, v1)
        if (p[1] !== q[1] || q[1] !== t[1]) stone([p, q, t], within, u0)
        if ((!blind || i > 0) && (p[1] !== t[1] || t[1] !== w[1])) stone([p, t, w], within, u0)
      }
    }
    // Under the walls too: towards the closed end the gap between their feet rises out of the sand.
    if (den) {
      const p = tunnel(u0, 1), t = tunnel(u1, 0)
      stone([p, tunnel(u1, 1), t], 1, u0)
      if (i > 0) stone([p, t, tunnel(u0, 0)], 1, u0)
    }
  }
  for (const u of blind ? [1] : [-1, 1]) {
    const f = frame(u), lip = (v: number): P => { const a = tunnel(u, v), b = shell(u, v), k = 0.9 + rough(b, 0.7, 0.6); return [(a[0] * 0.45 + b[0] * 0.55) + f.fx * u * k, a[1] * 0.45 + b[1] * 0.55, (a[2] * 0.45 + b[2] * 0.55) + f.fz * u * k] }
    for (let j = 0; j < A; j++) { const v0 = j / A, v1 = (j + 1) / A, [a, b, d, e, g, h] = [tunnel(u, v0), tunnel(u, v1), lip(v0), lip(v1), shell(u, v0), shell(u, v1)]; stone([a, b, e], 0, u); stone([a, e, d], 0, u); stone([d, e, h], 0, u); stone([d, h, g], 0, u) }
    // Boulders at the feet of either mouth, and teeth of stone that hang from its edge.
    for (const side of [-1, 1]) for (let n = 0; n < 5; n++) { const k = 0.5 + r() * 1.1, out = inner + 0.8 + r() * wall, x = f.x + f.nx * side * out + f.fx * u * (0.6 + r() * 1.8), z = f.z + f.nz * side * out + f.fz * u * (0.6 + r() * 1.8); s.add(rock(k, 1).scale(1.2, 0.8, 1).rotateY(r() * 6).translate(x, bottom(x, z, wreck) + k * 0.15, z), c(['#54686c', '#5f7478', '#4a5d62'][n % 3])) }
    // The face of a grotto is a heap that has come down round a hole: large ones beside the mouth and over it, none in the way.
    if (blind) for (let n = 0; n < 15; n++) { const a = -0.1 + (n / 14) * (Math.PI + 0.2), k = 1.1 + r() * 0.8, out = inner * wide(1) + k + 0.7 + r() * 1.6, y = Math.max(f.foot + 1.2, f.y + Math.sin(a) * out * 0.92), ahead = 0.4 + r() * 1.3 + (y < f.y ? 0.8 : 0); s.add(rock(k, 1).scale(1.2, 0.85, 1).rotateY(r() * 6).rotateZ(r() - 0.5).translate(f.x + f.nx * Math.cos(a) * out + f.fx * ahead, y, f.z + f.nz * Math.cos(a) * out + f.fz * ahead), c(['#54686c', '#5f7478', '#4a5d62', '#55705f'][n % 4])) }
    if (lit) for (const v of [0.34, 0.42, 0.47, 0.56, 0.65]) { const [x, y, z] = tunnel(u * 0.94, v), h = 0.7 + r() * 0.9; s.add(new THREE.ConeGeometry(0.26, h, 5).rotateX(Math.PI).translate(x, y - h / 2 + 0.25, z), c('#16242a')) }
  }
  // The brow hangs over the mouth, and a slab leans on one side of it: a crack in a heap, not a gate.
  if (blind) { const f = frame(1), at = (side: number, up: number, ahead: number): P => [f.x + f.nx * side + f.fx * ahead, f.foot + 1.2 + up, f.z + f.nz * side + f.fz * ahead]; for (const [side, up, ahead, k, wide, high, tilt] of [[-0.6, 11.1, 1.3, 2.5, 1.9, 0.75, 0.12], [3.6, 9.6, 1.2, 1.9, 1.2, 0.9, -0.5], [-4.4, 9.1, 1.1, 2, 1.1, 1, 0.55], [5.4, 3.6, 1.5, 2, 0.8, 2.1, 0.22], [-5.9, 2.4, 1.2, 2.3, 0.9, 1.5, -0.15], [6.6, 1, 2.6, 1.9, 1.3, 0.8, 0]]) s.add(rock(k, 1).scale(wide, high, 1).rotateZ(tilt).rotateY(Math.atan2(f.fx, f.fz)).translate(...at(side, up, ahead)), c(['#4a5d62', '#54686c', '#465a55'][Math.round(k * 10) % 3])) }
  // What has settled on its back.
  for (let n = 0; n < (lit ? 16 : 8); n++) { const [x, y, z] = shell((r() - 0.5) * 1.5, 0.22 + r() * 0.56), hue = ['#ff8f6b', '#e86f8f', '#ffc65c', '#b68cf0'][n % 4]; for (let b = 0; b < 4; b++) { const h = 0.5 + r() * 0.8, a = (b / 4) * 6.28 + r(); s.add(tube(0.06, 0.13, h, 5).translate(0, h / 2 - 0.1, 0).rotateZ(0.25 + r() * 0.4).rotateY(a).translate(x, y, z), c(n % 3 ? hue : '#3fae72')) } }
  const { x, y, z } = frame(0); return { x, z, r: inner + wall * 0.5, top: y + inner * flat + roof }
}
/** The dark on the sand in the grotto. It runs out a little before the mouth. */
function shadeOf(wreck: Bay['wreck'], { x, z, way }: { x: number; z: number; way: THREE.Vector3 }) {
  const pos: number[] = [], color: number[] = [], U = 22, W = 8, tint = new THREE.Color()
  const at = (i: number, j: number) => { const u = -1 + (i / U) * 2.3, q = ((j / W) * 2 - 1) * CAVE.inner * Math.max(0.05, caveWide(u)) * 1.08, px = x + way.x * u * CAVE.long + way.z * q, pz = z + way.z * u * CAVE.long - way.x * q; pos.push(px, bottom(px, pz, wreck) + 0.09, pz); tint.set(gloom(u)); color.push(tint.r, tint.g, tint.b, 0.98 * (1 - THREE.MathUtils.smoothstep(u, 0.55, 1.28)) * (u > 0.9 ? 1 - Math.abs((j / W) * 2 - 1) ** 3 : 1)) }
  for (let i = 0; i < U; i++) for (let j = 0; j < W; j++) for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) at(i + a, j + b)
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(color, 4))
}
/** Kelp before the mouth of the grotto: it hangs from the brow, and stands at both sides. */
function curtain(wreck: Bay['wreck'], { x, z, way }: { x: number; z: number; way: THREE.Vector3 }, foot: number) {
  const s = new Solid(), r = seeded(57), greens = ['#1d5a41', '#2a6b45', '#3f7a3c', '#17493f', '#5b7a35']
  const blade = (side: number, from: number, along: number, h: number, w: number, bend: number, hex: string) => {
    const a = r() * 3.1, n = 6, px = x + way.z * side + way.x * along, pz = z - way.x * side + way.z * along
    // What hangs moves at its lower end, and what stands at its upper one.
    const move = ([, y]: P): P => [bend * Math.min(1, Math.abs(y - from) / Math.abs(h)) ** 1.4, 0, 0], at = (k: number, q: number): P => { const u = k / n, wide = w * (u < 0.15 ? 0.6 + u * 2.6 : 1 - ((u - 0.15) / 0.85) ** 2 * 0.9), c1 = Math.sin(u * 5 + a * 3) * w * 0.7; return [px + Math.cos(a) * (q * wide) + c1 * way.z, from + h * u, pz + Math.sin(a) * (q * wide) - c1 * way.x] }
    for (let k = 0; k < n; k++) s.fan([at(k, -1), at(k, 1), at(k + 1, 1), at(k + 1, -1)], c(hex), move)
  }
  const many = detail.light ? 0.55 : 1, mid = foot + CAVE.up, R = CAVE.inner * caveWide(1)
  for (let i = 0; i < 34 * many; i++) { const side = (r() * 2 - 1) * (R + 1), arch = mid + Math.sqrt(Math.max(0, 1 - (side / (R + 1.2)) ** 2)) * R * CAVE.flat + 1.1, drop = (arch - foot) * (0.3 + 0.55 * (Math.abs(side) / R) ** 1.5 + r() * 0.22); blade(side, arch, CAVE.long + 1.5 + r() * 1.3, -Math.min(drop, arch - foot - 0.4), 0.1 + r() * 0.14, 0.55, greens[i % 5]) }
  for (let i = 0; i < 30 * many; i++) { const q = i % 2 ? 1 : -1, side = q * (R - 0.6 + r() * 4.6), along = CAVE.long + 2.2 + r() * 2.4, px = x + way.z * side + way.x * along, pz = z - way.x * side + way.z * along; blade(side, bottom(px, pz, wreck) - 0.1, along, 2.6 + r() * 5.6, 0.12 + r() * 0.16, 0.8, greens[(i * 2) % 5]) }
  return s.build()
}
/** The grotto beside the wreck, black behind its one mouth, and a bare arch behind the wreck, which the shoals swim through. */
export function buildRocks({ wreck, half }: Bay) {
  const s = new Solid(), hill = new Solid(), den = new Solid(), { x: g, z: gz, way } = grotto(half.x), gate = archOf(half.x), foot = bottom(g, 0, wreck)
  const cave = vault(hill, den, wreck, { ...CAVE, blind: true, frame: (u) => ({ x: g + way.x * u * CAVE.long, y: foot + CAVE.up, z: gz + way.z * u * CAVE.long, nx: way.z, nz: -way.x, fx: way.x, fz: way.z, foot: foot - 1.2 }) }, 88)
  const arch = vault(s, undefined, wreck, { ...ARCH, flat: 1, blind: false, frame: (u) => ({ x: gate.x + gate.way.x * u * 2, y: gate.y, z: gate.z + gate.way.z * u * 2, nx: gate.way.z, nz: -gate.way.x, fx: gate.way.x, fz: gate.way.z, foot: bottom(gate.x, gate.z, wreck) - 0.8 }) }, 31)
  return { rocks: s.build(), hill: hill.build(), weeds: curtain(wreck, { x: g, z: gz, way }, foot), den: den.build(), shade: shadeOf(wreck, { x: g, z: gz, way }), posts: [cave, arch], grotto: { ...cave, y: foot + CAVE.up, way } }
}

/** After the steel ball in which two people went half a mile down in 1932: skids of wood, stubby windows at its sides, a shackle for the cable. The large window is ours. */
export const bathysphere = one(() => { const s = new Solid(), brass = '#b5853f', steel = '#4f7f9e', dark = '#35596f', wood = '#6b4a35'
  // Leave the forward cap open under the brass rim.
  const opening = Math.asin(0.66 / 1.25)
  s.add(new THREE.SphereGeometry(1.25, 12, 7, 0, Math.PI * 2, opening, Math.PI - opening).rotateX(Math.PI / 2).translate(0, 1.55, 0), c(steel)).add(new THREE.TorusGeometry(1.26, 0.07, 4, 12, Math.PI * 2 - 1.2).rotateZ(Math.PI / 2 + 0.6).rotateX(Math.PI / 2).translate(0, 1.55, 0), c(dark)).add(new THREE.TorusGeometry(0.66, 0.12, 5, 12).translate(0, 1.55, 1.08), c('#d0a052'))
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6
    s.add(tube(0.036, 0.044, 0.045, 4).rotateX(Math.PI / 2).translate(Math.cos(a) * 0.66, 1.55 + Math.sin(a) * 0.66, 1.18), c('#82592f'))
  }
  // A window like a gun barrel at one side, and at the other the hatch, which is bolted from outside.
  const out = (g: THREE.BufferGeometry, side: number, far: number, hex: string) => s.add(g.rotateZ(-side * Math.PI / 2).translate(side * far, 1.6, 0.1), c(hex))
  out(tube(0.27, 0.36, 0.42, 9), -1, 1.36, dark); out(tube(0.2, 0.2, 0.03, 9), -1, 1.58, '#cfeaf0'); out(tube(0.31, 0.31, 0.08, 9), -1, 1.54, brass)
  out(tube(0.55, 0.62, 0.22, 10), 1, 1.2, dark); out(tube(0.42, 0.5, 0.1, 10), 1, 1.35, steel)
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; s.add(tube(0.05, 0.05, 0.1, 4).rotateZ(Math.PI / 2).translate(1.33, 1.6 + Math.sin(a) * 0.52, 0.1 + Math.cos(a) * 0.52), c(brass)) }
  // Where the cable holds it, and what is left of the cable.
  s.add(tube(0.3, 0.42, 0.24, 8).translate(0, 2.82, 0), c(dark)); for (const q of [-1, 1]) s.add(box(0.09, 0.34, 0.24).translate(q * 0.15, 3.05, 0), c(steel))
  s.add(tube(0.05, 0.05, 0.46, 6).rotateZ(Math.PI / 2).translate(0, 3.12, 0), c(brass)).add(new THREE.TorusGeometry(0.17, 0.045, 4, 8).rotateY(Math.PI / 2).translate(0, 3.24, 0), c('#59615f')); s.link([0, 3.36, 0], [0.12, 3.5, -0.1], 0.04, 0.03, '#59615f')
  for (const q of [-1, 1]) { s.add(box(0.3, 0.24, 2.7).translate(q * 0.72, 0.12, 0), c(wood)); for (const z of [-0.6, 0.6]) s.add(box(0.16, 0.5, 0.2).rotateZ(q * 0.25).translate(q * 0.72, 0.42, z), c(dark)) }
  for (const z of [-0.85, 0.85]) s.add(box(1.9, 0.12, 0.2).translate(0, 0.28, z), c(wood))
  return s.build() })
export const radio = one(() => { const s = new Solid().add(box(1, 1.1, 0.5).translate(0, 0.55, 0), c('#7a4526')).add(tube(0.5, 0.5, 0.49, 18).rotateX(Math.PI / 2).translate(0, 1.1, 0), c('#8a5230')).add(box(1.1, 0.1, 0.58).translate(0, 0.05, 0), c('#54301b')).add(box(0.9, 0.05, 0.54).translate(0, 0.55, 0), c('#c79a5a'))
  // Cloth over the loudspeaker, in an arched opening, with a few bars before it.
  s.add(box(0.72, 0.46, 0.018).translate(0, 0.85, 0.25), c('#b39a6a')).add(tube(0.36, 0.36, 0.018, 14, ).rotateX(Math.PI / 2).translate(0, 1.08, 0.249), c('#b39a6a'))
  for (const [x, h] of [[-0.24, 0.72], [-0.08, 0.82], [0.08, 0.82], [0.24, 0.72]]) s.add(box(0.045, h, 0.03).translate(x, 0.62 + h / 2, 0.262), c('#5e351d'))
  s.add(box(0.76, 0.045, 0.03).translate(0, 1, 0.264), c('#5e351d'))
  // A round dial that is still lit, its needle, and two knobs.
  s.add(tube(0.15, 0.15, 0.03, 12).rotateX(Math.PI / 2).translate(0, 0.32, 0.25), c('#c79a5a')).add(tube(0.12, 0.12, 0.03, 12).rotateX(Math.PI / 2).translate(0, 0.32, 0.262), c('#ffd98a')).add(box(0.014, 0.1, 0.012).translate(0, 0.05, 0).rotateZ(-0.6).translate(0, 0.32, 0.282), c('#9e3929'))
  for (const x of [-0.32, 0.32]) s.add(tube(0.065, 0.08, 0.1, 8).rotateX(Math.PI / 2).translate(x, 0.3, 0.29), c('#e8cf96')); return s.build() })
