import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import type { SettingsState } from '../shared/settings.ts'
import { fixedIn, parseConfig, shown, withPanel } from './config.ts'
import { buildServer } from './index.ts'

const HOST = 'u.example', origin = `https://${HOST}`, PASS = 'correct horse battery', headers = { host: HOST, 'x-forwarded-proto': 'https' }
const folder = () => mkdtempSync(join(tmpdir(), 'settings-')), base = 'title: x\nsystems: []\n'
const ends: (() => unknown)[] = []
afterEach(async () => { for (const end of ends.splice(0)) await end(); vi.unstubAllEnvs(); vi.restoreAllMocks() })
async function serve(dir: string | undefined, yaml = base) {
  vi.stubEnv('HISTORY_DIR', dir); vi.stubEnv('ALLOWED_HOSTS', HOST)
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  log.mockClear()
  const app = await buildServer(parseConfig(yaml)); ends.push(() => app.close()); await app.ready()
  const code = log.mock.calls.map((c) => String(c[0])).find((l) => l.includes('give this code'))?.split(': ')[1] ?? ''
  const jar = (r: { headers: Record<string, unknown> }) => ([] as string[]).concat((r.headers['set-cookie'] ?? []) as string[]).map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=')).join('; ')
  const post = (url: string, cookie: string, payload: object = {}, from = origin) => app.inject({ method: 'POST', url: `/api/${url}`, headers: { ...headers, origin: from, cookie }, payload })
  const get = (url: string, cookie = '') => app.inject({ url: `/api/${url}`, headers: { ...headers, cookie } })
  return { app, code, post, get, state: async (cookie: string) => (await get('settings', cookie)).json<SettingsState>(), login: async (name: string, password = PASS) => jar(await post('login', '', { name, password })), first: async (name = 'Ada') => jar(await post('setup', '', { code, name, password: PASS })) }
}

it('lets whoever reads the log make the first user, and asks everybody to log in from then on', async () => {
  const dir = folder(), a = await serve(dir)
  expect((await a.get('universe')).statusCode).toBe(200)
  expect((await a.state('')).firstUser).toBe(true)
  expect((await a.post('setup', '', { code: 'guess', name: 'Eve', password: PASS })).statusCode).toBe(401)
  expect((await a.post('setup', '', { code: a.code, name: 'Eve', password: PASS }, 'https://evil.example')).statusCode).toBe(403)
  expect((await a.post('setup', '', { code: a.code, name: 'Ada', password: 'short' })).statusCode).toBe(400)
  // Nobody has come in, so nobody can add anybody.
  expect((await a.post('settings/users', '', { name: 'Eve', password: PASS, role: 'admin' })).statusCode).toBe(404)
  const ada = await a.first()
  expect([(await a.get('universe')).statusCode, (await a.get('settings')).statusCode, (await a.get('universe', ada)).statusCode]).toEqual([401, 401, 200])
  expect((await a.state(ada)).people).toMatchObject([{ name: 'Ada', role: 'admin', you: true }])
  expect((await a.post('setup', '', { code: a.code, name: 'Eve', password: PASS })).statusCode).toBe(404)
  const text = readFileSync(join(dir, 'settings.json'), 'utf8')
  expect(text).not.toContain(PASS)
  expect(statSync(join(dir, 'settings.json')).mode & 0o777).toBe(0o600)
  await a.app.close()
  const b = await serve(dir)
  expect(b.code).toBe('')
  expect([(await b.get('universe')).statusCode, (await b.get('universe', ada)).statusCode]).toEqual([401, 200])
  expect(await b.login('ADA')).not.toBe('')
  expect([await b.login('Ada', 'wrong wrong wrong'), await b.login('Nobody')]).toEqual(['', ''])
}, 30000)

