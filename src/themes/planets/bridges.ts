import * as THREE from 'three'
import { detail } from '../../core/detail.ts'

/** Bridges that people know, small. Which one stands where is scenery: it follows from the length and the two apps, so it stays the same while the roads do. */
export type Bridge = 'wood' | 'rialto' | 'vecchio' | 'tower' | 'sydney' | 'brooklyn' | 'golden'
/** `stand` holds those of this planet: one is not built twice while another fits. */
export const bridgeFor = (span: number, seed: number, stand: Bridge[] = []): Bridge => {
  const fit: Bridge[] = span < 0.075 ? ['wood', 'rialto'] : span < 0.15 ? ['vecchio', 'tower', 'sydney'] : ['golden', 'brooklyn', 'sydney']
  const times = (b: Bridge) => stand.filter((x) => x === b).length, least = Math.min(...fit.map(times)), left = fit.filter((b) => times(b) === least)
  const kind = left[seed % left.length]
  stand.push(kind)
  return kind
}
/** Half the width of a road. */
export const HALF = 0.0085
// The orange of San Francisco, dull enough not to be taken for a fault, which glows.
const deck: Record<Bridge, string> = { wood: '#d08a4c', rialto: '#e9e1d0', vecchio: '#c9ab7c', tower: '#8d99a6', sydney: '#7d8790', brooklyn: '#b79a76', golden: '#a8523c' }
export const deckColor = (kind: Bridge) => deck[kind]

