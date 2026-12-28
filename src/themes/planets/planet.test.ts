import { expect, it } from 'vitest'
import * as THREE from 'three'
import { demo } from '../../../server/demo.ts'
import { arrange, type Board } from '../../../shared/rules/arrange.ts'
import { elders } from '../../../shared/rules/landmarks.ts'
import { layoutBoards, Settled } from '../../core/layout.ts'
import { bridge, bridgeFor, type Bridge } from './bridges.ts'
import { monument, type Monument } from './monuments.ts'
import { buildPlanet, chart, claimsOf, dye, people, survey, type Land, type Road } from './planet.ts'
import { grid, route } from './territory.ts'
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

it('goes round the water, unless that is too far', () => {
  const { middle } = grid(), from = new THREE.Vector3(1, 0, 0.35).normalize(), to = new THREE.Vector3(1, 0, -0.35).normalize()
  // A strip of water between the two, open to the north; then one all around the planet.
  const lake = (f: number) => Math.abs(middle[f].z) < 0.08 && middle[f].y < 0.2 && middle[f].x > 0, river = (f: number) => Math.abs(middle[f].z) < 0.08
  const over = (wet: (f: number) => boolean) => route(from, to, (f) => (wet(f) ? 5 : 1)).filter(wet).length
  expect(over(() => false)).toBe(0)
  expect(over(lake)).toBe(0)
  expect(over(river)).toBeGreaterThan(0)
})

it('keeps every road above the ground and the water, on every world', () => {
  const { middle } = grid(), at = [[1, 0.1, 0], [0.2, 0.3, 1], [-1, -0.2, 0.3], [0.1, -0.8, -0.6]].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize())
  const land = { countries: at.map((a, i) => ({ key: String(i), color: '#fff', share: 0.01, at: a })), owner: middle.map(() => -1) } as unknown as Land
  for (const world of Object.values(worlds)) {
    const roads = buildPlanet({ id: 'b', name: 'b', kind: 'node', tiles: [] } as unknown as Board, land, world, false, [[0, 1], [1, 2], [2, 3], [0, 3]]).userData.roads as Road[]
    expect(roads).toHaveLength(4)
    for (const r of roads) expect(Math.min(...r.points.map((x) => x.length()))).toBeGreaterThan(1.01)
  }
})

it('builds every bridge around the road, from bank to bank, and leaves the way free', () => {
  expect(new Set([0.05, 0.1, 0.3].flatMap((span) => Array.from({ length: 12 }, (_, seed) => bridgeFor(span, seed)))).size).toBe(7)
  const stand: Bridge[] = []
  expect(new Set([1, 1, 1].map((seed) => bridgeFor(0.3, seed, stand))).size).toBe(3)
  for (const [kind, span] of [['wood', 0.06], ['rialto', 0.06], ['vecchio', 0.12], ['tower', 0.12], ['sydney', 0.2], ['brooklyn', 0.3], ['golden', 0.3]] as [Bridge, number][]) {
    const line = Array.from({ length: 9 }, (_, k) => new THREE.Vector3(Math.sin((k / 8 - 0.5) * span), Math.cos((k / 8 - 0.5) * span), 0).multiplyScalar(1.02)), parts = bridge(kind, line)
    expect(parts.length).toBeGreaterThan(3)
    const v = new THREE.Vector3()
    for (const [g] of parts) {
      // Every face looks outwards: a mirrored block would be seen from inside.
      const q = g.index ? g.toNonIndexed().getAttribute('position') : g.getAttribute('position'), [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3())
      let volume = 0
      const o = new THREE.Vector3().fromBufferAttribute(q, 0)
      for (let k = 0; k < q.count; k += 3) { a.fromBufferAttribute(q, k).sub(o); b.fromBufferAttribute(q, k + 1).sub(o); c.fromBufferAttribute(q, k + 2).sub(o); volume += a.dot(b.cross(c)) }
      expect(volume).toBeGreaterThan(0)
      const p = g.getAttribute('position'), across: number[] = [], high: number[] = []
      for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); across.push(v.z); high.push(Math.hypot(v.x, v.y) - 1.02) }
      expect([...across, ...high].every(Number.isFinite)).toBe(true)
      expect(Math.max(...high)).toBeLessThan(0.1)
      // Carts are 0.02 high and keep to the middle.
      const inTheWay = Math.min(...across) < 0.004 && Math.max(...across) > -0.004 && Math.min(...high) < 0.022 && Math.max(...high) > 0.003
      expect([kind, inTheWay]).toEqual([kind, false])
    }
  }
})