it('ends the logins of a user whose password, right or place is taken, and keeps one administrator', async () => {
  const s = await serve(folder()), ada = await s.first(), id = async (name: string) => (await s.state(ada)).people.find((p) => p.name === name)!.id
  expect((await s.post('settings/users', ada, { name: 'Bob', password: PASS, role: 'viewer' })).statusCode).toBe(204)
  expect((await s.post('settings/users', ada, { name: 'bob', password: PASS, role: 'viewer' })).statusCode).toBe(409)
  let bob = await s.login('Bob')
  expect([(await s.get('universe', bob)).statusCode, (await s.get('settings', bob)).statusCode, (await s.get('manage', bob)).statusCode]).toEqual([200, 401, 401])
  expect((await s.post('settings/users/change', bob, { id: await id('Bob'), role: 'admin' })).statusCode).toBe(401)
  // The last one stays.
  for (const what of [{ role: 'viewer' }, { off: true }, { gone: true }]) expect((await s.post('settings/users/change', ada, { id: await id('Ada'), ...what })).statusCode).toBe(409)
  // A right counts at once, without another login.
  await s.post('settings/users/change', ada, { id: await id('Bob'), role: 'admin' })
  expect((await s.get('settings', bob)).statusCode).toBe(200)
  await s.post('settings/users/change', ada, { id: await id('Bob'), password: 'another long password' })
  expect((await s.get('universe', bob)).statusCode).toBe(401)
  bob = await s.login('Bob', 'another long password')
  expect((await s.post('me/password', bob, { old: PASS, password: 'a third long password' })).statusCode).toBe(401)
  const other = bob, changed = await s.post('me/password', bob, { old: 'another long password', password: 'a third long password' })
  expect([changed.statusCode, (await s.get('universe', other)).statusCode]).toEqual([204, 401])
  bob = await s.login('Bob', 'a third long password')
  await s.post('settings/users/change', ada, { id: await id('Bob'), off: true })
  expect([(await s.get('universe', bob)).statusCode, await s.login('Bob', 'a third long password')]).toEqual([401, ''])
  await s.post('settings/users/change', ada, { id: await id('Bob'), gone: true })
  expect((await s.state(ada)).people).toHaveLength(1)
}, 30000)

it('lets the config file win, shows what it says, and never opens what it has closed', async () => {
  const c = parseConfig('title: Filed\nsystems: []\naccess: { users: true, sessionHours: 5 }\n')
  const both = withPanel(c, { general: { title: 'Panel', sessionHours: 9, refreshSeconds: 77 }, users: true })
  expect([both.title, both.access!.sessionHours, both.refreshSeconds, fixedIn(both)]).toEqual(['Filed', 5, 77, ['title', 'sessionHours']])
  expect(shown(parseConfig('title: Filed\nsystems: []\n'))).toContainEqual(['title', 'Filed'])
  // The provider alone is a login too.
  const provider = { issuer: 'https://id.example', clientId: 'u', name: 'ID', scopes: ['openid'], groupsClaim: 'groups', allow: 'everyone' as const }
  expect(withPanel(parseConfig(base), { general: { publicUrl: origin }, provider, users: false }).access?.oidc?.clientId).toBe('u')

  // `users: true` and the file with them lost: closed, and the code makes a new first one.
  const s = await serve(folder(), 'title: Filed\nsystems: []\naccess: { users: true }\n')
  expect([(await s.get('universe')).statusCode, (await s.get('access')).json<object>()]).toEqual([401, expect.objectContaining({ needed: true, first: true })])
  const ada = await s.first()
  expect((await s.post('settings/general', ada, { title: 'Mine' })).statusCode).toBe(409)
  expect((await s.post('settings/general', ada, { publicUrl: 'https://elsewhere.example' })).statusCode).toBe(409)
  expect((await s.post('settings/general', ada, { publicUrl: origin, refreshSeconds: 60 })).statusCode).toBe(204)
  expect((await s.state(ada))).toMatchObject({ callback: `${origin}/api/oidc/callback`, fixed: ['title'], general: { title: 'Filed', refreshSeconds: 60 } })
}, 30000)

