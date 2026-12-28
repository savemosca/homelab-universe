import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { parseConfig } from './config.ts'
import { buildServer } from './index.ts'
import { viewsSchema } from './views.ts'

const ends: (() => unknown)[] = []
afterEach(async () => { for (const end of ends.splice(0)) await end(); vi.unstubAllEnvs(); vi.restoreAllMocks() })
const view = (id: string, more = {}) => ({ id, name: id, ...more })

it('keeps views for all, in order, and lets only those who manage change them', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'views-')), host = 'u.example', origin = `https://${host}`
  vi.stubEnv('HISTORY_DIR', dir); vi.stubEnv('ALLOWED_HOSTS', host)
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  const serve = async () => { const app = await buildServer(parseConfig('title: x\nsystems: []\n')); ends.push(() => app.close()); await app.ready(); return app }
  const app = await serve(), code = log.mock.calls.map((c) => String(c[0])).find((l) => l.includes('give this code'))!.split(': ')[1]
  const post = (url: string, payload: object, cookie = '', from = origin) => app.inject({ method: 'POST', url: `/api/${url}`, headers: { host, 'x-forwarded-proto': 'https', origin: from, cookie }, payload })
  const jar = (r: Awaited<ReturnType<typeof post>>) => ([] as string[]).concat(r.headers['set-cookie'] ?? []).map((c) => c.split(';')[0]).join('; ')
  const get = (a: typeof app, cookie: string) => a.inject({ url: '/api/views', headers: { host, 'x-forwarded-proto': 'https', cookie } })
  // Nobody has to log in yet, so nobody is known to manage.
  expect((await post('manage/views', { views: [] })).statusCode).toBe(404)
  expect((await get(app, '')).json()).toEqual({ views: [], canKeep: false })
  const ada = jar(await post('setup', { code, name: 'Ada', password: 'correct horse battery' })), views = [view('b', { theme: 'aquarium', lens: 'data', boardId: 'node/a', note: 'Look' }), view('a')]
  await post('settings/users', { name: 'Bob', password: 'correct horse battery', role: 'viewer' }, ada)
  const bob = jar(await post('login', { name: 'Bob', password: 'correct horse battery' }))
  expect([(await post('manage/views', { views }, bob)).statusCode, (await post('manage/views', { views }, ada, 'https://evil.example')).statusCode, (await post('manage/views', { views }, ada)).statusCode]).toEqual([401, 403, 204])
  expect((await post('manage/views', { views: [view('a'), view('a')] }, ada)).statusCode).toBe(400)
  const { link } = (await post('manage/screens', { name: 'Wall', view: 'intro=off&view=b' }, ada)).json<{ link: string }>(), wall = jar(await post('login', { kiosk: link.split('kiosk=')[1] }))
  for (const who of [ada, bob, wall]) expect((await get(app, who)).json()).toEqual({ views, canKeep: true })
  expect((await get(app, '')).statusCode).toBe(401)
  await app.close()
  expect((await get(await serve(), ada)).json()).toMatchObject({ views })
}, 30000)

it('takes only what a view can be', () => {
  for (const bad of [view('x y'), view('a', { theme: '../x' }), view('a', { name: '' }), view('a', { more: 1 }), view('a', { note: 'x\ny' })]) expect(viewsSchema.safeParse([bad]).success).toBe(false)
})
