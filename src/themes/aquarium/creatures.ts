import * as THREE from 'three'
import { coat, Solid, type P, type Sway } from './solid.ts'

/** Animals of the tank that are no fish, and are no app either. Nose at +z, about one long. */
const one = (make: () => THREE.BufferGeometry) => { let kept: THREE.BufferGeometry | undefined; return () => (kept ??= make()) }
const rock = (r: number, n = 0) => new THREE.IcosahedronGeometry(r, n), tube = (a: number, b: number, h: number, n = 5) => new THREE.CylinderGeometry(a, b, h, n)
/** Mammals beat their tail up and down. */
const beat: Sway = ([, , z]) => [0, z < 0.1 ? 0.3 * (0.1 - z) ** 2 : 0, 0]

export const dolphin = one(() => new Solid()
  .loft([[0.52, 0.02, 0.016, -0.02], [0.42, 0.035, 0.028, -0.015], [0.38, 0.075, 0.075, 0.01], [0.24, 0.115, 0.125, 0.01], [0.04, 0.125, 0.135], [-0.18, 0.085, 0.095], [-0.36, 0.036, 0.046], [-0.46, 0.014, 0.018]], coat(), beat, 10)
  .fan([[0, 0.12, 0.08], [0, 0.27, -0.09], [0, 0.11, -0.08]], ['#a9a9a9', 1]).pair([[0.09, -0.05, 0.2], [0.26, -0.15, 0.06], [0.09, -0.08, 0.1]], ['#a9a9a9', 1])
  .pair([[0, 0, -0.42], [0.2, 0, -0.58], [0.03, 0, -0.5]], ['#a9a9a9', 1], beat).eyes(0.085, 0.015, 0.33, 0.016).build())

export const squid = one(() => { const s = new Solid(), drag: Sway = ([, , z]) => (z < -0.05 ? [0.1 * (z + 0.05) ** 2, 0.16 * (z + 0.05) ** 2, 0] : [0, 0, 0]), skin = (r: number): [string, number] => [r % 2 ? '#ffd9d0' : '#ffb3a3', 1]
  s.loft([[0.55, 0.01, 0.01], [0.42, 0.07, 0.06], [0.2, 0.1, 0.09], [0, 0.085, 0.08], [-0.06, 0.06, 0.06], [-0.14, 0.075, 0.07]], skin).pair([[0.03, 0, 0.55], [0.24, 0, 0.36], [0.07, 0, 0.26]], ['#ff9c8a', 1]).eyes(0.07, 0.02, -0.1, 0.034)
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, x = Math.cos(a) * 0.045, y = Math.sin(a) * 0.045, long = i % 4 ? 0.42 : 0.72; let at: P = [x, y, -0.14]; for (let k = 1; k <= 4; k++) { const to: P = [x * (1 + k * 0.35), y * (1 + k * 0.35), -0.14 - (long * k) / 4], w = 0.018 * (1 - k / 5); s.fan([[at[0] - w, at[1], at[2]], [at[0] + w, at[1], at[2]], [to[0] + w * 0.7, to[1], to[2]], [to[0] - w * 0.7, to[1], to[2]]], skin(k), drag); at = to } }
  return s.build() })

export const crab = one(() => { const s = new Solid().add(rock(0.3, 1).scale(1.25, 0.5, 0.9).translate(0, 0.24, 0), ['#e2643c', 0]).add(rock(0.2, 1).scale(1.3, 0.35, 0.8).translate(0, 0.14, 0.03), ['#f3b08c', 0]).eyes(0.09, 0.44, 0.2, 0.05)
  for (const x of [-1, 1]) { s.add(tube(0.045, 0.05, 0.3).rotateZ(x * 1.1).translate(x * 0.46, 0.28, 0.2), ['#c9502c', 0]).add(rock(0.14).scale(0.9, 0.7, 1.4).translate(x * 0.6, 0.36, 0.36), ['#ff7a4c', 0]).add(new THREE.ConeGeometry(0.05, 0.22, 4).rotateX(1.4).translate(x * 0.54, 0.4, 0.56), ['#ff7a4c', 0]); for (let i = 0; i < 3; i++) s.add(tube(0.025, 0.035, 0.42).rotateZ(x * 0.75).translate(x * (0.44 + i * 0.02), 0.14, 0.02 - i * 0.14), ['#c9502c', 0]) }
  return s.build() })

export const urchin = one(() => { const s = new Solid().add(rock(0.2, 1), ['#4a2f6e', 0]), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(); for (let i = 0; i < 42; i++) { const y = 1 - (i / 41) * 1.5, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4, d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).normalize(); s.add(new THREE.ConeGeometry(0.02, 0.32, 3).translate(0, 0.3, 0).applyQuaternion(q.setFromUnitVectors(up, d)), [i % 3 ? '#7a55b0' : '#a07ae0', 0]) } return s.build() })

/** The foot and the crown apart, as the crown opens and closes. */
export const anemone = { foot: one(() => new Solid().add(tube(0.22, 0.3, 0.42, 9).translate(0, 0.21, 0), ['#b8566e', 0]).add(tube(0.27, 0.22, 0.08, 9).translate(0, 0.44, 0), ['#d97a8e', 0]).build()),
  crown: one(() => { const s = new Solid(); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.08 + (i / 26) * 0.17; s.add(tube(0.012, 0.03, 0.4, 4).translate(0, 0.2, 0).rotateZ(-r * 3.2).rotateY(a).translate(Math.cos(a) * r, 0, -Math.sin(a) * r), ['#ffffff', 1]).add(rock(0.032).translate(0, 0.41, 0).rotateZ(-r * 3.2).rotateY(a).translate(Math.cos(a) * r, 0, -Math.sin(a) * r), ['#ffffff', 0]) } return s.build() }) }

export const morayHead = one(() => new Solid().loft([[0.62, 0.05, 0.03, 0.1], [0.45, 0.13, 0.09, 0.1], [0.15, 0.2, 0.15, 0.1], [-0.2, 0.24, 0.24, 0.03], [-0.5, 0.22, 0.24]], (r, a) => [a > 0.55 && a < 0.95 ? '#e2c069' : r % 2 ? '#b8902f' : '#94701f', 0]).loft([[0.55, 0.05, 0.02, -0.12], [0.3, 0.12, 0.05, -0.13], [-0.1, 0.18, 0.08, -0.08]], () => ['#d3ad4e', 0]).eyes(0.15, 0.17, 0.26, 0.055).build())
