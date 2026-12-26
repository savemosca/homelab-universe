import { describe, expect, it } from 'vitest'
import type { Body, Link, Moon, Universe } from '../../shared/universe.ts'
import { arrange } from './arrange.ts'
import { impactOf } from './impact.ts'
import { groundAspect, layoutBoards, ROAD, Settled, streets, treemap, type Rect } from './layout.ts'
import { layoutSpace, TILT } from './space.ts'

const GB = 1024 ** 3
const body = (id: string, kind: Body['kind'], extra: Partial<Body> = {}): Body => ({
  id, systemId: 's', kind, name: id, status: 'healthy', restarts: 0, moons: [], volumes: [], schedules: [], facts: [], ...extra,
})
const on = (gb: number, ...nodes: string[]): Moon[] => nodes.map((n, i) => ({ id: `${n}${i}`, name: n, status: 'healthy', nodeId: n, restarts: 0, memoryBytes: gb * GB }))
const worker = (id: string, used: number) => body(id, 'node', { memoryBytes: used * GB, memoryCapacityBytes: 8 * GB, memoryRatio: used / 8 })
const links: Link[] = [
  ...['w1', 'w2', 'files'].map((from) => ({ from, to: 'host', kind: 'runs-on' as const })),
  { from: 'films', to: 'files', kind: 'depends-on', label: 'Storage' },
]
const make = (freeOnW2: number): Universe => ({
  title: '', mode: 'demo', generatedAt: '', sources: [], links,
  systems: [{ id: 's', name: '', tagline: '', color: '#fff', bodies: [
    worker('w1', 6), worker('w2', 8 - freeOnW2), body('host', 'device'), body('files', 'vm'), body('nas', 'device'),
    body('big', 'app', { moons: on(3, 'w1') }), body('small', 'app', { moons: on(0.5, 'w1') }), body('pair', 'app', { moons: on(0.2, 'w1', 'w2') }),
    body('films', 'app', { moons: on(1, 'w2') }), body('agent', 'app', { perNode: true, moons: on(0.1, 'w1', 'w2') }), body('off', 'app', { status: 'dormant' }),
  ] }],
})
const overlap = (a: Rect, b: Rect) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 1e-6 && Math.abs(a.z - b.z) < (a.d + b.d) / 2 - 1e-6
const boardOf = (u: Universe, id: string, source?: string) => arrange(u, source ? impactOf(u, source) : undefined).boards.find((b) => b.id === id)
const apps = (u: Universe, id: string, source?: string) => boardOf(u, id, source)?.tiles.map((t) => t.body.id).sort()

describe('losing a worker', () => {
  it('moves its apps to the free space of the others', () => {
    expect(apps(make(6), 'w2', 'w1')).toEqual(['big', 'films', 'pair', 'pair', 'small'])
    expect(apps(make(6), 'w1', 'w1')).toEqual([])
    expect(boardOf(make(6), 'stranded', 'w1')).toBeUndefined()
  })
  it('uses only the bare space, and shifts nothing else', () => {
    const settled = new Settled(), before = layoutBoards(arrange(make(6)), settled)
    const after = layoutBoards(arrange(make(6), impactOf(make(6), 'w1')), settled)
    expect(after.tiles.get('films#0')).toEqual(before.tiles.get('films#0'))
    const bare = before.free.get('w2')!
    const big = after.tiles.get('big#0')!
    expect(big.board).toBe('w2')
    expect(big.x - big.w / 2).toBeGreaterThanOrEqual(bare.x - bare.w / 2 - 1e-6)
    expect(big.x + big.w / 2).toBeLessThanOrEqual(bare.x + bare.w / 2 + 1e-6)
  })
  it('does not call an app stopped while a copy survives', () => {
    const i = impactOf(make(0), 'w1')!
    expect(i.moves.filter((m) => !m.to).map((m) => m.bodyId)).toEqual(['big', 'small', 'pair'])
    expect(i.stopped.map((b) => b.id).sort()).toEqual(['big', 'small'])
    expect(i.reduced.map((b) => b.id)).toEqual(['pair'])
  })
  it('leaves out what does not fit', () => {
    const i = impactOf(make(1), 'w1')!
    expect(i.stopped.map((b) => b.id)).toEqual(['big'])
    expect(apps(make(1), 'stranded', 'w1')).toEqual(['big'])
    expect(i.notes.join()).toMatch(/3\.7 GB.*1\.0 GB free/)
  })
})
it('follows storage, and spares what is outside the host', () => {
  const files = impactOf(make(6), 'files')!
  expect(files.stopped.map((b) => b.id)).toEqual(['films'])
  const host = impactOf(make(6), 'host')!
  expect(host.stopped.map((b) => b.id).sort()).toEqual(['big', 'films', 'pair', 'small'])
  expect(host.moves).toEqual([])
  expect(host.hits.has('nas')).toBe(false)
})

