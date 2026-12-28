import { mkdtempSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { generateKeyPairSync, sign } from 'node:crypto'
import { afterEach, expect, it } from 'vitest'
import { allowed, forScreens, markOf, seal, unseal } from './access.ts'
import { demo } from './demo.ts'
import { parseConfig } from './config.ts'
import { buildServer } from './index.ts'

const base = `title: x
systems: [{ id: a, name: A, tagline: '', color: '#ffffff', bodies: [{ id: box, name: Box, kind: vm }] }]
`
const dir = (files: Record<string, string>) => { const d = mkdtempSync(join(tmpdir(), 'access-')); for (const [k, v] of Object.entries(files)) writeFileSync(join(d, k), v); return d }
const cookieOf = (r: { headers: Record<string, unknown> }) => ([] as string[]).concat(r.headers['set-cookie'] as string[]).map((c) => c.split(';')[0]).join('; ')
const ends: (() => unknown)[] = []
afterEach(async () => { for (const end of ends.splice(0)) await end() })
const serve = async (yaml: string) => { const app = await buildServer(parseConfig(base + yaml)); ends.push(() => app.close()); await app.ready(); return app }

it('asks for a password, and shows nothing without it', async () => {
  const app = await serve(`access: { password: { credentialsDir: ${dir({ password: 'correct horse battery\n' })} } }`)
  for (const url of ['/api/universe', '/api/events', '/api/history', '/api/history/1', '/api/icon/box', '/api/summary', '/api/universe?x=/api/health', '/api/nothing']) expect((await app.inject(url)).statusCode, url).toBe(401)
  expect((await app.inject('/api/health')).statusCode).toBe(200)
  expect((await app.inject('/api/access')).json()).toEqual({ needed: true, password: true })
  const login = (password: string, headers = {}) => app.inject({ method: 'POST', url: '/api/login', payload: { password }, headers })
  expect((await login('correct horse battery', { origin: 'https://evil.example' })).statusCode).toBe(403)
  expect((await login('wrong')).statusCode).toBe(401)
  const fine = await login('correct horse battery'), cookie = cookieOf(fine)
  expect(fine.statusCode).toBe(204)
  expect(String(fine.headers['set-cookie'])).toMatch(/HttpOnly; SameSite=Lax/)
  expect((await app.inject({ url: '/api/universe', headers: { cookie } })).statusCode).toBe(200)
  expect((await app.inject({ url: '/api/universe', headers: { cookie: cookie.replace(/.(?=;|$)/, 'x') } })).statusCode).toBe(401)
  for (let i = 0; i < 7; i++) await login('wrong')
  expect((await login('correct horse battery')).statusCode).toBe(429)
}, 15000)

it('is not talked past by another spelling of an address', async () => {
  const app = await serve(`access: { password: { credentialsDir: ${dir({ password: 'correct horse battery' })} } }`)
  for (const url of ['/%61pi/universe', '/%61%70%69/history', '//api/universe', '/API/universe', '/api%2Funiverse', '/./api/universe', '/api/universe/']) {
    const r = await app.inject(url)
    expect([url, r.statusCode === 401 || r.statusCode === 404, r.body.includes('Box')]).toEqual([url, true, false])
  }
})

it('does not lose its login to a config that is empty or has none, and drops watchers cleanly', async () => {
  expect(() => parseConfig('')).toThrow(/empty/)
  const access = `access: { password: { credentialsDir: ${dir({ password: 'correct horse battery' })} } }`, app = await serve(access), at = await app.listen({ port: 0 })
  const cookie = cookieOf(await app.inject({ method: 'POST', url: '/api/login', payload: { password: 'correct horse battery' } }))
  const live = await fetch(`${at}/api/events`, { headers: { cookie, 'accept-encoding': 'gzip' } })
  await expect(app.replaceConfig(parseConfig(base))).rejects.toThrow(/access/)
  expect((await app.inject('/api/universe')).statusCode).toBe(401)
  await app.replaceConfig(parseConfig(base + access))
  expect(await live.text()).toContain('event: universe')
})

it('refuses settings that would let people in by mistake', async () => {
  expect(() => parseConfig(`${base}access: {}`)).toThrow(/password, oidc or both/)
  const client = 'issuer: https://id.example, clientId: u'
  expect(() => parseConfig(`${base}access: { publicUrl: https://u.example, oidc: { ${client} } }`)).toThrow(/allow/)
  expect(() => parseConfig(`${base}access: { publicUrl: https://u.example, oidc: { ${client}, allow: {} } }`)).toThrow(/at least one/)
  expect(() => parseConfig(`${base}access: { oidc: { ${client}, allow: everyone } }`)).toThrow(/publicUrl/)
  expect(() => parseConfig(`${base}access: { publicUrl: https://u.example, oidc: { issuer: http://id.example, clientId: u, allow: everyone } }`)).toThrow(/https/)
  await expect(buildServer(parseConfig(`${base}access: { password: { credentialsDir: ${dir({ password: 'short' })} } }`))).rejects.toThrow(/12 characters/)
})

it('believes an address only if the provider has checked it', () => {
  const rules = { groupsClaim: 'groups', allow: { groups: ['lab'], emails: ['me@example.com'], subjects: ['42'] } } as unknown as Parameters<typeof allowed>[1]
  expect(allowed({ sub: '1', email: 'ME@example.com', email_verified: true }, rules)).toBe(true)
  expect(allowed({ sub: '1', email: 'me@example.com' }, rules)).toBe(false)
  expect(allowed({ sub: '1', groups: ['other', 'lab'] }, rules)).toBe(true)
  expect(allowed({ sub: '42' }, rules)).toBe(true)
  expect(allowed({ sub: '1', groups: 'labs' }, rules)).toBe(false)
  const key = Buffer.alloc(32, 1), flow = seal(key, 'flow', { until: Date.now() + 1000 })
  expect([unseal(key, 'flow', flow) !== undefined, unseal(key, 'session', flow), unseal(key, 'flow', flow, Date.now() + 2000), unseal(key, 'flow', 'a.b.c')]).toEqual([true, undefined, undefined, undefined])
})

it('lets in those whom an OpenID Connect provider knows, and only in answer to its own question', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }), part = (x: object) => Buffer.from(JSON.stringify(x)).toString('base64url')
  let nonce = '', groups = ['lab'], asked = new URLSearchParams()
  const server = createServer((q, s) => {
    const issuer = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, json = (x: object) => s.setHeader('content-type', 'application/json').end(JSON.stringify(x))
    if (q.url === '/.well-known/openid-configuration') return json({ issuer, authorization_endpoint: `${issuer}/auth`, token_endpoint: `${issuer}/token`, jwks_uri: `${issuer}/keys`, response_types_supported: ['code'], id_token_signing_alg_values_supported: ['RS256'], subject_types_supported: ['public'] })
    if (q.url === '/keys') return json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k', alg: 'RS256', use: 'sig' }] })
    let body = ''
    q.on('data', (d) => { body += d }).on('end', () => {
      asked = new URLSearchParams(body)
      const now = Math.floor(Date.now() / 1000), claims = `${part({ alg: 'RS256', kid: 'k' })}.${part({ iss: issuer, aud: 'universe', sub: '7', preferred_username: 'ada', groups, nonce, iat: now, exp: now + 60 })}`
      json({ access_token: 't', token_type: 'bearer', id_token: `${claims}.${sign('sha256', Buffer.from(claims), privateKey).toString('base64url')}` })
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); ends.push(() => server.close())
  const app = await serve(`access: { publicUrl: 'https://u.example', oidc: { issuer: 'http://127.0.0.1:${(server.address() as AddressInfo).port}', clientId: universe, name: Lab ID, credentialsDir: ${dir({ client_secret: 's3cret' })}, allow: { groups: [lab] }, manage: { groups: [boss] } } }`)
  const headers = { host: 'u.example' }
  const go = async () => {
    const start = await app.inject({ url: '/api/oidc/start', headers }), to = new URL(start.headers.location!)
    nonce = to.searchParams.get('nonce')!
    expect([to.searchParams.get('code_challenge_method'), to.searchParams.get('redirect_uri')]).toEqual(['S256', 'https://u.example/api/oidc/callback'])
    return { cookie: cookieOf(start), state: to.searchParams.get('state')! }
  }
  const back = (cookie: string, state: string) => app.inject({ url: `/api/oidc/callback?code=c&state=${state}`, headers: { ...headers, cookie } })
  expect((await app.inject({ url: '/api/access', headers })).json()).toEqual({ needed: true, password: false, provider: 'Lab ID' })
  const one = await go(), fine = await back(one.cookie, one.state)
  expect(fine.headers.location).toBe('/')
  expect(String(fine.headers['set-cookie'])).toMatch(/__Host-universe-session=.*Secure/)
  expect(asked.get('code_verifier')).toMatch(/.{43}/)
  expect((await app.inject({ url: '/api/access', headers: { ...headers, cookie: cookieOf(fine) } })).json()).toEqual({ needed: true, password: false, provider: 'Lab ID', name: 'ada' })
  expect((await app.inject({ url: '/api/manage', headers: { ...headers, cookie: cookieOf(fine) } })).statusCode).toBe(401)
  groups = ['lab', 'boss']
  const chief = await go(), let_in = await back(chief.cookie, chief.state)
  expect((await app.inject({ url: '/api/access', headers: { ...headers, cookie: cookieOf(let_in) } })).json().manage).toBe(true)
  expect((await app.inject({ url: '/api/manage', headers: { ...headers, cookie: cookieOf(let_in) } })).statusCode).toBe(200)
  // Without its cookie, with the state of another, with the nonce of another, and in no group that counts.
  const two = await go()
  expect((await back('', two.state)).headers.location).toBe('/?login=expired')
  expect((await back(two.cookie, 'other')).headers.location).toBe('/?login=failed')
  nonce = 'other'; expect((await back(two.cookie, two.state)).headers.location).toBe('/?login=failed')
  const three = await go(); groups = ['guests']
  expect((await back(three.cookie, three.state)).headers.location).toBe('/?login=refused')
}, 15000)

it('opens a link for a screen, which only looks, and closes it when the config drops it', async () => {
  const password = `password: { credentialsDir: ${dir({ password: 'correct horse battery' })} }`, screen = (token: string) => `access: { ${password}, kiosks: [{ name: Hall, token: '${markOf(token)}' }] }`
  const app = await serve(screen('abc')), login = (kiosk: string) => app.inject({ method: 'POST', url: '/api/login', payload: { kiosk } })
  expect((await login('abd')).statusCode).toBe(401)
  expect((await login(markOf('abc'))).statusCode).toBe(401)
  const cookie = cookieOf(await login('abc')), get = async (url: string) => (await app.inject({ url, headers: { cookie } })).statusCode
  const state = await app.inject({ url: '/api/access', headers: { cookie } })
  expect(state.json()).toMatchObject({ name: 'Hall', kiosk: 'tour=wall&clean' })
  expect(String(state.headers['set-cookie'])).toMatch(/Max-Age=34560000/)
  expect([await get('/api/universe'), await get('/api/history'), await get('/api/history/1'), await get('/api/icon/missing'), await get('/api/models'), await get('/api/models/missing')]).toEqual([200, 401, 401, 404, 200, 404])
  expect((await app.inject({ method: 'POST', url: '/api/ask', headers: { cookie }, payload: { question: 'x', turns: [] } })).statusCode).toBe(401)
  await app.replaceConfig(parseConfig(base + screen('other')))
  expect(await get('/api/universe')).toBe(401)
}, 15000)

it('keeps holes from a screen', () => {
  const u = demo(), risky = (x: typeof u) => x.systems.flatMap((s) => s.bodies).filter((b) => b.risk).length
  expect(risky(u)).toBeGreaterThan(0)
  expect([risky(forScreens(u)), forScreens(u).assistant]).toEqual([0, undefined])
})
