/**
 * Who may look. Without `access` in the config everybody may, which is right on one's own computer or behind a proxy that
 * asks for a login. With it, a password, or an identity provider that speaks OpenID Connect, or both.
 *
 * The page itself holds nothing about the homelab and is always served; everything under /api is not.
 */
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import * as oidc from 'openid-client'
import type { AccessState } from '../shared/access.ts'
import type { Universe } from '../shared/universe.ts'
import type { Config } from './config.ts'
import type { House } from './house.ts'
import type { SecretStore } from './openbao.ts'
import type { Settings as Panel } from './settings.ts'

type Settings = NonNullable<Config['access']>
export interface Session { name: string; until: number; /** When it was made. */ at?: number; /** The mark of its token, for a screen on a wall. */ kiosk?: string; /** Why this one may look after the map: the password, or the mark of the rule that said so. */ manage?: string; /** One of the users made here, and the mark of the password that was given. */ user?: string; mark?: string; /** The provider that sent them. */ idp?: string }

const HOUR = 36e5, TRIES = 8, WINDOW = 6e4
/** Browsers keep a cookie for 400 days at most. It is renewed each time the page opens. */
const KIOSK_HOURS = 24 * 400
/** All that a screen on a wall may ask for. */
const forKiosks = new Set(['/api/universe', '/api/views', '/api/music', '/api/music/playlist/:id', '/api/music/song/:id', '/api/events', '/api/summary', '/api/icon/:id', '/api/models', '/api/models/:name'])
/** Asked for by the page before anybody has come in, and by whatever watches the server. */
const open = new Set(['/api/health', '/api/access', '/api/login', '/api/logout', '/api/oidc/start', '/api/oidc/callback', '/api/setup'])
const managing = (at: string) => at.startsWith('/api/manage') || at.startsWith('/api/settings')
const same = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest())

export function cookiesOf(header = ''): Record<string, string> {
  return Object.fromEntries(header.split(';').flatMap((c) => { const i = c.indexOf('='); return i > 0 ? [[c.slice(0, i).trim(), c.slice(i + 1).trim()]] : [] }))
}
/** Text that only this server can have written, and that ends by itself. `use` keeps one kind from passing for another. */
export const seal = (key: Buffer, use: string, data: object) => { const body = Buffer.from(JSON.stringify(data)).toString('base64url'); return `${body}.${createHmac('sha256', key).update(`${use}.${body}`).digest('base64url')}` }
export function unseal<T extends { until: number }>(key: Buffer, use: string, text: string | undefined, now = Date.now()): T | undefined {
  const [body, mark, more] = text?.split('.') ?? []
  if (!body || !mark || more !== undefined || !same(mark, createHmac('sha256', key).update(`${use}.${body}`).digest('base64url'))) return
  try { const data = JSON.parse(Buffer.from(body, 'base64url').toString()) as T; return data.until > now ? data : undefined } catch { return }
}

const list = (value: unknown) => (Array.isArray(value) ? value.filter((x) => typeof x === 'string') : typeof value === 'string' ? [value] : [])
/** Whether the provider's word about somebody is enough. An address counts only if the provider has checked it. */
export function allowed(claims: Record<string, unknown>, { allow, groupsClaim }: Pick<NonNullable<Settings['oidc']>, 'allow' | 'groupsClaim'>): boolean {
  if (allow === 'everyone') return true
  const email = claims.email_verified === true && typeof claims.email === 'string' ? claims.email.toLowerCase() : undefined
  return allow.subjects.includes(String(claims.sub)) || (!!email && allow.emails.some((e) => e.toLowerCase() === email)) || list(claims[groupsClaim]).some((g) => allow.groups.includes(g))
}

export const markOf = (token: string) => `sha256:${createHash('sha256').update(token).digest('hex')}`
/** What a screen that anybody may walk past does not get to see. */
export const forScreens = (u: Universe): Universe => ({ ...u, assistant: undefined, systems: u.systems.map((s) => ({ ...s, bodies: s.bodies.map(({ risk: _, unscanned: __, ...b }) => b) })) })