it('has a monument for every world, all different, on the ground and light to draw', () => {
  const kinds = Object.values(worlds).flatMap((w) => w.monuments ?? [])
  expect(new Set(kinds).size).toBe(12)
  for (const w of Object.values(worlds)) expect(new Set(w.monuments).size).toBe(w.monuments?.length ?? 0)
  expect(new Set(Object.values(worlds).flatMap((w) => w.monuments?.[0] ?? [])).size).toBe(12)
  for (const kind of kinds as Monument[]) {
    const all = monument(kind).map(([g]) => { g.computeBoundingBox(); return g })
    expect([kind, Math.min(...all.map((g) => g.boundingBox!.min.y)) > -0.08, Math.max(...all.map((g) => g.boundingBox!.max.y)) < 1.3]).toEqual([kind, true, true])
    expect(all.reduce((n, g) => n + (g.getIndex()?.count ?? g.getAttribute('position').count), 0)).toBeLessThan(4500)
  }
})

it('gives every one of the oldest apps its monument, on dry land', () => {
  const view = arrange(demo()), layout = layoutBoards(view, new Settled()), all = worldsFor(view.boards)
  let count = 0
  for (const b of view.boards.filter((x) => x.kind === 'node')) {
    const built = (buildPlanet(b, survey(b, layout, false), all.get(b.id)!, false).userData.stood as { kind: string; low: number }[]).filter((x) => x.kind === 'monument')
    expect([b.name, built.length, built.every((x) => x.low > 0.99)]).toEqual([b.name, elders(b.tiles).length, true])
    count += built.length
  }
  expect(count).toBeGreaterThan(5)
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

it('gives ground to apps whose memory nobody knows', () => {
  const u = demo(), still = u.systems.map((x) => ({ ...x, bodies: x.bodies.map((b) => ({ ...b, memoryBytes: undefined, moons: b.moons.map((m) => ({ ...m, memoryBytes: undefined })) })) }))
  const view = arrange({ ...u, systems: still }), layout = layoutBoards({ ...view, boards: view.boards.map((b) => ({ ...b, used: 0, overhead: 0 })) }, new Settled())
  for (const b of view.boards.filter((x) => x.capacity && x.tiles.length)) {
    const land = survey(b, layout, false)
    expect(land.countries.length).toBeGreaterThanOrEqual(b.tiles.length)
    expect(land.countries.every((c) => c.share > 0)).toBe(true)
  }
})

it('gives new colours to a planet that stands, the same as if it were built with them', () => {
  const u = demo(), one = arrange(u), two = arrange(u, undefined, 'data'), same = new Settled()
  let changed = 0
  for (const b of one.boards.filter((x) => x.tiles.length)) {
    const other = two.boards.find((x) => x.id === b.id)!, dead = b.machine?.status === 'down', world = dead ? worlds.dead : worldsFor(one.boards).get(b.id)!
    const before = survey(b, layoutBoards(one, same), dead), after = survey(other, layoutBoards(two, same), dead)
    // Nobody moves.
    expect(after.id).toBe(before.id)
    const g = buildPlanet(b, before, world, dead), fresh = buildPlanet(other, after, world, dead), old = g.userData.base as Float32Array
    dye(g, after.countries)
    expect(g.userData.base).toEqual(fresh.userData.base)
    if ((g.userData.base as Float32Array).some((x, i) => x !== old[i])) changed++
  }
  expect(changed).toBeGreaterThan(3)
})

it('shares out ground once for the same claims, and shows apps as they are now on ground of before', () => {
  const view = arrange(demo()), layout = layoutBoards(view, new Settled(), 1.4), board = view.boards.find((b) => b.kind === 'node' && b.tiles.length > 2)!
  const ground = chart(claimsOf(board, layout)), ill = { ...board, tiles: board.tiles.map((t, i) => (i ? t : { ...t, body: { ...t.body, status: 'down' as const } })) }
  expect(chart(claimsOf(ill, layout))).toBe(ground)
  const land = people(ground, ill, layout, false), at = (key: string) => land.countries.find((c) => c.key === key)!
  expect(land.owner).toBe(ground.owner)
  expect(at(board.tiles[0].key).color).toBe('#8a2015')
  // Somebody who has left leaves plain ground until it is shared out again.
  const gone = people(ground, { ...board, tiles: board.tiles.slice(1) }, layout, false)
  expect(gone.countries).toHaveLength(ground.countries.length)
  expect(gone.countries.find((c) => c.key === board.tiles[0].key)!.tile).toBeUndefined()
})
