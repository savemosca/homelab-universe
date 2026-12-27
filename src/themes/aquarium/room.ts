import * as THREE from 'three'
import { seeded } from '../../../shared/rules/random.ts'
import type { Bay } from './bay.ts'
import { Solid, type Coat, type P } from './solid.ts'

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d), tube = (a: number, b: number, h: number, n = 10) => new THREE.CylinderGeometry(a, b, h, n), c = (hex: string): Coat => [hex, 0]
/** A lamp: where it is, how far it reaches, and its colour. */
interface Lamp { at: THREE.Vector3; reach: number; color: THREE.Color }

/** Writes the light into the colours, face by face: the lamps of the scene shine under water, and have no business out here. */
function shade(g: THREE.BufferGeometry, { tank }: Bay, lamps: Lamp[]) {
  const p = g.getAttribute('position'), color = g.getAttribute('color') as THREE.BufferAttribute, reach = (tank.top - tank.floor) * 0.42, glow = new THREE.Color('#4fd6dd'), sum = new THREE.Color(), tint = new THREE.Color()
  const [a, b, d, n, mid, to] = Array.from({ length: 6 }, () => new THREE.Vector3())
  const add = (light: THREE.Color, k: number) => sum.add(tint.copy(light).multiplyScalar(k))
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); d.fromBufferAttribute(p, i + 2)
    mid.copy(a).add(b).add(d).divideScalar(3); n.copy(b).sub(a).cross(d.sub(a)).normalize()
    sum.setRGB(0.055, 0.066, 0.09).multiplyScalar(1 + n.y * 0.5)
    // The tank shines out of its front, on whatever is before it and beside it.
    to.set(THREE.MathUtils.clamp(mid.x, -tank.x, tank.x), THREE.MathUtils.clamp(mid.y, tank.floor + reach * 0.3, tank.top), tank.front).sub(mid); const far = to.length()
    to.y += reach; to.z += reach * 0.3; add(glow, (0.25 + 0.75 * Math.max(0, n.dot(to.normalize()))) * (0.7 / (1 + (far / reach) ** 2)))
    for (const l of lamps) { to.copy(l.at).sub(mid); const off = to.length(); add(l.color, (0.12 + 0.88 * Math.max(0, n.dot(to.divideScalar(off)))) / (1 + (off / l.reach) ** 2)) }
    for (let k = i; k < i + 3; k++) color.setXYZ(k, Math.min(1, color.getX(k) * sum.r), Math.min(1, color.getY(k) * sum.g), Math.min(1, color.getZ(k) * sum.b))
  }
  return g
}

/**
 * The room at night in which the tank stands, the same one as in the picture that the entrance starts from: a window with pines, a desk lamp,
 * a plant, books, an old computer, a rack. `things` are lit, `lights` shine by themselves. On a screen nobody sees it again once they are in.
 */
