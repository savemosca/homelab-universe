import * as THREE from 'three'
import { coat, Solid, type P, type Sway } from './solid.ts'

/** Animals of the tank that are no fish, and are no app either. Nose at +z, about one long. */
const one = (make: () => THREE.BufferGeometry) => { let kept: THREE.BufferGeometry | undefined; return () => (kept ??= make()) }
const rock = (r: number, n = 0) => new THREE.IcosahedronGeometry(r, n), tube = (a: number, b: number, h: number, n = 5) => new THREE.CylinderGeometry(a, b, h, n)
/** Mammals beat their tail up and down. */
const beat: Sway = ([, , z]) => [0, z < 0.1 ? 0.3 * (0.1 - z) ** 2 : 0, 0]

export const dolphin = one(() => new Solid()
  .loft([[0.52, 0.02, 0.016, -0.02], [0.42, 0.035, 0.028, -0.015], [0.38, 0.075, 0.075, 0.01], [0.24, 0.115, 0.125, 0.01], [0.04, 0.125, 0.135], [-0.18, 0.085, 0.095], [-0.36, 0.036, 0.046], [-0.46, 0.014, 0.018]], coat(), beat, 10)
  .fan([[0, 0.1, 0.08], [0, 0.21, 0.005], [0, 0.26, -0.1], [0, 0.18, -0.061], [0, 0.09, -0.12]], ['#a9a9a9', 1], beat)
  .pair([[0.075, -0.05, 0.22], [0.19, -0.11, 0.15], [0.26, -0.15, 0.025], [0.15, -0.1, 0.085], [0.075, -0.065, 0.1]], ['#a9a9a9', 1], beat)
  .pair([[0, 0, -0.40], [0.13, 0, -0.45], [0.21, 0, -0.56], [0.1, 0, -0.515], [0.045, 0, -0.53], [0, 0, -0.5]], ['#a9a9a9', 1], beat)
  .eyes(0.087, 0.022, 0.33, 0.021).build())

export const squid = one(() => {
  const s = new Solid(), skin = (r: number): [string, number] => [r % 2 ? '#ffd9d0' : '#ffb3a3', 1]
  const drag: Sway = ([, , z]) => {
    const bend = Math.max(0, -0.14 - z) ** 2
    return [0.1 * bend, 0.16 * bend, 0]
  }
  s.loft([[0.55, 0.01, 0.01], [0.42, 0.07, 0.06], [0.2, 0.1, 0.09], [0, 0.085, 0.08], [-0.06, 0.06, 0.06], [-0.14, 0.075, 0.07]], skin)
    .pair([[0, 0, 0.54], [0.16, 0, 0.46], [0.24, 0, 0.36], [0.17, 0, 0.3], [0.07, 0, 0.26]], ['#ff9c8a', 1])
    .eyes(0.07, 0.02, -0.1, 0.034)
  // Eight arms and two longer feeding tentacles. Shared rings stay joined throughout the stroke.
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5, long = i % 5 === 0
    const widths = long ? [0.014, 0.011, 0.009, 0.017, 0.004] : [0.014, 0.013, 0.01, 0.007, 0.002]
    const rings = widths.map((w, k) => {
      const r = 0.046 + k * (long ? 0.024 : 0.017), z = -0.13 - k * (long ? 0.18 : 0.105)
      const x = r * Math.cos(a), y = r * Math.sin(a)
      return [[x+w,y,z], [x,y+w,z], [x-w,y,z], [x,y-w,z]] as P[]
    })
    for (let k = 1; k < rings.length; k++) {
      const prev = rings[k-1], next = rings[k]
      for (let j = 0; j < 4; j++) {
        const n = (j+1)%4
        s.fan([prev[j], next[j], next[n], prev[n]], skin(k), drag)
      }
    }
    s.fan(rings[4].reverse(), skin(4), drag)
  }
  return s.build()
})

export const crab = one(() => {
  const s = new Solid().add(rock(0.3, 1).scale(1.25, 0.5, 0.9).translate(0, 0.24, 0), ['#e2643c', 0])
    .add(rock(0.2, 1).scale(1.3, 0.35, 0.8).translate(0, 0.14, 0.03), ['#f3b08c', 0])
    .eyes(0.09, 0.44, 0.2, 0.05)
  for (const x of [-1, 1]) {
    s.link([x*0.08, 0.29, 0.16], [x*0.09, 0.44, 0.2], 0.036, 0.025, '#c9502c')
    s.link([x*0.22, 0.22, 0.12], [x*0.58, 0.36, 0.34], 0.055, 0.044, '#c9502c')
    s.add(rock(0.14).scale(0.9, 0.7, 1.4).translate(x*0.58, 0.36, 0.36), ['#ff7a4c', 0])
    for (const side of [-1, 1]) {
      // Black at the tips, as if dipped in ink.
      s.link([x*0.58, 0.36+side*0.036, 0.44], [x*0.548, 0.36+side*0.055, 0.54], 0.047, 0.029, '#ff9261').link([x*0.548, 0.36+side*0.055, 0.54], [x*0.51, 0.36+side*0.066, 0.65], 0.029, 0.006, '#3a2826')
    }
    for (let i = 0; i < 4; i++) {
      const z = 0.095 - i*0.089, knee: P = [x*(0.47-0.012*i), 0.24, z*1.6]
      s.link([x*0.21, 0.19, z*0.8], knee, 0.034, 0.027, '#c9502c')
      s.link(knee, [x*(0.59-0.02*i), 0, z*2], 0.032, 0.009, '#ec7243')
    }
  }
  return s.build()
})

