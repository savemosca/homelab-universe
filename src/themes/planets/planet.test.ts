import { expect, it } from 'vitest'
import * as THREE from 'three'
import type { Board } from '../../core/arrange.ts'
import { buildPlanet, type Land } from './planet.ts'
import { grid } from './territory.ts'
import { worldsFor } from './worlds.ts'

it('lays a road that is seen from above', () => {
  const { middle } = grid(), at = [new THREE.Vector3(1, 0.1, 0).normalize(), new THREE.Vector3(0.6, 0.2, 0.7).normalize()]
  const board = { id: 'b', name: 'b', kind: 'node', tiles: [] } as unknown as Board, world = worldsFor([board]).get('b')!
  const land = { countries: at.map((a, i) => ({ key: String(i), color: '#fff', share: 0.01, at: a })), owner: middle.map(() => -1) } as unknown as Land
  const count = (roads: [number, number][]) => buildPlanet(board, land, world, false, roads).getAttribute('position').count
  const without = count([]), g = buildPlanet(board, land, world, false, [[0, 1]]), p = g.getAttribute('position')
  expect(count([[0, 1]])).toBeGreaterThan(without)
  const start = middle.length * 3, [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, start + k))
  expect(b.clone().sub(a).cross(c.clone().sub(a)).dot(a)).toBeGreaterThan(0)
})