const Y = new THREE.Vector3(0, 1, 0)
/** Everything of a bridge but its deck. `line` is the middle of the deck, from bank to bank, on a planet around the origin. */
export function bridge(kind: Bridge, line: THREE.Vector3[]): [geometry: THREE.BufferGeometry, color: string][] {
  const out: [THREE.BufferGeometry, string][] = [], far = [0]
  for (let k = 1; k < line.length; k++) far.push(far[k - 1] + line[k].distanceTo(line[k - 1]))
  const span = far.at(-1)!, along = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3()
  if (!span) return out
  /** A place at share `t` of the way, `across` from the middle and `high` over the deck. */
  const at = (t: number, across = 0, high = 0) => {
    let k = 1
    while (k < line.length - 1 && far[k] < t * span) k++
    const p = line[k - 1].clone().lerp(line[k], (t * span - far[k - 1]) / (far[k] - far[k - 1] || 1))
    up.copy(p).normalize(); along.copy(line[k]).sub(line[k - 1]).normalize(); side.crossVectors(up, along).normalize()
    return p.addScaledVector(side, across).addScaledVector(up, high)
  }
  const turn = new THREE.Matrix4()
  /** A block that stands on the deck: its size along, up and across. */
  const block = (t: number, across: number, from: number, to: number, long: number, wide: number, color: string, shape?: THREE.BufferGeometry) => {
    const p = at(t, across, (from + to) / 2), g = shape ?? new THREE.BoxGeometry(1, 1, 1)
    // `side` points the other way round: with it as it is the block would be mirrored, and seen from inside.
    turn.makeBasis(along, up, side.clone().negate())
    out.push([g.scale(long, to - from, wide).applyMatrix4(turn).translate(p.x, p.y, p.z), color])
  }
  const beam = (a: THREE.Vector3, b: THREE.Vector3, thick: number, color: string) => {
    const way = b.clone().sub(a), g = new THREE.BoxGeometry(thick, way.length(), thick)
    out.push([g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, way.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), color])
  }
  /** Down to the bed of the water, whatever the height of the deck here. */
  const pier = (t: number, across: number, long: number, wide: number, color: string) => block(t, across, 0.965 - at(t).length(), 0, long, wide, color)
  const steps = (each: number, least: number) => Math.max(least, Math.round(span / each / (detail.light ? 2 : 1)))
  /** Beams on both sides under the deck. */
  const edges = (color: string, high = 0.003) => { for (const s of [-1, 1]) for (let k = 0, n = steps(0.03, 2); k < n; k++) beam(at(k / n, s * HALF, high - 0.004), at((k + 1) / n, s * HALF, high - 0.004), 0.004, color) }

  if (kind === 'golden' || kind === 'brooklyn') {
    const [color, wire] = kind === 'golden' ? ['#b4553d', '#b4553d'] : ['#a58d74', '#8f979e'], tall = THREE.MathUtils.clamp(span * 0.3, 0.05, 0.085), towers = [0.22, 0.78], wide = HALF + 0.0035
    for (const t of towers) {
      if (kind === 'golden') {
        for (const s of [-1, 1]) { pier(t, s * wide, 0.009, 0.007, color); block(t, s * wide, 0, tall * 0.55, 0.0075, 0.0055, color); block(t, s * wide, tall * 0.55, tall, 0.0058, 0.0045, color) }
        for (const h of [0.56, 0.78, 0.96]) block(t, 0, tall * h - 0.0025, tall * h + 0.0025, 0.005, wide * 2, color)
      } else {
        // Granite, with a gate for the road.
        for (const s of [-1, 1]) { pier(t, s * wide, 0.012, 0.007, color); block(t, s * wide, 0, tall * 0.8, 0.01, 0.0045, color) }
        block(t, 0, tall * 0.62, tall * 0.9, 0.01, wide * 2 + 0.0045, color); block(t, 0, tall * 0.9, tall * 0.95, 0.013, wide * 2 + 0.008, '#8f7a64')
      }
    }
    const [a, b] = towers, hang = (t: number) => (t < a ? tall * 0.94 * (t / a) ** 1.4 : t > b ? tall * 0.94 * ((1 - t) / (1 - b)) ** 1.4 : 0.006 + (tall * 0.94 - 0.006) * (Math.abs(t - 0.5) / (b - 0.5)) ** 2)
    const n = steps(0.018, 10)
    for (const s of [-1, 1]) for (let k = 0; k < n; k++) {
      const t = k / n, next = (k + 1) / n
      beam(at(t, s * wide, hang(t)), at(next, s * wide, hang(next)), 0.0026, wire)
      if (k && hang(t) > 0.01) beam(at(t, s * wide, 0), at(t, s * wide, hang(t)), 0.0013, wire)
    }
    edges(kind === 'golden' ? '#97432f' : '#7c6a57')
  } else if (kind === 'sydney') {
    const steel = '#6f7b86', tall = THREE.MathUtils.clamp(span * 0.3, 0.032, 0.065), n = steps(0.02, 8), wide = HALF + 0.003, arch = (t: number) => tall * Math.sin(Math.PI * t) ** 0.8, low = (t: number) => arch(t) * 0.76 - 0.004
    const t = (k: number) => 0.1 + 0.8 * (k / n), x = (k: number) => k / n
    for (const s of [-1, 1]) for (let k = 0; k < n; k++) {
      beam(at(t(k), s * wide, arch(x(k)) + 0.004), at(t(k + 1), s * wide, arch(x(k + 1)) + 0.004), 0.0036, steel)
      beam(at(t(k), s * wide, low(x(k))), at(t(k + 1), s * wide, low(x(k + 1))), 0.003, steel)
      if (k) { beam(at(t(k), s * wide, 0), at(t(k), s * wide, arch(x(k)) + 0.004), 0.0014, steel); beam(at(t(k), s * wide, low(x(k))), at(t(k + 1), s * wide, arch(x(k + 1)) + 0.004), 0.0012, steel) }
    }
    // Pylons of pale granite at both ends.
    for (const e of [0.08, 0.92]) for (const s of [-1, 1]) { pier(e, s * (wide + 0.002), 0.012, 0.008, '#c9b89a'); block(e, s * (wide + 0.002), 0, 0.026, 0.01, 0.007, '#d6c6a8') }
    edges(steel)
  } else if (kind === 'tower') {
    const stone = '#d2c4a4', blue = '#5f9ec4', wide = HALF + 0.004, tall = 0.05
    for (const t of [0.32, 0.68]) {
      for (const s of [-1, 1]) { pier(t, s * wide, 0.019, 0.01, '#b3a78c'); block(t, s * wide, 0, tall, 0.014, 0.006, stone) }
      block(t, 0, 0.025, tall, 0.013, wide * 2, stone)
      block(t, 0, tall, tall + 0.02, 0.0135, 0.018, '#5f6b78', new THREE.ConeGeometry(0.72, 1, 4).rotateY(Math.PI / 4))
      for (const s of [-1, 1]) for (const l of [-1, 1]) block(t + (l * 0.007) / span, s * (wide + 0.002), tall - 0.004, tall + 0.013, 0.004, 0.004, stone, new THREE.ConeGeometry(0.6, 1, 5))
    }
    for (const s of [-1, 1]) {
      beam(at(0.32, s * 0.006, 0.037), at(0.68, s * 0.006, 0.037), 0.0045, blue)
      for (const [from, to] of [[0.32, 0], [0.68, 1]]) for (let k = 0, n = 5; k < n; k++) { const h = (x: number) => 0.034 * (1 - x) ** 1.8 + 0.003, q = (x: number) => from + (to - from) * x; beam(at(q(k / n), s * wide, h(k / n)), at(q((k + 1) / n), s * wide, h((k + 1) / n)), 0.0028, blue) }
    }
    edges(blue)
  } else if (kind === 'vecchio') {
    // Shops on both sides, hanging over the water, and a gap in the middle.
    const paints = ['#e0b465', '#d99a5b', '#e6c88a', '#cf8a58', '#ecd9a8'], n = Math.max(6, Math.round(span / 0.013))
    for (const s of [-1, 1]) for (let k = 1; k < n - 1; k++) {
      const t = (k + 0.5) / n
      if (Math.abs(t - 0.5) < 0.07) continue
      const high = 0.014 + ((k * 7 + (s > 0 ? 3 : 0)) % 4) * 0.0018, long = (span / n) * 0.96
      block(t, s * (HALF + 0.004), -0.004, high, long, 0.01, paints[(k * 3 + (s > 0 ? 1 : 0)) % paints.length])
      block(t, s * (HALF + 0.004), high, high + 0.0035, long * 1.02, 0.0125, '#b5613f')
    }
    for (const t of [0.03, 0.35, 0.65, 0.97]) pier(t, 0, 0.012, HALF * 2 + 0.008, '#a8916c')
    edges('#a8916c', 0.001)
  } else if (kind === 'rialto') {
    // One arch of white stone, with a roofed arcade that is highest in the middle.
    const stone = '#f0e9da', n = 5
    for (const s of [-1, 1]) {
      for (let k = 0; k < n; k++) { const t = 0.2 + (0.6 * (k + 0.5)) / n, high = 0.011 + 0.006 * (1 - Math.abs(k - 2) / 2); block(t, s * (HALF + 0.001), 0, high, (span * 0.6) / n * 0.8, 0.005, stone); block(t, s * (HALF + 0.001), high, high + 0.0025, (span * 0.6) / n, 0.008, '#c98a62') }
      block(0.5, s * (HALF + 0.001), 0.017, 0.026, 0.011, 0.0065, stone)
    }
    for (const t of [0.04, 0.96]) pier(t, 0, 0.014, HALF * 2 + 0.006, '#d8ceb8')
    edges(stone, 0.001)
  } else {
    const n = steps(0.025, 2)
    for (let k = 1; k < n; k++) for (const s of [-1, 1]) pier(k / n, s * HALF, 0.005, 0.004, '#8a5a34')
    edges('#8a5a34')
  }
  return out
}