async function secretOf({ credentialsDir, secret }: { credentialsDir?: string; secret?: string }, field: string, store?: SecretStore) {
  if (credentialsDir) return (await readFile(join(credentialsDir, field), 'utf8')).trim()
  if (secret) return (await store!.read(secret)).data[field]
}

/** Reads its secrets once: a wrong or missing one must stop the start, not lock everybody out later or let them in. */
export async function gate(settings: Settings | undefined, store?: SecretStore, house?: House, panel?: Panel, fromPanel = false) {
  if (!settings) return
  const { password: byPassword, oidc: provider, publicUrl, sessionHours, kiosks } = settings
  const password = byPassword && await secretOf(byPassword, 'password', store)
  if (byPassword && (password?.length ?? 0) < 12) throw new Error('access.password: the password is missing or shorter than 12 characters')
  const client = provider && (fromPanel ? panel?.now.clientSecret : await secretOf(provider, 'client_secret', store)), filed = fromPanel ? undefined : provider
  if (provider && (provider.credentialsDir || provider.secret) && !client) throw new Error('access.oidc: client_secret is missing')
  // From the secrets, so that logins outlive a restart, and end when a secret changes.
  // Those of the config file only: a provider that is set in the app must not throw out every screen.
  const root = [password, filed && client].filter((x) => !!x).join('\n'), key = root ? scryptSync(root, `universe ${filed?.issuer ?? ''} ${filed?.clientId ?? ''}`, 32) : panel ? scryptSync(panel.now.key, 'universe', 32) : randomBytes(32)
  if (!root) await panel?.keepKey()
  const idp = provider && createHash('sha256').update(`${provider.issuer} ${provider.clientId}`).digest('base64url').slice(0, 22)
  const base = publicUrl ? new URL(publicUrl) : undefined, back = base && new URL('/api/oidc/callback', base).href
  let found: Promise<oidc.Configuration> | undefined
  const discover = () => (found ??= oidc.discovery(new URL(provider!.issuer), provider!.clientId, client, client ? undefined : oidc.None(), { timeout: 10, ...(provider!.issuer.startsWith('http:') && { execute: [oidc.allowInsecureRequests] }) })
    // Asked again next time.
    .catch((error: unknown) => { found = undefined; throw error }))
  let wrong: number[] = []
  // A login remembers which rule let it manage. Another rule in the config, and it has to log in again for that.
  const rule = provider?.manage && createHash('sha256').update(JSON.stringify([provider.issuer, provider.clientId, provider.groupsClaim, provider.manage])).digest('hex')

  const secure = (r: FastifyRequest) => (base ? base.protocol === 'https:' : r.headers['x-forwarded-proto'] === 'https')
  const named = (r: FastifyRequest, name: string) => `${secure(r) ? '__Host-' : ''}universe-${name}`
  const put = (r: FastifyRequest, name: string, value: string, seconds: number) => `${named(r, name)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure(r) ? '; Secure' : ''}`
  const enter = (r: FastifyRequest, reply: FastifyReply, name: string, { kiosk, ...more }: Pick<Session, 'kiosk' | 'manage' | 'user' | 'mark' | 'idp'> = {}, hours = kiosk ? KIOSK_HOURS : sessionHours) => reply.header('Set-Cookie', [put(r, 'session', seal(key, 'session', { name: name.slice(0, 80), at: Date.now(), until: Date.now() + hours * HOUR, ...(kiosk && { kiosk }), ...more }), hours * 3600), put(r, 'flow', '', 0)])
  /** A screen comes in only while the config still has it. */
  const screens = () => [...kiosks, ...(house?.screens ?? [])]
  const screenOf = (s?: Session) => (s?.kiosk ? screens().find((k) => k.token === s.kiosk) : undefined)
  const sessionOf = (r: FastifyRequest) => { const s = unseal<Session>(key, 'session', cookiesOf(r.headers.cookie)[named(r, 'session')]); return !s || (s.kiosk ? !screenOf(s) : ended(s) || !stands(s)) ? undefined : s }
  /** A user who was removed or has another password, or a provider that was changed, ends its logins at once. */
  const stands = (s: Session) => { if (s.user === undefined) return s.idp === undefined || s.idp === idp; const u = panel?.user(s.user); return !!u && s.mark === panel!.mark(u) }
  const ended = (s: Session) => !!house?.closedAt && (s.at ?? 0) <= Date.parse(house.closedAt)
  const manages = (s?: Session) => !!s && !s.kiosk && (s.user !== undefined ? panel?.user(s.user)?.role === 'admin' : !!s.manage && (s.manage === 'password' ? !!password : s.manage === rule))

  return {
    sessionOf,
    host: base?.hostname,
    base,
    fixed: kiosks,
    onePassword: !!password,
    fromProvider: !!provider,
    /** Somebody other than the users made here may manage. */
    spare: !!password || !!rule,
    admit: (r: FastifyRequest, reply: FastifyReply, user: { id: string; name: string }) => enter(r, reply, user.name, { user: user.id, mark: panel!.mark(panel!.user(user.id)!) }),
    openSummary: settings.openSummary,
    /** By the route that will answer, not by the address: `/%61pi` is `/api` too. What nobody answers is only the page. */
    passes: (r: FastifyRequest) => { const at = r.routeOptions.url; return at === undefined ? !r.url.startsWith('/api') : !at.startsWith('/api') || open.has(at) || (settings.openSummary && at === '/api/summary') || ((s) => !!s && (s.kiosk ? forKiosks.has(at) : !managing(at) || manages(s)))(sessionOf(r)) },
    isScreen: (r: FastifyRequest) => !!sessionOf(r)?.kiosk,
    state: (r: FastifyRequest, reply: FastifyReply): AccessState => { const s = sessionOf(r), screen = screenOf(s); if (screen) { enter(r, reply, screen.name, { kiosk: screen.token }); house?.visit(screen.token) } return { ...(screen && { kiosk: screen.view }), needed: true, password: !!password || !!panel?.users.length, ...(panel?.users.length && { users: true }), ...(!password && !provider && panel && !panel.users.length && { first: true }), ...(s?.user !== undefined && { own: true }), ...(provider && { provider: provider.name }), ...(s && { name: screen?.name ?? s.name }), ...(manages(s) && { manage: true }) } },
    async password(r: FastifyRequest, reply: FastifyReply) {
      const now = Date.now(), { password: given, name, kiosk } = (r.body ?? {}) as { password?: unknown; name?: unknown; kiosk?: unknown }
      // Long and random, so it cannot be guessed, and a wrong one takes no try from the password.
      if (typeof kiosk === 'string') { const mark = markOf(kiosk), screen = screens().find((k) => k.token === mark); if (screen) house?.visit(mark); return screen ? enter(r, reply, screen.name, { kiosk: screen.token }).code(204).send() : reply.code(401).send() }
      wrong = wrong.filter((t) => now - t < WINDOW)
      // Counted for all together: behind a proxy everybody has the same address.
      if (wrong.length >= TRIES) return reply.code(429).header('Retry-After', '60').send()
      // Counted before it is checked, which takes a moment: many at once must not all slip through.
      wrong.push(now)
      const who = typeof name === 'string' ? name.trim().slice(0, 80) : ''
      if (typeof given === 'string' && who && panel) {
        const user = await panel.login(who, given)
        if (user) { wrong.splice(wrong.indexOf(now), 1); panel.seen(user.id); house?.note('login', user.name); return enter(r, reply, user.name, { user: user.id, mark: panel.mark(user) }).code(204).send() }
      } else if (password && typeof given === 'string' && same(given, password)) {
        wrong.splice(wrong.indexOf(now), 1); house?.note('login', 'Owner')
        return enter(r, reply, 'Owner', { manage: 'password' }).code(204).send()
      }
      house?.note('wrong-password', who || undefined)
      return reply.code(401).send()
    },
    async start(r: FastifyRequest, reply: FastifyReply) {
      if (!provider) return reply.code(404).send()
      const verifier = oidc.randomPKCECodeVerifier(), state = oidc.randomState(), nonce = oidc.randomNonce()
      try {
        const to = oidc.buildAuthorizationUrl(await discover(), { redirect_uri: back!, scope: provider.scopes.join(' '), code_challenge: await oidc.calculatePKCECodeChallenge(verifier), code_challenge_method: 'S256', state, nonce })
        return reply.header('Set-Cookie', put(r, 'flow', seal(key, 'flow', { verifier, state, nonce, until: Date.now() + 6e5 }), 600)).redirect(to.href)
      } catch (error) { return failed(reply, 'unreachable', error) }
    },
    async callback(r: FastifyRequest, reply: FastifyReply) {
      const flow = provider && unseal<{ verifier: string; state: string; nonce: string; until: number }>(key, 'flow', cookiesOf(r.headers.cookie)[named(r, 'flow')])
      if (!flow) return failed(reply, 'expired')
      try {
        // The address as the provider was told it, whatever a proxy has made of it.
        const here = new URL(back!); here.search = new URL(r.url, base).search
        const config = await discover(), tokens = await oidc.authorizationCodeGrant(config, here, { pkceCodeVerifier: flow.verifier, expectedState: flow.state, expectedNonce: flow.nonce, idTokenExpected: true })
        const claims = tokens.claims() as Record<string, unknown>
        // Some providers tell groups and addresses only when asked.
        // Each answer is judged by itself: the address of one and the check of the other do not make a checked address.
        const may = (who: Record<string, unknown>) => !!provider.manage && allowed(who, { allow: provider.manage, groupsClaim: provider.groupsClaim }), inside = allowed(claims, provider)
        const ask = async () => await oidc.fetchUserInfo(config, tokens.access_token, String(claims.sub)) as Record<string, unknown>
        // Whoever is in already does not stay out because the second answer fails.
        const more = !config.serverMetadata().userinfo_endpoint ? undefined : !inside ? await ask() : provider.manage && !may(claims) ? await ask().catch(() => undefined) : undefined
        const name = String(claims.preferred_username ?? more?.preferred_username ?? claims.name ?? more?.name ?? claims.email ?? claims.sub)
        if (!inside && !(more && allowed(more, provider))) { house?.note('refused', name); return failed(reply, 'refused') }
        house?.note('login', name)
        return enter(r, reply, name, { idp, ...((may(claims) || (more && may(more))) && { manage: rule }) }).redirect('/')
      } catch (error) { return failed(reply, 'failed', error) }
    },
    leave: (r: FastifyRequest, reply: FastifyReply) => reply.header('Set-Cookie', put(r, 'session', '', 0)).code(204).send(),
  }
}
export type Gate = NonNullable<Awaited<ReturnType<typeof gate>>>

