import { expect, it } from 'vitest'
import { demo } from '../../../server/demo.ts'
import { arrange } from '../../../shared/rules/arrange.ts'
import { shapeOf } from './animals.ts'
import { bedAt, bottom, freePlaces, groundOf, layoutBay, leaderOf, lengthOf, lies, placeAt, radiusOf, shellIn, shoalOf, speciesOf } from './bay.ts'
import { Box3, Vector3 } from 'three'
import { afloat, ahead, clear, grotto, inWater, starts, within } from './course.ts'
import { buildCity, EYE, FACES, lineTo, ROW } from './props.ts'
import { avoid, furnish, graves, grounds, hull, standing, relics, TURNS } from './solids.ts'
import { arm, ARMS, head, LINKS } from './kraken.ts'
import { coil, reach } from './serpent.ts'
import { pieces } from './music.ts'
import shared from '../../core/music.ts?raw'
import { choreAt, CHORES, stroll } from './stroll.ts'
import { onTable } from './room.ts'

const view = arrange(demo())
it('gives everybody a place inside the glass', () => {
  for (const aspect of [0.5, 1, 1.4, 3]) {
    const { shoals, wreck, tank } = layoutBay(view.boards, true, aspect), all = [...shoals.values()], rest = all.filter((s) => !s.roams)
    expect(shoals.size).toBe(view.boards.length); expect(wreck).toBeDefined(); expect(all.length - rest.length).toBeGreaterThan(4)
    rest.forEach((a, i) => { expect(Math.abs(a.x) + a.r).toBeLessThan(tank.x); for (const b of rest.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(a.r + b.r) })
  }
})
it('keeps sand and city when a shoal wins or loses an app, and not when a shoal goes', () => {
  const of = (boards: typeof view.boards) => groundOf(layoutBay(boards, true, 1.4)), riders = view.boards.filter((b) => layoutBay(view.boards, true, 1.4).routes.has(b.id)), one = riders.find((b) => b.tiles.length > 2)!
  expect(of(view.boards.map((b) => (b === one ? { ...b, tiles: b.tiles.slice(1) } : b)))).toBe(of(view.boards))
  expect(of(view.boards.filter((b) => b !== one))).not.toBe(of(view.boards))
})
it('copes with one machine, or none, and no host', () => {
  expect(layoutBay([], false, 1.4).shoals.size).toBe(0)
  expect(Object.values(layoutBay([], false, 1.4).tank).every(Number.isFinite)).toBe(true)
  expect([...layoutBay(view.boards.slice(0, 1), false, 1.4).shoals.values()].every((r) => Number.isFinite(r.x + r.y + r.z))).toBe(true)
})
it('never lets two of a shoal meet, however far it has turned', () => {
  const shoals = [...view.boards.map((b) => ({ r: radiusOf(b), lengths: b.tiles.map(lengthOf), free: freePlaces(b) })), { r: 4, lengths: Array(33).fill(3), free: 3 }]
  for (const { r, lengths, free } of shoals) for (const phase of [0, 1, 2.5]) {
    const s = shoalOf(lengths, free, r), all = [...s.taken, ...s.free], at = all.map((x) => placeAt(x, phase))
    expect([s.taken.length, s.free.length]).toEqual([lengths.length, free])
    at.forEach((a, i) => { for (let k = i + 1; k < at.length; k++) { const b = at[k]; expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThan(Math.max(all[i].length, all[k].length) * 0.5) } })
  }
})
it('swims nose first', () => {
  const [slot] = shoalOf([2, 2, 2], 0, 4).taken
  for (const phase of [0, 1, 2, 4]) { const a = placeAt(slot, phase), b = placeAt(slot, phase + 0.001), d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); expect(Math.sin(a.yaw) * Math.cos(a.pitch)).toBeCloseTo((b.x - a.x) / d, 2); expect(-Math.sin(a.pitch)).toBeCloseTo((b.y - a.y) / d, 2); expect(Math.cos(a.yaw) * Math.cos(a.pitch)).toBeCloseTo((b.z - a.z) / d, 2) }
})
it('has more free places with more free memory', () => {
  const node = view.boards.find((b) => b.kind === 'node')!, at = (used: number) => freePlaces({ ...node, capacity: 100, used, incoming: 0 })
  expect([at(100), at(120), at(50), at(0)]).toEqual([0, 0, 5, 7])
})
it('lets the work of an app choose its animal', () => {
  const tiles = view.boards.flatMap((b) => b.tiles), app = tiles.find((t) => t.body.kind === 'app' && !t.body.schedules.length)!
  expect(speciesOf(app, true)).toBe('octopus')
  // Of these nothing runs, and they lie on the sand. While its last copy still goes, an app swims.
  const off = { ...app, body: { ...app.body, status: 'dormant' as const, moons: [] } }, schedules = [{ name: 'x', cron: '@daily', suspended: false }]
  expect(speciesOf(off, true)).toBe('shell'); expect(speciesOf({ ...app, body: { ...app.body, status: 'dormant' } }, true)).toBe('octopus')
  expect(speciesOf({ ...off, body: { ...off.body, schedules } }, false)).toBe('oyster'); expect(speciesOf({ ...off, body: { ...off.body, schedules } }, false, true)).toBe('puffer')
  expect(new Set(tiles.filter((t) => t.body.kind !== 'app').map((t) => `${t.body.kind} ${speciesOf(t, false)}`))).toEqual(new Set(['vm turtle', 'network jelly', 'device nautilus']))
  expect(speciesOf({ ...app, body: { ...app.body, schedules: [{ name: 'x', cron: '@daily', suspended: false }] } }, false)).toBe('puffer')
  const lead = [0, 1, 2, 3].map((n) => leaderOf(n, false)); expect(new Set(lead).size).toBe(4)
  // That one is rare, and belongs to no machine.
  expect(lead).not.toContain('plesiosaur')
})
it('plays only notes that the chords have, at steps that the bar has', () => {
  for (const { chords, keys } of pieces) {
    for (const [, notes] of Object.values(chords).flat()) expect(notes).toHaveLength(4)
    const steps = keys!.arp[0].length
    for (const bar of keys!.arp) { expect(bar).toHaveLength(steps); for (const n of bar) expect(n).toBeLessThan(8) }
    for (const [s, note] of keys!.tune!.flat()) { expect(s).toBeLessThan(steps); expect(note).toBeGreaterThan(65); expect(note).toBeLessThan(90) }
  }
})
it('gives every shoal a route of its own through the whole tank, clear of what stands in it', () => {
  for (const aspect of [0.6, 1.2, 2.4]) {
    const bay = layoutBay(view.boards, true, aspect), { routes, half, high, wreck, tank } = bay, { posts, windows, walls } = buildCity(bay), at = new Vector3(), way = new Vector3(), lengths = [...routes.values()].map((r) => r.length.toFixed(2)), cave = grotto(half.x)
    expect(new Set(lengths).size).toBe(routes.size); expect(routes.size).toBeGreaterThan(4)
    expect(windows.length).toBeGreaterThan(60 * ROW); expect(windows.length % ROW).toBe(0); expect(walls.filter((w) => w.side).length).toBeGreaterThan(40)
    // Few towers have a stairwell that shines.
    const lit = new Set(walls.filter((w) => w.stairs).map((w) => w.tower)).size, all = new Set(walls.filter((w) => !w.street).map((w) => w.tower)).size; expect(lit).toBeGreaterThan(0); expect(lit / all).toBeLessThan(0.16);
    // A row goes round its tower: at one height, with windows further out at both sides than any in front.
    for (let i = 0; i < windows.length; i += ROW) { const row = windows.slice(i, i + ROW), across = row.slice(0, FACES).map(([x]) => x), sides = row.slice(FACES).map(([x]) => x); expect(new Set(row.map(([, y]) => y)).size).toBe(1); expect(Math.min(...sides)).toBeLessThan(Math.min(...across)); expect(Math.max(...sides)).toBeGreaterThan(Math.max(...across)) }
    expect(posts.length).toBeGreaterThan(45)
    for (const [id, route] of routes) {
      const box = new Box3()
      for (let s = 0; s < route.length; s += 0.5) {
        const room = route.at(s, at, way), where = `${id} ${aspect} at ${at.x.toFixed()},${at.y.toFixed()},${at.z.toFixed()}`; box.expandByPoint(at)
        expect(room, where).toBeGreaterThan(1); expect(at.y - bottom(at.x, at.z, wreck), where).toBeGreaterThan(2.4); expect(at.y, where).toBeLessThan(tank.top - 3); expect(way.length()).toBeCloseTo(1, 1)
        // One question for the nearest post: one for each took longer than a slow machine is given.
        let gap = Infinity; for (const p of posts) if (at.y < p.top) gap = Math.min(gap, Math.hypot(p.x - at.x, p.z - at.z) - p.r)
        expect(gap, where).toBeGreaterThan(0.8)
        // Past the grotto, and never in.
        const [side, along] = within(cave, at); expect(along < 14 && along > -9.5 && at.y < 11 && Math.abs(side) < 9, where).toBe(false)
      }
      expect(box.max.x - box.min.x).toBeGreaterThan(half.x * 1.4); expect(box.max.z - box.min.z).toBeGreaterThan(48); expect(box.max.y - box.min.y).toBeGreaterThan(high * 0.5)
    }
    const first = [...starts(routes)].map(([id, s]) => { routes.get(id)!.at(s, at); return at.clone() })
    first.forEach((a, i) => { for (const b of first.slice(i + 1)) expect(a.distanceTo(b)).toBeGreaterThan(9) })
  }
})
it('sees what stands in the way', () => { const post = { x: 0, z: 0, r: 2, top: 10 }; expect(clear(new Vector3(-9, 5, 0), new Vector3(9, 5, 0), [post])).toBeLessThan(0.5); expect(clear(new Vector3(-9, 15, 0), new Vector3(9, 15, 0), [post])).toBe(1) })
it('gives everything on the bottom a place of its own', () => {
  for (const aspect of [0.6, 1.2, 2.4]) {
    const bay = layoutBay(view.boards, true, aspect), all = grounds(bay), { walk } = standing(bay)
    all.forEach((a, i) => { for (const b of all.slice(i + 1)) if (a.name !== b.name) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.name} and ${b.name}, ${aspect}`).toBeGreaterThan(a.r + b.r) })
    for (let q = 0; q < 6.3; q += 0.1) for (const a of all) expect(Math.hypot(a.x - walk.x - Math.cos(q) * walk.rx, a.z - walk.z - Math.sin(q) * walk.rz), `the diver and ${a.name}, ${aspect}`).toBeGreaterThan(a.r + 1.8)
    const lie = graves(bay); expect(lie.length).toBeGreaterThan(5); for (const p of lie) for (const a of all) expect(Math.hypot(a.x - p.x, a.z - p.z)).toBeGreaterThan(a.r + 1)
  }
})
it('keeps who swims out of towers, hull and rock', () => {
  const bay = layoutBay(view.boards, true, 1.2), posts = [...buildCity(bay).posts, ...hull(bay)], g = grotto(bay.half.x), at = new Vector3(), p = new Vector3()
  for (const route of bay.routes.values()) for (let s = 0; s < route.length; s += 2) for (let a = 0; a < 6; a++) {
    route.at(s, at); p.copy(at).add({ x: Math.cos(a) * 5, y: Math.sin(a) * 4, z: Math.sin(a * 2) * 4 }); avoid(bay, posts, p, 0.6, at)
    let gap = Infinity; for (const q of posts) if (p.y < q.top - 0.1) gap = Math.min(gap, Math.hypot(p.x - q.x, p.z - q.z) - q.r)
    expect(gap).toBeGreaterThan(-0.7)
    expect(p.y).toBeGreaterThan(bottom(p.x, p.z, bay.wreck) + 0.3)
    // Nobody is in the grotto, nor in its walls.
    const [side, along] = within(g, p); if (Math.abs(along) < 4 && p.y < 7) expect(Math.abs(side)).toBeGreaterThan(7.5)
  }
})
it('fits the tank of the model at home, however many machines there are', () => {
  for (const n of [1, 7, 30]) {
    const wild = layoutBay(Array.from({ length: n }, (_, i) => ({ ...view.boards[i % view.boards.length], id: `b${i}` })), true, 1.4), { tank, metre, ground } = onTable(wild)
    expect([(tank.x * 2) / metre, (tank.front - tank.back) / metre, (tank.top - tank.floor) / metre, (tank.floor - ground) / metre].map((v) => +v.toFixed(3))).toEqual([1.5, 1.36, 0.86, 0.8])
    expect(tank.x).toBeGreaterThan(wild.half.x); expect(tank.front).toBeGreaterThan(wild.half.z); expect(tank.top).toBeGreaterThanOrEqual(wild.tank.top)
  }
})
it('leads every shoal down into the streets, between towers that are taller', () => {
  const bay = layoutBay(view.boards, true, 1.2), { posts } = buildCity(bay), at = new Vector3(), half = bay.half.x
  for (const [id, route] of bay.routes) { let among = 0; for (let s = 0; s < route.length; s += 0.5) { route.at(s, at); if (posts.filter((p) => p.top > at.y + 1 && Math.hypot(p.x - at.x, p.z - at.z) < 6).length > 1) among++ } expect(among * 0.5, id).toBeGreaterThan(half * 0.5) }
})
it('leads every shoal through all of the water, not only the middle, where the sights are', () => {
  const bay = layoutBay(view.boards, true, 1.5), at = new Vector3(), { half, high } = bay
  for (const [id, route] of bay.routes) {
    let n = 0, left = 0, right = 0, up = 0; for (let s = 0; s < route.length; s += 1) { route.at(s, at); n++; left += Number(at.x < -half.x / 3); right += Number(at.x > half.x / 3); up += Number(at.y > high * 0.6) }
    for (const part of [left, right, up]) expect(part / n, id).toBeGreaterThan(0.15)
  }
})
it('leaves on the sand whatever does not run, and the ground as it is when a job comes or goes', () => {
  const idle = view.boards.find((b) => b.id === 'idle')!, job = idle.tiles.find((t) => t.body.status === 'healthy')!, off = idle.tiles.find((t) => t.body.status === 'dormant')!
  const of = (n: number) => layoutBay([...view.boards.filter((b) => b !== idle), { ...idle, tiles: [off, ...Array.from({ length: n }, () => job)] }], true, 1.4)
  expect(of(6).shoals.get('idle')!.still).toBe(true); expect(groundOf(of(2))).toBe(groundOf(of(6)))
})
it('gives every shell a bed that no other one touches, however they are turned', () => {
  const p = shapeOf('oyster').getAttribute('position'); let reach = 0; for (let i = 0; i < p.count; i++) reach = Math.max(reach, Math.hypot(p.getX(i), p.getZ(i)))
  for (const beds of [8, 16, 24, 40, 80]) {
    const r = 3 + beds / 10, all = Array.from({ length: beds }, (_, n) => bedAt(n, beds, r)); let near = Infinity
    all.forEach((a, i) => { for (const b of all.slice(i + 1)) near = Math.min(near, Math.hypot(a.x - b.x, a.z - b.z)) })
    expect(near, `${beds}`).toBeGreaterThan(shellIn(beds, r) * reach * 2)
  }
})
it('puts large groups beside the wreck, not before it', () => {
  const group = view.boards.find((b) => b.kind === 'group' && !b.inside && !lies(b))!, tiles = Array.from({ length: 25 }, () => group.tiles[0])
  const bay = layoutBay([{ ...group, id: 'a', tiles }, { ...group, id: 'b', tiles: tiles.slice(0, 17) }], true, 1.5)
  for (const id of ['a', 'b']) expect(bay.shoals.get(id)!.x).toBeGreaterThan(10)
})
it('has as much music as the planets', () => {
  // Read as text: the module needs a browser.
  const usual = [...shared.matchAll(/^ {4}id: '([^']+)'/gm)].map((m) => m[1])
  expect(usual.length).toBeGreaterThan(5); expect(pieces).toHaveLength(usual.length); expect(new Set([...pieces.map((p) => p.id), ...usual]).size).toBe(usual.length * 2)
})
it('keeps the eye in the water, wherever one turns, moves or zooms', () => {
  for (const aspect of [0.6, 1.2, 2.4]) {
    const bay = layoutBay(view.boards, true, aspect), { tank, half } = bay, eye = new Vector3(), p = new Vector3()
    for (const x of [-half.x, 0, half.x]) for (const z of [-40, 0, 20]) for (const up of [1.7, 9]) {
      const look = new Vector3(x, bottom(x, z, bay.wreck) + up, z)
      for (let a = 0; a < 6.3; a += 0.35) for (const tilt of [-1.2, -0.2, 0, 0.4, 1.4]) for (const d of [3, 30, 200]) {
        eye.set(Math.sin(a) * Math.cos(tilt), Math.sin(tilt), Math.cos(a) * Math.cos(tilt)).multiplyScalar(d).add(look); inWater(bay, hull(bay), look, p.copy(eye))
        expect(p.y).toBeGreaterThan(bottom(p.x, p.z, bay.wreck) + 1); expect(p.y).toBeLessThan(tank.top - 1.9); expect(Math.abs(p.x)).toBeLessThan(tank.x); expect(p.z).toBeLessThan(tank.front); expect(p.z).toBeGreaterThan(tank.back)
      }
    }
  }
})
it('holds whoever swims freely in the water, and out of rock and towers', () => {
  for (const aspect of [0.6, 1.2, 2.4]) {
    const bay = layoutBay(view.boards, true, aspect), { tank } = bay, posts = [...buildCity(bay).posts, ...hull(bay)], p = new Vector3()
    for (let x = -120; x <= 120; x += 7) for (let z = -120; z <= 200; z += 9) for (const y of [-20, 4, 20, 90]) {
      afloat(bay, posts, p.set(x, y, z)); expect(p.y).toBeGreaterThan(bottom(p.x, p.z, bay.wreck) + 1.3); expect(p.y).toBeLessThan(tank.top - 1.9); expect(Math.abs(p.x)).toBeLessThan(tank.x); expect(p.z).toBeLessThan(tank.front); expect(p.z).toBeGreaterThan(tank.back)
    }
  }
  const { tank } = layoutBay(view.boards, true, 1.2); expect(ahead(tank, new Vector3(1, 5, 0), new Vector3(1, 0, 0))).toBeCloseTo(tank.x - 1); expect(ahead(tank, new Vector3(0, 5, 0), new Vector3(0, -1, 0))).toBeCloseTo(5 - tank.floor)
})
it('lets the serpent out through the mouth of the grotto, and takes it back', () => {
  expect(reach(0)).toBe(0); expect(reach(1)).toBe(0); expect(reach(0.6)).toBeGreaterThan(30)
  for (let t = 0; t < 30; t += 1.7) for (let q = 0, was = coil(0, t); q < 35; q += 0.25) {
    const at = coil(q, t); expect(Math.hypot(at[0] - was[0], at[1] - was[1], at[2] - was[2])).toBeLessThan(0.6); was = at
    // Its mouth is not four units wide to either side.
    if (at[2] < 11) { expect(Math.abs(at[0])).toBeLessThan(1.5); expect(Math.abs(at[1])).toBeLessThan(1.5) }
    expect(at[1]).toBeGreaterThan(-2.6)
  }
})
it('lets the kraken out the same way, its arms first, and takes all of it back', () => {
  expect(head(0)[2]).toBeLessThan(-6); expect(head(1)[2]).toBeLessThan(-6); expect(head(0.6)[2]).toBeGreaterThan(17); expect(arm(0, 1, 0.19, 0)[2]).toBeGreaterThan(head(0.19)[2] + 8)
  for (let p = 0; p <= 1; p += 0.02) for (let i = 0; i < ARMS; i++) for (let k = 0, was = arm(i, 0, p, p * 27); k <= LINKS; k++) {
    const at = arm(i, k / LINKS, p, p * 27); expect(Math.hypot(at[0] - was[0], at[1] - was[1], at[2] - was[2])).toBeLessThan(2.2); was = at
    // Neither through the rock at the sides of the mouth, nor into the sand.
    if (at[2] < 10.5) expect(Math.abs(at[0])).toBeLessThan(3.4)
    expect(at[1]).toBeGreaterThan(-3.9)
  }
})
it('keeps what is lost below the eye of the overview, and lets all of it take a turn', () => {
  for (const aspect of [0.5, 1.2, 2.4]) {
    const bay = layoutBay(view.boards, true, aspect), sets = Array.from({ length: TURNS }, (_, n) => relics(bay, n)), all = grounds(bay)
    expect(new Set(sets.flatMap((s) => Object.keys(s))).size).toBe(10); expect(new Set(sets.map((s) => Object.keys(s).join())).size).toBe(TURNS)
    for (const set of sets) for (const p of Object.values(set)) { expect(p.z + p.r).toBeLessThan(bay.tank.front); expect(p.z - p.r).toBeGreaterThan(24); expect(all.some((q) => Math.hypot(q.x - p.x, q.z - p.z) + p.r <= q.r + 1.2)).toBe(true) }
  }
  // One place to the left of the eye, one to the right, and one behind it.
  for (let n = 0; n < TURNS; n++) { const bay = layoutBay(view.boards, true, 1.4), all = Object.values(relics(bay, n)); for (const there of [all.some((p) => p.x > 30), all.some((p) => p.x < -30), all.some((p) => Math.abs(p.x) < 15 && p.z > bay.behind!)]) expect(there).toBe(true) }
  // Whoever holds the posts sees them move, and there are enough of them.
  const bay = layoutBay(view.boards, true, 1.4), posts = hull(bay)
  for (let n = 0; n < TURNS; n++) { const now = furnish(bay, n); for (const p of now) expect(posts).toContain(p); for (const p of Object.values(relics(bay, n))) expect(now.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < p.r)).toBe(true) }
  // At home there is room for the small ones only.
  expect(Object.keys(relics(onTable(layoutBay(view.boards, true, 1.4))))).toEqual(['radio', 'computer', 'probe'])
})
it('lets crabs stroll near their home, without jumps', () => {
  for (let who = 0; who < 5; who++) for (let t = 0, was = stroll(0, who); t < 90; t += 0.05) {
    const at = stroll(t, who), turn = Math.abs(Math.sin((at.yaw - was.yaw) / 2)); expect(Math.hypot(at.x, at.z)).toBeLessThanOrEqual(0.76); expect(Math.hypot(at.x - was.x, at.z - was.z)).toBeLessThan(0.12); expect(turn).toBeLessThan(0.15); was = at
  }
})
it('gives the diver more to do than to walk', () => {
  const day = CHORES.reduce((n, [, s]) => n + s, 0), at = (kind: string) => CHORES.reduce((n, [k, s]) => n + (k === kind ? s : 0), 0)
  expect(at('walk')).toBeLessThan(day * 0.6); expect(at('drill')).toBeGreaterThan(day * 0.15)
  expect(choreAt(0)).toEqual({ kind: 'walk', since: 0 }); expect(choreAt(14)).toEqual({ kind: 'drill', since: 1 }); expect(choreAt(day + 14).kind).toBe('drill')
  CHORES.forEach(([k], i) => expect(k).not.toBe(CHORES[(i + 1) % CHORES.length][0]))
})

it('lets the line of a hook down from the surface, however deep and however large who hangs on it', () => {
  for (const y of [-2, 5, 20]) for (const size of [0.4, 1, 2.6]) expect(y + (EYE + lineTo(30, y, size)) * size).toBeCloseTo(30)
  // Before an animal has grown, and with its hook out of the water, a line is still there.
  for (const [y, size] of [[5, 0], [29.5, 2.6]]) expect(lineTo(30, y, size)).toBeGreaterThan(0)
})
