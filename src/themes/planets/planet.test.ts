import { expect, it } from 'vitest'
import * as THREE from 'three'
import type { Board } from '../../../shared/rules/arrange.ts'
import { buildPlanet, type Land } from './planet.ts'
import { grid } from './territory.ts'
import { afloat, airborne, worlds, worldsFor } from './worlds.ts'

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

it('puts nothing on water or gas that needs ground', () => {
  const { middle } = grid(), pole = new THREE.Vector3(0, 1, 0), at = middle.reduce((a, b) => (b.dot(pole) > a.dot(pole) ? b : a))
  // One app holds the north; the rest is free.
  const land = { countries: [{ key: 'a', color: '#fc4', share: 0.3, at, tile: { key: 'a', pods: [], color: '#fc4', body: { id: 'n/a', name: 'a', systemId: 's', status: 'healthy', moons: [], volumes: [], schedules: [], facts: [], url: 'https://a.example' } } }], owner: Int16Array.from(middle, (m) => (m.y > 0.4 ? 0 : -1)) } as unknown as Land
  for (const [name, world] of Object.entries(worlds)) for (const id of ['b', 'c', 'd']) {
    const stood = buildPlanet({ id, name: id, kind: 'node', tiles: [] } as unknown as Board, land, world, name === 'dead').userData.stood as { kind: string; low: number; owned: boolean }[]
    for (const s of stood) if (!afloat.has(s.kind) && !airborne.has(s.kind)) expect([name, s.kind, world.sea ? s.low > 1 : true, world.gaseous ? s.owned : true]).toEqual([name, s.kind, true, true])
    if (name !== 'dead') expect(stood.length).toBeGreaterThan(5)
  }
})