/** Back to the page, which says it in words. What went wrong is for the log, without what was sent. */
function failed(reply: FastifyReply, why: 'unreachable' | 'expired' | 'refused' | 'failed', error?: unknown) {
  if (error) console.warn(`Login ${why}: ${(error as { code?: string }).code ?? (error instanceof Error ? error.message : 'unknown error')}`)
  return reply.redirect(`/?login=${why}`)
}

/** The gate may change with the config, so it is asked for at each request. */
export function accessRoutes(app: FastifyInstance, gateNow: () => Gate | undefined) {
  app.get('/api/access', async (r, reply) => reply.header('Cache-Control', 'no-store').send(gateNow()?.state(r, reply) ?? { needed: false } satisfies AccessState))
  app.post('/api/login', { bodyLimit: 4096 }, async (r, reply) => gateNow()?.password(r, reply) ?? reply.code(404).send())
  app.post('/api/logout', { bodyLimit: 1024 }, async (r, reply) => gateNow()?.leave(r, reply) ?? reply.code(404).send())
  app.get('/api/oidc/start', async (r, reply) => gateNow()?.start(r, reply) ?? reply.code(404).send())
  app.get('/api/oidc/callback', async (r, reply) => gateNow()?.callback(r, reply) ?? reply.code(404).send())
}
