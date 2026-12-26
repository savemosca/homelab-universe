import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import type { Body, Status, Universe } from '../shared/universe.ts'
import { changesBetween } from '../shared/changes.ts'
import { EVERY, History, KEEP } from './history.ts'

const app = (id: string, status: Status = 'healthy', extra: Partial<Body> = {}): Body => ({ id, name: id, systemId: 's', kind: 'app', status, restarts: 0, moons: [], volumes: [], schedules: [], facts: [], ...extra })
const make = (bodies: Body[], ok = true): Universe => ({ title: 't', generatedAt: '', mode: 'live', links: [], sources: [{ id: 'k', name: 'K', ok }], systems: [{ id: 's', name: 's', tagline: '', color: '#fff', bodies }] })

it('names what changed, and does not take a silent source for lost apps', () => {
  expect(changesBetween(make([app('a'), app('b', 'down'), app('c', 'healthy', { version: '1' })]), make([app('a', 'down'), app('b'), app('c', 'healthy', { version: '2' }), app('d')])))
    .toEqual({ bad: true, changes: ['a went down', 'b came back', 'c: 1 to 2', 'd is new'] })
  expect(changesBetween(make([app('a')]), make([], false))).toEqual({})
})
it('keeps a reading every five minutes, a change at once, and one day', async () => {
  const h = new History(), t0 = 1e12
  await h.add(make([app('a')]), t0)
  await h.add(make([app('a')]), t0 + 2 * 60000)
  await h.add(make([app('a', 'down')]), t0 + 3 * 60000)
  await h.add(make([app('a')]), t0 + 3 * 60000 + 15000)
  await h.add(make([app('a', 'down')]), t0 + 3 * 60000 + EVERY)
  expect(h.marks.map(m => [m.at - t0, m.down, m.changes?.[0]])).toEqual([[0, 0, undefined], [180000, 1, 'a went down'], [480000, 1, undefined]])
  expect(JSON.parse(String(gunzipSync((await h.get(t0 + 180000))!))).systems[0].bodies[0].status).toBe('down')
  expect(await h.get(t0 + 1)).toBeUndefined()
  await h.add(make([app('a')]), t0 + KEEP + 200000)
  expect(h.marks.map(m => m.at - t0)).toEqual([480000, KEEP + 200000])
  expect(await h.get(t0)).toBeUndefined()
})
it('takes up a folder where it was left, and throws away what is old or broken', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'history-')), now = 1e12
  try {
    const h = new History(dir)
    await h.add(make([app('a')]), now - KEEP - 1000); await h.add(make([app('a')]), now - 2 * EVERY); await h.add(make([app('a', 'down')]), now - EVERY)
    await writeFile(join(dir, `${now - 5}.json.gz`), 'x'); await writeFile(join(dir, 'notes.txt'), 'x')
    const again = new History(dir)
    await again.load(now)
    expect(again.marks).toEqual([{ at: now - 2 * EVERY, down: 0 }, { at: now - EVERY, down: 1, bad: true, changes: ['a went down'] }])
    expect((await readdir(dir)).sort()).toEqual([`${now - 2 * EVERY}.json.gz`, `${now - EVERY}.json.gz`, 'notes.txt'].sort())
  } finally { await rm(dir, { recursive: true }) }
})
