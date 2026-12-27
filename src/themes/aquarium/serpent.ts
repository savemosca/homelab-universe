import * as THREE from 'three'
import { Solid, type P } from './solid.ts'

/** What lives in the grotto. It is as long as the way that it comes out, and measured from the middle of the grotto: to the side, up, and towards its mouth. */
export const JOINTS = 40, SPACE = 0.86, ALL = 34
const DEEP = -4, MOUTH = 11.5, smooth = THREE.MathUtils.smoothstep
/** How far its head has come, at a share `p` of its visit: first a light in the dark, then all of it, and back again. */
export const reach = (p: number) => (8.5 * smooth(p, 0, 0.12) + (ALL - 8.5) * smooth(p, 0.2, 0.52)) * (1 - smooth(p, 0.76, 0.98))
/** It opens its jaws once it is out. */
export const roar = (p: number) => smooth(p, 0.5, 0.56) * (1 - smooth(p, 0.68, 0.76))
/** Where it is after `q` along its way: straight through the mouth, and only then in coils, up into open water. */
export function coil(q: number, t: number): P {
  const free = Math.max(0, q + DEEP - MOUTH), w = 1 - Math.exp(-free / 5)
  return [free * 0.3 + Math.sin(free * 0.34 + t * 0.55) * 2.6 * w, -0.5 + free * 0.4 + Math.sin(free * 0.5 + t * 0.7) * 1.1 * w, Math.min(q + DEEP, MOUTH) + 10 * (1 - Math.exp(-free / 10))]
}
/** Thin at the neck, thick behind it, and a long tail. */
export const girth = (k: number) => { const q = k / JOINTS; return 1.5 * (0.62 + 0.38 * smooth(q, 0, 0.2)) * (1 - 0.82 * smooth(q, 0.3, 1)) }

const one = (make: () => THREE.BufferGeometry) => { let kept: THREE.BufferGeometry | undefined; return () => (kept ??= make()) }
const back = '#23525a', dark = '#173a43', pale = '#a9bfa6', bone = '#efe9d0'
const skin = (r: number, a: number): [string, number] => [a > 0.55 && a < 0.95 ? pale : r % 2 ? back : dark, 0]
const tooth = (s: Solid, x: number, y: number, z: number, h: number) => s.add(new THREE.ConeGeometry(0.07, Math.abs(h), 4).rotateX(h < 0 ? Math.PI : 0).translate(x, y + h / 2, z), [bone, 0])
/** One joint of its body, of radius one, with a fin along the back. */
export const joint = one(() => new Solid().loft([[0.72, 0.72, 0.76], [0.3, 1, 1.02], [-0.3, 1, 1.02], [-0.72, 0.72, 0.76]], skin, undefined, 9).fan([[0, 0.9, 0.55], [0, 1.95, -0.6], [0, 0.9, -0.5]], ['#3f8f86', 0]).build())
export const skull = one(() => {
  const s = new Solid().loft([[2.5, 0.24, 0.12, 0.2], [2, 0.5, 0.26, 0.26], [1, 0.72, 0.42, 0.38], [0.2, 1, 0.66, 0.4], [-0.6, 0.98, 0.8, 0.2], [-1.1, 0.72, 0.7, 0]], skin, undefined, 9)
  for (const x of [-1, 1]) {
    s.add(new THREE.IcosahedronGeometry(1, 1).scale(0.23, 0.27, 0.34).translate(x * 0.7, 0.69, 0.62), ['#10242e', 0])
    s.add(new THREE.IcosahedronGeometry(0.09).scale(0.8, 0.6, 1.3).translate(x * 0.22, 0.38, 2.12), [dark, 0])
    // A ridge over the eye makes it look angry, and spines behind the head make it large.
    s.fan([[x * 0.43, 0.74, 0.98], [x * 1.12, 0.98, 0.2], [x * 0.53, 1.12, -0.3]], [dark, 0])
    for (let i = 0; i < 4; i++) s.fan([[x * 0.55, 0.58 - i * 0.3, -0.3], [x * (1.9 - i * 0.12), 1.35 - i * 0.7, -1.5], [x * 0.42, 0.25 - i * 0.25, -0.7]], [i % 2 ? '#3f8f86' : '#5fb3a1', 0])
    for (let i = 0; i < 6; i++) tooth(s, x * (0.19 + i * 0.072), 0.17, 2.3 - i * 0.32, -0.42 + (i % 2) * 0.14)
  }
  // The stalk of its lamp.
  const stalk: P[] = [[0, 0.73, 0.7], [0, 1.7, 1], [0, 2.2, 1.7], [0, 2.2, 2.5], [0, 1.8, 3.05]]
  for (let i = 1; i < stalk.length; i++) {
    s.link(stalk[i-1], stalk[i], 0.09 - i * 0.01, 0.08 - i * 0.01, back)
  }
  return s.build()
})
/** It turns about its own back end. */
export const jaw = one(() => { const s = new Solid().loft([[2.55, 0.2, 0.08, 0.04], [1.6, 0.5, 0.16], [0.6, 0.72, 0.22], [0, 0.7, 0.3]], (_, a) => [a > 0.5 ? pale : '#6b2f3a', 0], undefined, 8); for (const x of [-1, 1]) for (let i = 0; i < 5; i++) tooth(s, x * (0.14 + i * 0.09), 0.035, 2.4 - i * 0.36, 0.4 - (i % 2) * 0.14); return s.build() })