export const urchin = one(() => { const s = new Solid().add(rock(0.2, 1), ['#4a2f6e', 0]), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(); for (let i = 0; i < 42; i++) { const y = 1 - (i / 41) * 1.5, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4, d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).normalize(); s.add(new THREE.ConeGeometry(0.02, 0.32, 3).translate(0, 0.3, 0).applyQuaternion(q.setFromUnitVectors(up, d)), [i % 3 ? '#7a55b0' : '#a07ae0', 0]) } return s.build() })

/** The foot and the crown apart, as the crown opens and closes. */
export const anemone = { foot: one(() => new Solid().add(tube(0.22, 0.3, 0.42, 9).translate(0, 0.21, 0), ['#b8566e', 0]).add(tube(0.27, 0.22, 0.08, 9).translate(0, 0.44, 0), ['#d97a8e', 0]).build()),
  crown: one(() => { const s = new Solid(); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.08 + (i / 26) * 0.17; s.add(tube(0.012, 0.03, 0.4, 4).translate(0, 0.2, 0).rotateZ(-r * 3.2).rotateY(a).translate(Math.cos(a) * r, 0, -Math.sin(a) * r), ['#ffffff', 1]).add(rock(0.032).translate(0, 0.41, 0).rotateZ(-r * 3.2).rotateY(a).translate(Math.cos(a) * r, 0, -Math.sin(a) * r), ['#ffffff', 0]) } return s.build() }) }

export const morayHead = one(() => {
  const s = new Solid(), skin = (r: number, a: number): [string, number] => [a > 0.58 && a < 0.92 ? '#d9b765' : (r * 5 + Math.floor(a * 10) * 3) % 7 < 2 ? '#6b4a22' : r % 2 ? '#b08a30' : '#9c7827', 0]
  // A blunt snout, a high brow and a heavy throat; the mouth a little open, as it has to pump water through it.
  s.loft([[0.55, 0.05, 0.035, 0.08], [0.5, 0.095, 0.075, 0.095], [0.36, 0.13, 0.115, 0.115], [0.18, 0.165, 0.165, 0.135], [-0.02, 0.2, 0.22, 0.11], [-0.24, 0.235, 0.265, 0.05], [-0.5, 0.22, 0.24]], skin).loft([[0.51, 0.045, 0.025, -0.075], [0.42, 0.095, 0.04, -0.085], [0.2, 0.14, 0.07, -0.1], [-0.05, 0.18, 0.12, -0.1], [-0.3, 0.2, 0.14, -0.08]], () => ['#c79f45', 0])
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) { const z = 0.49 - i * 0.062, x = side * (0.055 + i * 0.012); s.link([x, 0.035, z], [x, -0.03, z - 0.018], 0.013, 0.001, '#fff3ce'); if (i < 4) s.link([x, -0.07, z - 0.03], [x, -0.015, z - 0.045], 0.011, 0.001, '#fff3ce') }
    // The two short tubes it smells with, and the hole of its gills.
    s.link([side * 0.05, 0.13, 0.5], [side * 0.062, 0.19, 0.55], 0.014, 0.01, '#e2c069'); s.add(rock(0.045).scale(0.3, 1, 0.9).translate(side * 0.226, 0.02, -0.26), ['#2c1c0e', 0])
  }
  // The fin that runs along its back begins right behind the head.
  s.pair([[0.004, 0.32, -0.04], [0.004, 0.43, -0.2], [0.004, 0.42, -0.36], [0.004, 0.34, -0.5], [0.004, 0.22, -0.5], [0.004, 0.28, -0.24]], ['#83621f', 0])
  return s.eyes(0.118, 0.2, 0.36, 0.042).build()
})

/** Lanternfish keep a row of photophores along each flank. One mesh for the entire school. */
export const lanternfish = one(() => {
  const light: [string, number] = ['#7afff4', 0]
  // Colour the flank faces directly so the stripe stays flush at grazing angles.
  const sides = 14
  const s = new Solid().loft([[0.55, 0.02, 0.025], [0.39, 0.12, 0.15], [0.15, 0.135, 0.18],
    [-0.16, 0.09, 0.11], [-0.42, 0.02, 0.035]], (ring, a) => {
    if (ring > 0 && (a === 6 / sides || a === 13 / sides)) return light
    return [a > 0.5 ? '#227894' : '#102847', 0]
  }, undefined, sides)
  s.fan([[0, 0, -0.37], [0, 0.16, -0.62], [0, 0, -0.56], [0, -0.16, -0.62]], ['#369cd6', 0])
    .fan([[0, 0.13, 0.19], [0, 0.28, -0.06], [0, 0.07, -0.18]], ['#337cc0', 0])
  for (const side of [-1, 1]) {
    s.add(rock(0.038).translate(side * 0.108, 0.045, 0.39), light)
    for (let i = 0; i < 5; i++) s.add(rock(0.022).translate(side * (0.117 - i * 0.012), -0.08 + i * 0.008, 0.22 - i * 0.105), light)
  }
  return s.build()
})
