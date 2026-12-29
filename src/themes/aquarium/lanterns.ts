import * as THREE from 'three'
import { seeded } from '../../../shared/rules/random.ts'
import { bottom, type Bay } from './bay.ts'
import { Solid, type Coat } from './solid.ts'
import { graves, grounds, lampsBehind, standing } from './solids.ts'
import { LAMPS } from './water.ts'

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d), tube = (a: number, b: number, h: number, n: number) => new THREE.CylinderGeometry(a, b, h, n), c = (hex: string): Coat => [hex, 0]

/** Lanterns on the bottom, where nothing else stands and nobody walks. */
export function lanterns(bay: Bay) {
  const r = seeded(1912), taken = [...grounds(bay), ...graves(bay).map((g) => ({ ...g, r: 0.8 }))], { walk } = standing(bay), out: { x: number; y: number; z: number }[] = []
  for (let n = 0; n < 900 && out.length < LAMPS; n++) {
    // One in each strip, so that they are spread over the whole width.
    const x = ((out.length + r()) / LAMPS - 0.5) * 2 * (bay.half.x + 6), z = -9 + r() * 33
    if (taken.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 1) || (Math.abs(x - walk.x) < walk.rx + 1.5 && Math.abs(z - walk.z) < walk.rz + 1.6)) continue
    out.push({ x, y: bottom(x, z, bay.wreck), z })
  }
  return out
}
/** Those behind the eye, by which one finds what lies there. */
export const lanternsBehind = (bay: Bay) => lampsBehind(bay).map(({ x, z }) => ({ x, y: bottom(x, z, bay.wreck), z }))
export function buildLanterns(at: ReturnType<typeof lanterns>) {
  const posts = new Solid(), panes = new Solid(), iron = c('#3f4a4c')
  for (const { x, y, z } of at) {
    posts.add(tube(0.07, 0.12, 2.4, 6).translate(x, y + 1.1, z), iron).add(box(0.62, 0.1, 0.62).translate(x, y + 2.3, z), iron).add(tube(0.05, 0.44, 0.32, 4).rotateY(Math.PI / 4).translate(x, y + 3.06, z), iron)
    panes.add(box(0.4, 0.56, 0.4).translate(x, y + 2.63, z), c('#ffffff'))
  }
  return { posts: posts.build(), panes: panes.build() }
}