export function buildRoom(bay: Bay, alone = false) {
  const { tank } = bay, s = new Solid(), lights = new Solid(), r = seeded(404), U = tank.top - tank.floor, X = tank.x, F = tank.front, wall = tank.back - U * 0.5, T = tank.floor - U * 0.09, deep = F - tank.back
  const put = (g: THREE.BufferGeometry, hex: string, x: number, y: number, z: number) => s.add(g.translate(x, y, z), c(hex)), shine = (g: THREE.BufferGeometry, hex: string, x: number, y: number, z: number) => lights.add(g.translate(x, y, z), c(hex))
  const WOOD = ['#8a5836', '#7b4c2d', '#94613c', '#70452a'], DARK = '#4a2e1e', BRASS = '#d0a04e', BLACK = '#2a2c30'

  // The frame of the tank: a plinth and a rim of wood with a line of brass, posts in the corners, and a hood that holds the lamp.
  const rim = (y: number, high: number, out: number, hex: string) => { for (const z of [F, tank.back]) put(box((X + out) * 2, high, out * 2), hex, 0, y, z); for (const q of [-1, 1]) for (let i = 0; i < 6; i++) put(box(out * 2, high, deep / 6), hex, q * X, y, tank.back + ((i + 0.5) / 6) * deep) }
  rim(tank.floor - U * 0.025, U * 0.05, U * 0.034, WOOD[1]); rim(tank.floor - U * 0.066, U * 0.045, U * 0.05, DARK); rim(tank.floor + U * 0.004, U * 0.008, U * 0.037, BRASS)
  rim(tank.top + U * 0.012, U * 0.036, U * 0.026, WOOD[1]); rim(tank.top - U * 0.01, U * 0.008, U * 0.029, BRASS)
  for (const q of [-1, 1]) { put(box(U * 0.026, U, U * 0.026), DARK, q * X, tank.floor + U / 2, F); for (const y of [tank.floor + U * 0.03, tank.top - U * 0.04]) put(box(U * 0.044, U * 0.05, U * 0.044), BRASS, q * X, y, F) }
  for (let i = 0; i < 10; i++) { const w = (X * 1.96) / 10, x = -X * 0.98 + (i + 0.5) * w; put(box(w * 0.985, U * 0.085, deep * 0.5), WOOD[i % 4], x, tank.top + U * 0.15, F - deep * 0.3); put(box(w * 0.985, U * 0.025, deep * 0.53), WOOD[(i + 1) % 4], x, tank.top + U * 0.2, F - deep * 0.3) }
  for (const q of [-1, 1]) for (const z of [F - deep * 0.09, F - deep * 0.5]) put(tube(U * 0.01, U * 0.01, U * 0.1, 6), BRASS, q * X * 0.9, tank.top + U * 0.065, z)
  shine(box(X * 1.84, U * 0.018, U * 0.05), '#dffffb', 0, tank.top + U * 0.102, F - deep * 0.075)
  put(box(U * 0.3, U * 0.034, U * 0.012), BRASS, 0, tank.floor - U * 0.026, F + U * 0.036)
  // What keeps it going: a filter on the rim with its pipe, a thermometer on the glass, and a net.
  const fx = X * 0.88
  put(box(U * 0.1, U * 0.1, U * 0.06), BLACK, fx, tank.top + U * 0.012, F + U * 0.06); shine(box(U * 0.009, U * 0.009, U * 0.008), '#6dff9c', fx - U * 0.032, tank.top + U * 0.045, F + U * 0.091); put(box(U * 0.07, U * 0.008, U * 0.008), '#59606a', fx, tank.top + U * 0.02, F + U * 0.091)
  put(box(U * 0.022, U * 0.2, U * 0.008), '#e8ecec', -X + U * 0.075, tank.floor + U * 0.6, F + U * 0.012); shine(box(U * 0.007, U * 0.11, U * 0.006), '#ff5b48', -X + U * 0.075, tank.floor + U * 0.575, F + U * 0.017)
  // On a real table there is only the tank.
  if (alone) return { things: shade(s.build(), bay, [{ at: new THREE.Vector3(0, tank.top + U, F + U), reach: U * 2, color: new THREE.Color('#ffe2bd').multiplyScalar(0.8) }]), lights: lights.build(), lamp: undefined, size: U, table: T }

  // A desk of planks, its edge, drawers with knobs, and legs.
  const wide = X * 2 + U * 2.6, front = F + U * 0.42, back = wall + 1
  for (let i = 0; i < 9; i++) for (let k = 0; k < 26; k++) { const z = front - ((i + 0.5) / 9) * (front - back), w = wide / 26; put(box(w, U * 0.05, ((front - back) / 9) * 0.985), WOOD[(i * 7 + Math.floor((k + i * 4) / 9)) % 4], -wide / 2 + (k + 0.5) * w, T - U * 0.025, z) }
  for (let k = 0; k < 26; k++) put(box(wide / 26, U * 0.026, U * 0.03), DARK, -wide / 2 + ((k + 0.5) * wide) / 26, T - U * 0.063, front - U * 0.01)
  for (let i = 0; i < 5; i++) { const w = wide / 5, x = -wide / 2 + (i + 0.5) * w; for (let k = 0; k < 6; k++) put(box((w * 0.94) / 6, U * 0.24, U * 0.03), WOOD[i % 2 ? 1 : 3], x - w * 0.47 + ((k + 0.5) * w * 0.94) / 6, T - U * 0.215, front - U * 0.03); put(box(w * 0.86, U * 0.012, U * 0.01), DARK, x, T - U * 0.115, front - U * 0.012); put(box(w * 0.86, U * 0.012, U * 0.01), DARK, x, T - U * 0.315, front - U * 0.012); put(new THREE.IcosahedronGeometry(U * 0.022, 1), BRASS, x, T - U * 0.215, front); put(box(w, U * 0.02, U * 0.05), DARK, x, T - U * 0.35, front - U * 0.035) }

  // Left: the lamp that lights this corner, books with a mug on them, and a tin of food.
  const lx = -X - U * 0.42, lz = F + U * 0.1, elbow: P = [lx - U * 0.17, T + U * 0.42, lz], head: P = [lx + U * 0.06, T + U * 0.6, lz + U * 0.03]
  const rod = ([ax, ay, az]: P, [bx, by, bz]: P, k: number, hex: string) => { const a = new THREE.Vector3(ax, ay, az), way = new THREE.Vector3(bx, by, bz).sub(a), long = way.length(); s.add(tube(k, k, long, 7).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())).translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), c(hex)) }
  put(tube(U * 0.1, U * 0.115, U * 0.03, 16), '#3d5a4c', lx - U * 0.05, T + U * 0.015, lz); rod([lx - U * 0.05, T + U * 0.03, lz], elbow, U * 0.011, BRASS); rod(elbow, head, U * 0.011, BRASS); put(new THREE.IcosahedronGeometry(U * 0.022, 1), BRASS, ...elbow)
  s.add(new THREE.CylinderGeometry(U * 0.035, U * 0.12, U * 0.13, 16, 1, true).rotateZ(0.42).translate(head[0] + U * 0.03, head[1] - U * 0.03, head[2]), c('#4f7a63')); shine(new THREE.IcosahedronGeometry(U * 0.04, 1), '#ffd391', head[0] + U * 0.045, head[1] - U * 0.055, head[2])
  let y = T; for (const [w, h, hex, turn] of [[0.26, 0.045, '#8c3b34', 0.1], [0.24, 0.036, '#2f5d73', -0.12], [0.21, 0.04, '#c79a45', 0.2]] as const) { s.add(box(U * w, U * h, U * 0.17).rotateY(turn).translate(-X - U * 0.17, y + (U * h) / 2, F + U * 0.24), c(hex)); s.add(box(U * (w - 0.012), U * h * 0.72, U * 0.172).rotateY(turn).translate(-X - U * 0.162, y + (U * h) / 2, F + U * 0.24), c('#e9dfc6')); y += U * h }
  put(tube(U * 0.04, U * 0.036, U * 0.085, 14), '#e8e2d4', -X - U * 0.18, y + U * 0.0425, F + U * 0.24); put(tube(U * 0.035, U * 0.035, U * 0.004, 14), '#3a2114', -X - U * 0.18, y + U * 0.086, F + U * 0.24); put(new THREE.TorusGeometry(U * 0.024, U * 0.007, 6, 12), '#e8e2d4', -X - U * 0.135, y + U * 0.043, F + U * 0.24)
  put(tube(U * 0.045, U * 0.045, U * 0.1, 14), '#d9573f', -X * 0.62, T + U * 0.05, F + U * 0.25); put(tube(U * 0.0455, U * 0.0455, U * 0.045, 14), '#f3e3b8', -X * 0.62, T + U * 0.05, F + U * 0.25); put(tube(U * 0.047, U * 0.047, U * 0.014, 14), '#f3f0e6', -X * 0.62, T + U * 0.105, F + U * 0.25)
  s.add(new THREE.OctahedronGeometry(1).scale(U * 0.02, U * 0.011, U * 0.004).translate(-X * 0.62, T + U * 0.05, F + U * 0.297), c('#e07b39'))
  for (let i = 0; i < 9; i++) put(new THREE.OctahedronGeometry(U * 0.0045), ['#e07b39', '#c94f3a', '#7fae52'][i % 3], -X * 0.62 + U * (0.07 + r() * 0.09), T + U * 0.004, F + U * (0.22 + r() * 0.09))

  // Right: the old computer, still on, and a plant that hangs over the rim.
  const px = X + U * 0.47, pz = F + U * 0.02, BEIGE = '#d9c9a5'
  put(box(U * 0.4, U * 0.46, U * 0.38), BEIGE, px, T + U * 0.27, pz); put(box(U * 0.36, U * 0.045, U * 0.34), '#b5a582', px, T + U * 0.0225, pz); put(box(U * 0.32, U * 0.25, U * 0.012), '#a3946f', px, T + U * 0.345, pz + U * 0.192); shine(box(U * 0.28, U * 0.21, U * 0.006), '#06130f', px, T + U * 0.345, pz + U * 0.199)
  for (let i = 0; i < 6; i++) shine(box(U * (0.06 + r() * 0.13), U * 0.011, U * 0.003), i ? '#4fd98a' : '#b9e04f', px - U * 0.07 + (i % 3) * U * 0.012, T + U * (0.425 - i * 0.031), pz + U * 0.203)
  put(box(U * 0.13, U * 0.012, U * 0.01), BLACK, px + U * 0.07, T + U * 0.15, pz + U * 0.192); put(box(U * 0.4, U * 0.024, U * 0.13), '#c9b993', px, T + U * 0.012, pz + U * 0.32); for (let i = 0; i < 33; i++) put(box(U * 0.026, U * 0.014, U * 0.026), '#efe3c4', px - U * 0.165 + (i % 11) * U * 0.033, T + U * 0.029, pz + U * (0.285 + Math.floor(i / 11) * 0.035))
  const gx = X + U * 0.12, gz = F + U * 0.24
  put(tube(U * 0.07, U * 0.05, U * 0.12, 12), '#b3603c', gx, T + U * 0.06, gz); put(tube(U * 0.076, U * 0.076, U * 0.025, 12), '#c26c45', gx, T + U * 0.115, gz)
  for (let i = 0; i < 15; i++) { const a = i * 2.4, h = U * (0.1 + r() * 0.16), out = U * (0.05 + r() * 0.09), tip = new THREE.Vector3(gx + Math.cos(a) * out, T + U * 0.12 + h, gz + Math.sin(a) * out * 0.8), k = U * (0.034 + r() * 0.02); rod([gx, T + U * 0.12, gz], [tip.x, tip.y, tip.z], U * 0.003, '#3f7a46'); s.add(new THREE.OctahedronGeometry(1).scale(k, k * 0.22, k * 0.62).rotateZ(-0.5).rotateY(-a).translate(tip.x + Math.cos(a) * k * 0.6, tip.y - k * 0.2, tip.z + Math.sin(a) * k * 0.6), c(['#4f9a56', '#3f8549', '#66ae62'][i % 3])) }

  // The wall: boards, and a window in the middle, which is far behind and so has to be large.
  const high = tank.top + U * 2.6, WX = X * 1.62, WY = tank.top + U * 0.62, WW = U * 1.1, WH = U * 0.98
  for (let i = 0; i < 44; i++) for (let k = 0; k < 7; k++) { const w = (wide * 2.4) / 44, h = (high - T) / 7; put(box(w * 0.965, h, 2), ['#5a4636', '#544032', '#614c3a'][(i * 5) % 3], -wide * 1.2 + (i + 0.5) * w, T + (k + 0.5) * h, wall) }
  const z = wall + 1.5
  for (const side of [-1, 1]) {
    const x = side * WX
    lights.fan([[x - WW / 2, WY - WH / 2, z], [x + WW / 2, WY - WH / 2, z], [x + WW / 2, WY + WH / 2, z], [x - WW / 2, WY + WH / 2, z]], c('#0d2140')).fan([[x - WW / 2, WY - WH / 2, z + 0.1], [x + WW / 2, WY - WH / 2, z + 0.1], [x + WW / 2, WY - WH * 0.1, z + 0.1], [x - WW / 2, WY - WH * 0.1, z + 0.1]], c('#1a3a5c'))
    for (let i = 0; i < 26; i++) shine(new THREE.OctahedronGeometry(U * (0.003 + r() * 0.004)), '#cfe2ff', x + (r() - 0.5) * WW * 0.94, WY + r() * WH * 0.47, z + 0.3)
    if (side < 0) shine(new THREE.CircleGeometry(U * 0.075, 18), '#f4ecd2', x + WW * 0.2, WY + WH * 0.26, z + 0.4)
    for (let i = 0; i < 9; i++) { const h = WH * (0.3 + r() * 0.34), w = h * 0.36, tx = x - WW * 0.44 + (i / 8) * WW * 0.88; for (let q = 0; q < 3; q++) lights.tri([tx - w * (0.5 - q * 0.13), WY - WH / 2 + h * q * 0.27, z + 0.5 + i * 0.02], [tx + w * (0.5 - q * 0.13), WY - WH / 2 + h * q * 0.27, z + 0.5 + i * 0.02], [tx, WY - WH / 2 + h * (0.46 + q * 0.27), z + 0.5 + i * 0.02], c(i % 2 ? '#071520' : '#0a1c2a')) }
    for (const [w, h, dx, dy] of [[WW + U * 0.1, U * 0.06, 0, WH / 2], [WW + U * 0.16, U * 0.07, 0, -WH / 2], [U * 0.06, WH, WW / 2, 0], [U * 0.06, WH, -WW / 2, 0], [U * 0.03, WH, 0, 0], [WW, U * 0.03, 0, 0]]) put(box(w, h, U * 0.07), '#8a6243', x + dx, WY + dy, z + 1)
    // Curtains, in folds.
    for (const q of [-1, 1]) for (let i = 0; i < 6; i++) put(tube(U * 0.034, U * 0.04, WH * 1.22, 7), i % 2 ? '#7d4a3a' : '#8f5644', x + q * (WW * 0.5 + U * (0.02 + i * 0.045)), WY - WH * 0.05, z + U * 0.07)
    put(tube(U * 0.014, U * 0.014, WW + U * 0.75, 7).rotateZ(Math.PI / 2), BRASS, x, WY + WH * 0.58, z + U * 0.08)
  }
  // Between the windows two shelves, with books, a ship, a globe and shells.
  for (const [n, sy] of [tank.top + U * 0.42, tank.top + U * 0.86].entries()) {
    for (let i = 0; i < 8; i++) put(box((X * 1.24) / 8, U * 0.035, U * 0.2), WOOD[1], -X * 0.62 + ((i + 0.5) * X * 1.24) / 8, sy, wall + U * 0.12)
    for (let x = -X * 0.6; x < X * 0.55;) { const w = U * (0.026 + r() * 0.026), h = U * (0.18 + r() * 0.1); if (n ? x > -X * 0.12 && x < X * 0.3 : x > X * 0.02 && x < X * 0.42) { x += U * 0.05; continue } s.add(box(w * 0.93, h, U * 0.14).rotateZ(r() < 0.12 ? -0.12 : 0).translate(x + w / 2, sy + U * 0.02 + h / 2, wall + U * 0.12), c(['#8c3b34', '#2f5d73', '#c79a45', '#52724e', '#77517c', '#b98d6a'][Math.floor(r() * 6)])); x += w }
    if (n) { put(new THREE.IcosahedronGeometry(U * 0.1, 2), '#3f7f99', X * 0.1, sy + U * 0.17, wall + U * 0.13); put(new THREE.TorusGeometry(U * 0.118, U * 0.008, 5, 20).rotateY(0.4), BRASS, X * 0.1, sy + U * 0.17, wall + U * 0.13); put(tube(U * 0.05, U * 0.07, U * 0.04, 10), DARK, X * 0.1, sy + U * 0.04, wall + U * 0.13) }
    else { const sx = X * 0.22; s.add(box(U * 0.24, U * 0.045, U * 0.05).translate(sx, sy + U * 0.055, wall + U * 0.13), c('#8a5836')); for (const [dx, h] of [[-0.06, 0.17], [0.03, 0.2]]) { put(tube(U * 0.005, U * 0.005, U * h, 5), DARK, sx + U * dx, sy + U * (0.07 + h / 2), wall + U * 0.13); put(box(U * 0.075, U * h * 0.62, U * 0.008), '#eadfc4', sx + U * (dx + 0.012), sy + U * (0.08 + h * 0.5), wall + U * 0.135) } }
  }
  const warm = new THREE.Color('#ffb05e'), lamps: Lamp[] = [
    { at: new THREE.Vector3(head[0] + U * 0.05, head[1] - U * 0.12, head[2] + U * 0.06), reach: U * 0.42, color: warm.clone().multiplyScalar(1.5) },
    // As if another lamp stood in the room behind the reader, so that the wall is not lost in the dark.
    { at: new THREE.Vector3(X * 0.3, tank.top + U * 1.1, wall + U * 1.7), reach: U * 1.5, color: warm.clone().multiplyScalar(0.8) },
    { at: new THREE.Vector3(px, T + U * 0.35, pz + U * 0.5), reach: U * 0.16, color: new THREE.Color('#58e08e').multiplyScalar(0.5) },
  ]
  return { things: shade(s.build(), bay, lamps), lights: lights.build(), lamp: [head[0] + U * 0.045, head[1] - U * 0.06, head[2] + U * 0.1] as P, size: U, table: T }
}