describe('layout', () => {
  const view = arrange(make(3))
  const layout = layoutBoards(view, new Settled())
  it('places every body', () => {
    for (const b of make(3).systems[0].bodies) expect(view.homes.has(b.id), b.id).toBe(true)
    for (const t of view.boards.flatMap((b) => b.tiles)) expect(layout.tiles.has(t.key), t.key).toBe(true)
  })
  it('gives every tile its own key and never overlaps', () => {
    const keys = view.boards.flatMap((b) => b.tiles.map((t) => t.key))
    expect(new Set(keys).size).toBe(keys.length)
    for (const list of [[...layout.boards.values()], [...layout.tiles.values(), ...layout.overhead.values()]]) {
      list.forEach((a, i) => list.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false)))
    }
  })
  it('leaves free memory bare', () => {
    const board = layout.boards.get('w2')!
    const covered = [...layout.tiles.values()].filter((t) => t.board === 'w2').concat({ ...layout.overhead.get('w2')!, board: 'w2' }).reduce((n, t) => n + t.w * t.d, 0)
    expect(covered / ((board.w - 0.9) * (board.d - 0.9))).toBeCloseTo(5 / 8, 5)
  })
  it('does not move for small changes in memory', () => {
    const settled = new Settled(), first = layoutBoards(view, settled)
    const later = make(3)
    for (const b of later.systems[0].bodies) for (const m of b.moons) m.memoryBytes! *= 1.1
    expect([...layoutBoards(arrange(later), settled).tiles]).toEqual([...first.tiles])
  })
  it('keeps apps with the same purpose together', () => {
    const u = make(3)
    const [a, b] = ['one', 'two'].map((id) => ({ id, name: id, tagline: '', color: '#fff', bodies: [1, 2, 3].map((n) => body(`${id}${n}`, 'app', { systemId: id, moons: on(0.5, 'w1') })) }))
    u.systems.push(a, b)
    const { tiles } = layoutBoards(arrange(u), new Settled())
    const box = (id: string) => {
      const list = [1, 2, 3].map((n) => tiles.get(`${id}${n}#0`)!)
      const x0 = Math.min(...list.map((r) => r.x - r.w / 2)), x1 = Math.max(...list.map((r) => r.x + r.w / 2))
      const z0 = Math.min(...list.map((r) => r.z - r.d / 2)), z1 = Math.max(...list.map((r) => r.z + r.d / 2))
      return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 }
    }
    expect(overlap(box('one'), box('two'))).toBe(false)
  })
  it('fits windows of every shape without overlaps', () => {
    for (const [w, h] of [[390, 844], [1024, 768], [1512, 800], [2560, 1080]]) {
      const l = layoutBoards(view, new Settled(), groundAspect(w, h)), list = [...l.boards.values()]
      list.forEach((a, i) => list.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false)))
    }
  })
  it('fills the area exactly', () => {
    const r = treemap([5, 3, 2, 1, 1].map((weight, i) => ({ key: `${i}`, weight })), { x: 0, z: 0, w: 6, d: 4 })
    expect([...r.values()].reduce((n, t) => n + t.w * t.d, 0)).toBeCloseTo(24)
    expect(r.get('0')!.w * r.get('0')!.d).toBeCloseTo(10)
  })
})

it('joins the roads of all machines without crossing any', () => {
  const at = (x: number, z: number, w: number): Rect => ({ x, z, w, d: 11 })
  const boards = [at(8, 0, 16), at(27, 0, 16), at(46, 0, 16), at(12, 17.4, 9), at(35, 17.4, 30)]
  const roads = streets(boards)
  const ring = (b: Rect): Rect => ({ ...b, w: b.w + ROAD.outer * 2 + 0.01, d: b.d + ROAD.outer * 2 + 0.01 })
  expect(roads.some((r) => boards.some((b) => overlap(r, b)))).toBe(false)
  const reached = new Set([0])
  for (let i = 0; i < 5; i++) for (const r of roads) {
    const ends = boards.flatMap((b, n) => (overlap(r, ring(b)) ? [n] : []))
    if (ends.some((n) => reached.has(n))) ends.forEach((n) => reached.add(n))
  }
  expect(reached.size).toBe(boards.length)
})

it('keeps planets apart, and only those of the host inside its border', () => {
  for (const source of [undefined, 'w1']) for (const aspect of [0.5, 1, 1.4, 3]) {
    const u = make(1), { boards } = arrange(u, source ? impactOf(u, source) : undefined), { planets, border, sun } = layoutSpace({ boards }, aspect)
    expect(planets.size).toBe(boards.length)
    const list = [...planets.values()]
    list.forEach((p, i) => {
      expect(Math.hypot(p.x, p.z * Math.sin(TILT))).toBeGreaterThan(p.r + sun)
      for (const q of list.slice(i + 1)) expect(Math.hypot(p.x - q.x, (p.z - q.z) * Math.sin(TILT))).toBeGreaterThan(p.r + q.r)
    })
    for (const b of boards) {
      const p = planets.get(b.id)!
      expect(Math.hypot(p.x / border!.a, p.z / border!.b) < 1).toBe(b.inside)
    }
  }
})

it('keeps the host apart from the virtual machines on it', () => {
  const view = arrange(make(6))
  expect(view.homes.get('host')).toEqual(['host'])
  expect(view.homes.get('files')).toEqual(['vms'])
  expect(view.boards.some((b) => b.id === 'host')).toBe(false)
})
