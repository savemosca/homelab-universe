import * as THREE from 'three'
import { expect, it } from 'vitest'
import { shapeOf } from './animals.ts'
import { coarse, pieces } from './pieces.ts'

const area = (g: THREE.BufferGeometry) => { const p = g.getAttribute('position'), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let sum = 0; for (let i = 0; i < p.count; i += 3) sum += b.fromBufferAttribute(p, i + 1).sub(a.fromBufferAttribute(p, i)).cross(c.fromBufferAttribute(p, i + 2).sub(a)).length() / 2; return sum }
const coloured = (g: THREE.BufferGeometry) => { const flat = g.toNonIndexed(); return flat.setAttribute('color', new THREE.BufferAttribute(new Float32Array(flat.getAttribute('position').count * 3), 3)) }

it('loses no face of what it cuts into pieces', () => {
  const whole = coloured(new THREE.PlaneGeometry(80, 20, 40, 10).rotateX(-Math.PI / 2)), cut = pieces(whole)
  expect(cut.length).toBeGreaterThan(2)
  expect(cut.reduce((n, g) => n + g.getAttribute('position').count, 0)).toBe(whole.getAttribute('position').count)
  expect(cut.reduce((n, g) => n + area(g), 0)).toBeCloseTo(1600, 1)
})

it('knows for every corner a ball that holds its whole face', () => {
  for (const g of pieces(coloured(new THREE.TorusKnotGeometry(9, 2, 40, 6)))) {
    const p = g.getAttribute('position'), m = g.getAttribute('mid')
    for (let i = 0; i < p.count; i++) expect(Math.hypot(p.getX(i) - m.getX(i), p.getY(i) - m.getY(i), p.getZ(i) - m.getZ(i))).toBeLessThanOrEqual(m.getW(i) + 1e-3)
  }
})

it('leaves the narwhal its tusk and the swordfish its bill', () => {
  for (const species of ['narwhal', 'sword'] as const) {
    const front = (g: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute).max.z, fine = shapeOf(species)
    expect(front(coarse(fine)) / front(fine)).toBeGreaterThan(0.95)
  }
})

it('makes an animal lighter, and about as large', () => {
  for (const species of ['puffer', 'jelly'] as const) {
    const fine = shapeOf(species), light = coarse(fine), size = (g: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute).getSize(new THREE.Vector3()).length()
    expect(light.getAttribute('position').count).toBeLessThan(fine.getAttribute('position').count * 0.75)
    expect(size(light) / size(fine)).toBeGreaterThan(0.85)
    expect(Object.keys(light.attributes).sort()).toEqual(Object.keys(fine.attributes).sort())
  }
})

it('leaves the manta as thick as it is', () => {
  const thick = (g: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute).getSize(new THREE.Vector3()).y, fine = shapeOf('manta')
  expect(thick(coarse(fine)) / thick(fine)).toBeGreaterThan(0.75)
})