/** How high the tank is in a headset, in metres, and the table under it. */
const HIGH = 0.85, TABLE = 0.72
/** On a screen one looks from inside, far from the shoals. On a table the glass is close to them, so that they are seen from before it. */
export const onTable = (bay: Bay): Bay => ({ ...bay, tank: { ...bay.tank, x: bay.half.x + 12, front: bay.half.z + 12 } })
/** As large as in life: units in a metre, and where the floor is. */
export const measure = ({ tank }: Bay) => { const metre = (tank.top - tank.floor) / HIGH; return { metre, floor: tank.floor - (tank.top - tank.floor) * 0.09 - TABLE * metre } }

/**
 * The rest of the room, for whoever is in it and can turn round: on a screen only the wall behind the tank is ever seen.
 * In metres from the middle of the glass: x to the right, y from the floor, z to the reader and behind them.
 */
export function buildHome(bay: Bay) {
  const { tank } = bay, { metre: m, floor } = measure(bay), U = tank.top - tank.floor, s = new Solid(), lights = new Solid(), r = seeded(77)
  const left = -(tank.x * 2 + U * 2.6) * 1.2 / m, right = -left, far = (tank.back - U * 0.5 - tank.front) / m, near = 3.9, high = (tank.top + U * 1.75 - floor) / m
  const put = (g: THREE.BufferGeometry, hex: string, x: number, y: number, z: number, turn = 0, to = s) => to.add(g.rotateY(turn).scale(m, m, m).translate(x * m, floor + y * m, tank.front + z * m), c(hex))
  const WOOD = ['#7b4c2d', '#8a5836', '#70452a', '#825231'], WALL = ['#5a4636', '#544032', '#614c3a'], DARK = '#3b261a', BRASS = '#d0a04e', CLOTH = '#3f6b70', CLOTH2 = '#4a7a7e'

  // Planks, boards and beams, in pieces small enough to take the light one by one.
  const long = near - far, rows = 26, cols = 12
  for (let i = 0; i < rows; i++) for (let k = 0; k < cols; k++) put(box((right - left) / rows * 0.985, 0.03, long / cols * 0.995), WOOD[(i * 5 + Math.floor((k + i * 3) / 4)) % 4], left + (i + 0.5) * (right - left) / rows, -0.015, far + (k + 0.5) * long / cols)
  for (const side of [left, right]) for (let i = 0; i < 28; i++) for (let k = 0; k < 7; k++) put(box(0.04, high / 7, long / 28 * 0.965), WALL[(i * 5) % 3], side, (k + 0.5) * high / 7, far + (i + 0.5) * long / 28)
  for (let i = 0; i < 34; i++) for (let k = 0; k < 7; k++) put(box((right - left) / 34 * 0.965, high / 7, 0.04), WALL[(i * 5) % 3], left + (i + 0.5) * (right - left) / 34, (k + 0.5) * high / 7, near)
  for (let i = 0; i < 34; i++) for (let k = 0; k < 3; k++) put(box((right - left) / 34 * 0.965, 0.3, 0.04), WALL[(i * 5) % 3], left + (i + 0.5) * (right - left) / 34, (k + 0.5) * 0.3, far)
  for (let i = 0; i < 12; i++) for (let k = 0; k < 10; k++) put(box((right - left) / 12, 0.03, long / 10), '#6b5a48', left + (i + 0.5) * (right - left) / 12, high, far + (k + 0.5) * long / 10)
  for (let i = 0; i < 5; i++) for (let k = 0; k < 12; k++) put(box((right - left) / 12, 0.16, 0.14), DARK, left + (k + 0.5) * (right - left) / 12, high - 0.09, far + (i + 0.7) * long / 5)
  for (const side of [-1, 1]) for (let k = 0; k < 12; k++) put(box(0.03, 0.12, long / 12), DARK, side * (right - 0.03), 0.06, far + (k + 0.5) * long / 12)
  // What the desk stands on.
  for (const x of [-1.3, 1.3]) for (const z of [0.18, far * 0.9]) put(box(0.09, TABLE - 0.1, 0.09), WOOD[0], x, (TABLE - 0.1) / 2, z)

  // A round rug, where one stands.
  for (const [k, hex] of ['#8c3b34', '#e0c48e', '#2f5d73', '#c79a45'].entries()) put(tube(1.25 - k * 0.24, 1.25 - k * 0.24, 0.012, 28), hex, 0, 0.006 + k * 0.004, 1.35)

  /** Seats: a frame, cushions, arms and a back. */
  const seat = (x: number, z: number, turn: number, wide: number) => {
    const at = (g: THREE.BufferGeometry, hex: string, dx: number, y: number, dz: number, lean = 0) => { const a = Math.cos(turn), b = Math.sin(turn); put(g.rotateX(lean), hex, x + dx * a + dz * b, y, z - dx * b + dz * a, turn) }
    const n = Math.max(1, Math.round(wide / 0.68)), w = wide / n
    at(box(wide + 0.3, 0.16, 0.82), CLOTH, 0, 0.2, 0)
    for (let i = 0; i < n; i++) { const dx = -wide / 2 + (i + 0.5) * w; at(box(w * 0.97, 0.16, 0.66), CLOTH2, dx, 0.36, 0.06); at(box(w * 0.97, 0.5, 0.18), CLOTH2, dx, 0.62, -0.28, -0.16) }
    for (const q of [-1, 1]) { at(box(0.17, 0.42, 0.82), CLOTH, q * (wide / 2 + 0.085), 0.41, 0); for (const dz of [-0.33, 0.33]) at(tube(0.025, 0.018, 0.12, 6), DARK, q * (wide / 2 + 0.06), 0.06, dz) }
    at(box(wide + 0.3, 0.66, 0.12), CLOTH, 0, 0.5, -0.42, -0.08)
    at(box(0.38, 0.36, 0.12), '#d98a3d', wide / 2 - 0.22, 0.6, -0.1, -0.35)
  }
  seat(-0.5, 3.25, Math.PI, 2.04); seat(2.3, 1.75, -2.2, 0.72)
  // Asleep on the sofa: a cat.
  const cat = '#c9773a'
  put(new THREE.IcosahedronGeometry(0.15, 1).scale(1.25, 0.62, 1), cat, -1.05, 0.52, 3.12); put(new THREE.IcosahedronGeometry(0.075, 1), cat, -0.89, 0.54, 3.0)
  for (const q of [-1, 1]) put(new THREE.ConeGeometry(0.025, 0.05, 4), '#a85f2b', -0.89 + q * 0.04, 0.62, 3.0)
  put(new THREE.TorusGeometry(0.15, 0.022, 5, 12, 3.4).rotateX(Math.PI / 2), '#a85f2b', -1.04, 0.47, 3.1)

  // A low table with a book and a cup, clear of where one stands.
  put(tube(0.36, 0.36, 0.035, 18), WOOD[1], 1.15, 0.42, 2.55); for (let i = 0; i < 3; i++) put(tube(0.02, 0.014, 0.41, 6), DARK, 1.15 + Math.cos(i * 2.1) * 0.24, 0.205, 2.55 + Math.sin(i * 2.1) * 0.24)
  put(box(0.24, 0.03, 0.17), '#2f5d73', 1.08, 0.453, 2.5, 0.4); put(tube(0.04, 0.034, 0.08, 12), '#e8e2d4', 1.33, 0.478, 2.62)

  // The lamp that stands by the chair.
  const lx = right - 0.55, lz = 2.35
  put(tube(0.16, 0.18, 0.03, 16), DARK, lx, 0.015, lz); put(tube(0.014, 0.014, 1.5, 8), BRASS, lx, 0.77, lz); put(new THREE.CylinderGeometry(0.15, 0.25, 0.28, 16, 1, true), '#ffd9a0', lx, 1.6, lz, 0, lights)

  // Books along the wall on the left, and things between them.
  const bx = left + 0.2, SPINES = ['#8c3b34', '#2f5d73', '#c79a45', '#52724e', '#77517c', '#b98d6a']
  for (const z of [0.55, 1.45, 2.35]) for (const e of [-0.44, 0.44]) put(box(0.3, 2.1, 0.03), WOOD[2], bx, 1.05, z + e)
  for (const z of [0.55, 1.45, 2.35]) for (let k = 0; k < 6; k++) {
    const y = 0.06 + k * 0.4; put(box(0.3, 0.03, 0.88), WOOD[1], bx, y, z)
    if (k === 5) continue
    for (let q = -0.4; q < 0.36;) { const w = 0.026 + r() * 0.026, h = 0.2 + r() * 0.12; if (r() < 0.09) { q += 0.12; continue } put(box(0.19, h, w * 0.93), SPINES[Math.floor(r() * 6)], bx, y + 0.015 + h / 2, z + q + w / 2); q += w }
  }

  // The way out, pictures of the sea, and a tall plant.
  const dx = right - 1.1
  put(box(1.02, 2.12, 0.05), DARK, dx, 1.06, near - 0.03); for (let k = 0; k < 4; k++) put(box(0.86, 0.47, 0.05), WOOD[3], dx, 0.29 + k * 0.5, near - 0.06); put(new THREE.IcosahedronGeometry(0.035, 1), BRASS, dx - 0.36, 1.02, near - 0.11)
  for (const [x, w, h, sky, sea] of [[-1.35, 0.62, 0.8, '#e8b27a', '#2f6f86'], [-0.45, 0.8, 0.56, '#9cc7d6', '#245a72'], [0.4, 0.5, 0.64, '#d98a6a', '#1f4f5f']] as const) {
    put(box(w + 0.07, h + 0.07, 0.03), BRASS, x, 1.75, near - 0.035); put(box(w, h * 0.55, 0.02), sky, x, 1.75 + h * 0.225, near - 0.05); put(box(w, h * 0.45, 0.02), sea, x, 1.75 - h * 0.275, near - 0.05)
    put(new THREE.ConeGeometry(0.07, 0.15, 3), '#f3ead2', x + w * 0.12, 1.75 + h * 0.02, near - 0.07)
  }
  const gx = left + 0.55, gz = near - 0.5
  put(tube(0.2, 0.15, 0.34, 12), '#b3603c', gx, 0.17, gz); put(tube(0.03, 0.04, 0.9, 6), '#6b4a30', gx, 0.75, gz)
  for (let i = 0; i < 26; i++) { const a = i * 2.4, h = 0.85 + (i / 26) * 0.75, o = 0.18 + r() * 0.2; put(new THREE.OctahedronGeometry(1).scale(0.16, 0.02, 0.07).rotateZ(-0.35), i % 2 ? '#3f8549' : '#4f9a56', gx + Math.cos(a) * o, h, gz + Math.sin(a) * o, -a) }

  const warm = new THREE.Color('#ffb05e'), at = (x: number, y: number, z: number) => new THREE.Vector3(x * m, floor + y * m, tank.front + z * m)
  return { things: shade(s.build(), bay, [{ at: at(lx, 1.75, lz), reach: 1.9 * m, color: warm.clone().multiplyScalar(1.6) }, { at: at(-0.4, high - 0.5, 1.6), reach: 2.8 * m, color: warm.clone().multiplyScalar(0.85) }]), lights: lights.build(), lamp: [lx * m, floor + 1.6 * m, tank.front + lz * m] as P, size: m }
}
