import { mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import type { Management } from '../shared/manage.ts'
import { parseConfig } from './config.ts'
import { House } from './house.ts'
import { buildServer } from './index.ts'
import { advise } from './manage.ts'

const HOST = 'u.example', origin = `https://${HOST}`
const folder = () => mkdtempSync(join(tmpdir(), 'manage-'))
const secrets = folder(); writeFileSync(join(secrets, 'password'), 'correct horse battery')
const base = 'title: x\nsystems: []\n', door = `access: { publicUrl: '${origin}', password: { credentialsDir: ${secrets} }, kiosks: [{ name: Hall, token: 'sha256:${'a'.repeat(64)}' }] }`
const ends: (() => unknown)[] = []
afterEach(async () => { for (const end of ends.splice(0)) await end(); vi.unstubAllEnvs() })
const serve = async (dir: string | undefined, access = door) => { vi.stubEnv('HISTORY_DIR', dir); vi.spyOn(console, 'log').mockImplementation(() => {}); const app = await buildServer(parseConfig(base + access)); ends.push(() => app.close()); await app.ready(); return app }
type App = Awaited<ReturnType<typeof serve>>
const cookieOf = (r: { headers: Record<string, unknown> }) => ([] as string[]).concat((r.headers['set-cookie'] ?? []) as string[]).map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=')).join('; ')
const enter = async (app: App, payload: object) => cookieOf(await app.inject({ method: 'POST', url: '/api/login', headers: { host: HOST }, payload }))
const post = (app: App, url: string, cookie: string, payload: object = {}, headers: Record<string, string> = { origin }) => app.inject({ method: 'POST', url: `/api/manage/${url}`, headers: { host: HOST, cookie, ...headers }, payload })
const get = async (app: App, cookie: string, url = '/api/universe') => (await app.inject({ url, headers: { host: HOST, cookie } })).statusCode
const state = async (app: App, cookie: string) => (await app.inject({ url: '/api/manage', headers: { host: HOST, cookie } })).json<Management>()

it('makes a link for a screen that outlives a restart, keeps only its mark, and shuts it out at once', async () => {
  const dir = folder(), app = await serve(dir), owner = await enter(app, { password: 'correct horse battery' })
  const made = await post(app, 'screens', owner, { name: 'Kitchen', view: 'tour=wall&clean&theme=aquarium' }), link = made.json<{ link: string }>().link
  expect(link).toMatch(/^https:\/\/u\.example\/#kiosk=[\w-]{43}$/)
  const token = link.split('=')[1], screen = await enter(app, { kiosk: token })
  expect([await get(app, screen), await get(app, screen, '/api/history'), await get(app, screen, '/api/manage')]).toEqual([200, 401, 401])
  expect((await post(app, 'screens', screen, { name: 'More' })).statusCode).toBe(401)
  expect((await app.inject({ url: '/api/access', headers: { host: HOST, cookie: screen } })).json()).toMatchObject({ kiosk: 'tour=wall&clean&theme=aquarium', name: 'Kitchen' })
  const file = join(dir, 'access.json')
  await vi.waitFor(() => expect(readFileSync(file, 'utf8')).toContain('"seen":{"sha256'))
  expect(readdirSync(dir).map((f) => readFileSync(join(dir, f), 'latin1')).join('')).not.toContain(token)
  expect(statSync(file).mode & 0o777).toBe(0o600)
  await app.close()

  const again = await serve(dir), { access } = await state(again, owner)
  expect(access!.screens.map((s) => [s.name, s.fixed, !!s.seen])).toEqual([['Hall', true, false], ['Kitchen', false, true]])
  expect(await get(again, screen)).toBe(200)
  const at = await again.listen({ port: 0, host: '127.0.0.1' }), live = await fetch(`${at}/api/events`, { headers: { cookie: screen } })
  expect(live.status).toBe(200)
  expect((await state(again, owner)).access!.screens[1].open).toBe(1)
  expect((await post(again, 'screens/remove', owner, { id: access!.screens[1].id })).statusCode).toBe(204)
  // What it had open ends too.
  expect(await live.text()).toContain('event: universe')
  expect([await get(again, screen), await get(again, owner)]).toEqual([401, 200])
  expect(await enter(again, { kiosk: token })).toBe('')
  // What the config says is changed there.
  expect((await post(again, 'screens/remove', owner, { id: access!.screens[0].id })).statusCode).toBe(404)
}, 20000)

it('ends all logins of people, for good, and leaves the screens', async () => {
  const dir = folder(), app = await serve(dir), owner = await enter(app, { password: 'correct horse battery' })
  const link = (await post(app, 'screens', owner, { name: 'Kitchen' })).json<{ link: string }>().link, screen = await enter(app, { kiosk: link.split('=')[1] })
  expect((await post(app, 'close', owner)).statusCode).toBe(204)
  expect([await get(app, owner), await get(app, screen)]).toEqual([401, 200])
  await app.close()
  const again = await serve(dir)
  expect(await get(again, owner)).toBe(401)
  await new Promise((r) => setTimeout(r, 5))
  const back = await enter(again, { password: 'correct horse battery' })
  await vi.waitFor(async () => expect((await state(again, back)).access!.log.map((h) => h.what)).toEqual(['login', 'closed-all', 'screen-added', 'login']))
}, 20000)

it('takes orders only from its own page, and only sensible ones', async () => {
  const app = await serve(folder()), owner = await enter(app, { password: 'correct horse battery' })
  expect((await post(app, 'screens', '', { name: 'x' })).statusCode).toBe(401)
  expect((await post(app, 'screens', owner, { name: 'x' }, {})).statusCode).toBe(403)
  expect((await post(app, 'screens', owner, { name: 'x' }, { origin: 'https://other.example' })).statusCode).toBe(403)
  for (const payload of [{ name: '' }, { name: 'x', view: 'a#b' }, { name: 'x', view: '//evil.example' }, { name: 'x', token: 'mine' }]) expect((await post(app, 'screens', owner, payload)).statusCode).toBe(400)
  expect((await app.inject({ url: '/api/manage/screens', headers: { host: HOST, cookie: owner } })).statusCode).toBe(401)
  for (const url of ['/%61pi/manage', '//api/manage', '/api/manage/']) expect([401, 404]).toContain((await app.inject({ url, headers: { host: HOST } })).statusCode)
  const { headers } = await app.inject({ url: '/api/health', headers: { host: HOST } })
  expect(headers['strict-transport-security']).toBe('max-age=31536000')
}, 20000)

it('makes no links that it could not keep, and none without a login', async () => {
  const app = await serve(undefined), owner = await enter(app, { password: 'correct horse battery' })
  expect((await post(app, 'screens', owner, { name: 'x' })).statusCode).toBe(404)
  expect((await state(app, owner)).access!.canAdd).toBe(false)
  const none = await serve(folder(), '')
  expect((await none.inject('/api/manage')).json<Management>()).toMatchObject({ advice: [expect.stringContaining('Nobody has to log in')] })
  expect((await none.inject({ method: 'POST', url: '/api/manage/screens', headers: { host: 'localhost', origin: 'http://localhost' }, payload: { name: 'x' } })).statusCode).toBe(404)
  expect((await none.inject('/api/health')).headers['strict-transport-security']).toBeUndefined()
}, 20000)

it('tells of a config that was refused, until a good one comes', async () => {
  const app = await serve(folder()), owner = await enter(app, { password: 'correct horse battery' })
  app.refusedConfig('bad: line 3\n\n  secret-looking: piece of the file')
  expect((await state(app, owner)).config.trouble!.text).toBe('bad: line 3')
  await app.replaceConfig(parseConfig(base + door))
  expect((await state(app, owner)).config.trouble).toBeUndefined()
}, 20000)

it('does not start over a damaged file, which may say that all logins were ended', async () => {
  const dir = folder(); writeFileSync(join(dir, 'access.json'), '{"screens":')
  await expect(new House(dir).load()).rejects.toThrow(/damaged/)
})

it('gives advice, worst first', () => {
  const day = 864e5, now = Date.parse('2026-01-31T00:00:00Z'), old = { name: 'Hall', open: 0, seen: new Date(now - 40 * day).toISOString() }
  const said = advise({ live: true, gate: { base: new URL('http://u.example'), openSummary: true }, screens: [old, { ...old, name: 'Open', open: 1 }, { name: 'Unknown', open: 0 }], disk: true, wrong: 9, freeBytes: 1 }, now)
  expect(said.map((s) => s.slice(0, 16))).toEqual(['The address in a', '9 wrong password', 'Less than 100 MB', 'Hall has not bee', 'The four numbers'])
  expect(advise({ live: false, screens: [], disk: false, wrong: 0 })).toEqual([])
})
