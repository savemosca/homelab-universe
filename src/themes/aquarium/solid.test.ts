import { expect, it } from 'vitest'
import { layoutBay } from './bay.ts'
import { buildRocks } from './props.ts'
import { lanternfish, morayHead, squid } from './creatures.ts'
import { skull, jaw, joint } from './serpent.ts'
import { Solid, coat } from './solid.ts'

it('closes both ends of a fish with outward normals', () => {
  const mesh = new Solid().loft([[1, 0.3, 0.2], [-1, 0.3, 0.2]], coat()).build()
  const { position, normal } = mesh.attributes
  const caps = new Set<number>()
  for (let i = 0; i < position.count; i += 3) {
    const z = position.getZ(i)
    if (position.getZ(i + 1) !== z || position.getZ(i + 2) !== z) continue
    caps.add(z)
    expect(normal.getZ(i)).toBe(z)
  }
  expect(caps.size).toBe(2)
})

it('keeps the grotto tip and its residents free of collapsed triangles', () => {
  const { hill, den } = buildRocks(layoutBay([], true, 1.6))
  for (const mesh of [hill, den, skull(), jaw(), joint(), morayHead(), squid(), lanternfish()]) {
    const { normal, position, color } = mesh.attributes
    expect(position.count).toBeGreaterThan(0)
    expect(color.count).toEqual(position.count)
    const valid = normal.array.every((_, i, a) => i % 3 !== 0 || Math.hypot(a[i], a[i + 1], a[i + 2]) > 0.99)
    expect(valid).toBe(true)
  }
})
