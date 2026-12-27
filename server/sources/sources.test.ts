import { readdirSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { z } from 'zod'
import { parseConfig } from '../config.ts'
import { grouped, snapshots } from '../snapshot.ts'
import { Trouble } from '../trouble.ts'
import { sources } from './index.ts'
import { MACHINES, makeBody, type Reader, type Source } from './source.ts'

const config = parseConfig('title: T\niconHosts: []\nlinks: [{ from: a, to: nowhere, kind: depends-on }]')
const fake = (id: string, order: number, reader: Reader): Source => ({ id, name: id.toUpperCase(), order, schema: z.any(), open: () => reader })
const app = (id: string) => makeBody({ id, systemId: MACHINES, kind: 'app', name: id, status: 'healthy' })
const all = (list: Source[]) => snapshots({ ...config, ...Object.fromEntries(list.map((s) => [s.id, {}])) }, list)

it('finds every folder, each with the ID that is its name', () => {
  const folders = readdirSync(new URL('./', import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
  expect(sources.map((s) => s.id).sort()).toEqual(folders.sort())
  for (const s of sources) expect([s.id, typeof s.name, typeof s.order, typeof s.open, s.schema.safeParse(undefined).success]).toEqual([s.id, 'string', 'number', 'function', false])
})
it('lets sources write in turn, leaves out what is there already, and says which links lead nowhere', async () => {
  const seen: string[][] = []
  const u = await all([fake('one', 1, { read: async () => (d) => { d.add([app('a')]); d.link([{ from: 'a', to: 'gone', kind: 'depends-on' }]) } }), fake('two', 2, { read: async () => (d) => { seen.push(d.bodies.map((b) => b.id)); d.add([app('b')]); d.find('a')!.reach = 'internet' } })]).refresh()
  expect(seen).toEqual([['a']])
  expect(u.systems[0].bodies.map((b) => [b.id, b.reach])).toEqual([['a', 'internet'], ['b', undefined]])
  expect(u.links).toEqual([])
  expect(u.sources[0].message).toBe('Links to what is not on the map: nowhere.')
  const twice = await all([fake('one', 1, { read: async () => (d) => d.add([app('a')]) }), fake('two', 2, { read: async () => (d) => d.add([app('a')]) })]).refresh()
  expect(twice.sources.at(-1)).toMatchObject({ ok: false, message: 'Left out, because the ID is taken: a.' })
})
it('keeps a good reading while a source fails, unless old ones mislead, and repeats only words meant for the reader', async () => {
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  let fail = false
  const read = (id: string) => async () => { if (fail) throw id === 'says' ? new Trouble('the box is off') : new Error('Bearer hunter2'); return (d: { add(b: ReturnType<typeof app>[]): void }) => d.add([app(id)]) }
  const store = all([fake('says', 1, { read: read('says') }), fake('forgets', 2, { read: read('forgets'), forget: true })])
  await store.refresh()
  fail = true
  vi.advanceTimersByTime(20000)
  const u = await store.refresh()
  expect(u.systems[0].bodies.map((b) => b.id)).toEqual(['says'])
  expect(u.sources.map((s) => s.message)).toEqual([undefined, 'The box is off. Showing data from 20 seconds ago.', 'The reading failed. No successful reading yet.'])
  vi.useRealTimers()
})
it('goes on when a source trips over its own answer', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const u = await all([fake('odd', 1, { read: async () => () => { throw new TypeError('x') } }), fake('fine', 2, { read: async () => (d) => d.add([app('a')]) })]).refresh()
  expect([u.systems[0].bodies.length, u.sources.map((s) => s.ok)]).toEqual([1, [true, false, true]])
})
it('does not wait for ever, and reads each source at its own pace', async () => {
  vi.useFakeTimers()
  const read = vi.fn(async () => () => {}), store = all([fake('slow', 1, { read: () => new Promise(() => {}) }), fake('rare', 2, { read, every: 60000 })])
  const first = store.refresh()
  await vi.advanceTimersByTimeAsync(31000)
  expect((await first).sources.at(-2)).toMatchObject({ ok: false, message: 'It is taking long to answer. No successful reading yet.' })
  const next = async () => { const p = store.refresh(); await vi.advanceTimersByTimeAsync(30000); await p }
  await next()
  expect(read).toHaveBeenCalledTimes(1)
  await next()
  expect(read).toHaveBeenCalledTimes(2)
  vi.useRealTimers()
})
it('makes groups of its own when the config names none', () => {
  const many = Array.from({ length: 10 }, (_, i) => makeBody({ id: `n${i}/a`, systemId: MACHINES, kind: 'app', name: 'a', namespace: `n${i}` })), box = makeBody({ id: 'box', systemId: MACHINES, kind: 'vm', name: 'box' })
  const groups = grouped([box, makeBody({ id: 'n9/b', systemId: MACHINES, kind: 'app', name: 'b', namespace: 'n9' }), ...many])
  expect(groups.map((g) => [g.id, g.bodies.length])).toEqual([[MACHINES, 1], ...[0, 1, 2, 3, 4, 5].map((i) => [`n${i}`, 1]), ['n9', 2], ['_apps', 3]])
  expect(groups.every((g) => g.bodies.every((b) => b.systemId === g.id))).toBe(true)
})