it('refuses a provider that does not answer, and keeps the client secret to itself', async () => {
  const s = await serve(folder()), ada = await s.first(), provider = { issuer: 'https://127.0.0.1:1', clientId: 'u', name: 'ID', scopes: ['openid'], groupsClaim: 'groups', allow: { groups: ['lab'], emails: [], subjects: [] } }
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  await s.post('settings/general', ada, { publicUrl: origin })
  expect((await s.post('settings/oidc', ada, { provider, secret: 's3cret' })).json()).toMatchObject({ trouble: expect.stringContaining('No OpenID Connect provider') as string })
  expect((await s.post('settings/oidc', ada, { provider: { ...provider, allow: { groups: [], emails: [], subjects: [] } } })).statusCode).toBe(400)
  expect((await s.post('settings/oidc', ada, { provider: { ...provider, issuer: 'http://id.example' } })).statusCode).toBe(400)
  const answer = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => Response.json({ issuer: new URL(String(url instanceof Request ? url.url : url)).origin, authorization_endpoint: 'https://id.example/auth', token_endpoint: 'https://id.example/token' }))
  const at = (issuer: string) => ({ ...provider, issuer })
  expect((await s.post('settings/oidc', ada, { provider: at('https://id.example'), secret: 's3cret' })).statusCode).toBe(204)
  expect((await s.get('settings', ada)).body).not.toContain('s3cret')
  expect((await s.state(ada)).provider).toMatchObject({ issuer: 'https://id.example', hasSecret: true })
  expect((await s.get('access')).json()).toMatchObject({ provider: 'ID', users: true })
  // The same client keeps it; it does not go along to another provider.
  await s.post('settings/oidc', ada, { provider: { ...at('https://id.example'), name: 'New' } })
  expect((await s.state(ada)).provider?.hasSecret).toBe(true)
  await s.post('settings/oidc', ada, { provider: at('https://thief.example') })
  expect((await s.state(ada)).provider?.hasSecret).toBe(false)
  expect((await s.get('universe', ada)).statusCode).toBe(200)
  answer.mockRestore()
}, 30000)

it('changes what a screen shows, tells it at once, and leaves its link alone', async () => {
  const s = await serve(folder()), ada = await s.first()
  await s.post('settings/general', ada, { publicUrl: origin })
  const token = (await s.post('manage/screens', ada, { name: 'Hall', view: 'intro=on&tour=wall&clean' })).json<{ link: string }>().link.split('=')[1]
  const made = await s.post('login', '', { kiosk: token }), screen = String((made.headers['set-cookie'] as string[])[0]).split(';')[0]
  const at = await s.app.listen({ port: 0, host: '127.0.0.1' }), port = (new URL(at)).port
  const { request } = await import('node:http')
  const heard = new Promise<string>((yes) => { const q = request({ port, path: '/api/events', headers: { ...headers, cookie: screen } }, (r) => { let all = ''; r.setEncoding('utf8').on('data', (d: string) => { all += d; if (all.includes('event: view')) { yes(all); q.destroy() } }) }); q.on('error', () => {}).end() })
  const id = (await s.get('manage', ada)).json<{ access: { screens: { id: string }[] } }>().access.screens[0].id
  await vi.waitFor(async () => expect((await s.get('manage', ada)).json<{ access: { screens: { open: number }[] } }>().access.screens[0].open).toBe(1))
  expect((await s.post('manage/screens/change', ada, { id, name: 'Kitchen', view: 'intro=off&night=22-7' })).statusCode).toBe(204)
  expect(await heard).toContain('event: view\ndata: "intro=off&night=22-7"')
  expect((await s.get('access', screen)).json()).toMatchObject({ name: 'Kitchen', kiosk: 'intro=off&night=22-7' })
  expect([(await s.post('manage/screens/reload', ada, { id })).statusCode, (await s.post('manage/screens/reload', ada, { id: 'other' })).statusCode, (await s.post('manage/screens/reload', screen, { id })).statusCode]).toEqual([204, 404, 401])
}, 30000)

it('does not start with settings that it cannot read', async () => {
  const dir = folder(); writeFileSync(join(dir, 'settings.json'), '{"users": 3}')
  await expect(serve(dir)).rejects.toThrow('damaged')
})
