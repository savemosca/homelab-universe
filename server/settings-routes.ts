/** Users, the identity provider and the general settings, as the app shows and changes them. `access.ts` has let in only those who may. */
import { timingSafeEqual, createHash } from 'node:crypto'
import type { FastifyInstance, FastifyReply } from 'fastify'
import * as oidc from 'openid-client'
import { z } from 'zod'
import type { General, SettingsState } from '../shared/settings.ts'
import type { Gate } from './access.ts'
import { fixedIn, shown, type Config } from './config.ts'
import type { House } from './house.ts'
import { generalSchema, newUser, password, providerSchema, Refusal, type Settings } from './settings.ts'

interface Parts {
  settings: Settings; house: House
  gate(): Gate | undefined
  /** The file and what was set here, together. */
  config(): Config | undefined
  /** Works with what was just set. `whole`: also the map itself, not only its door. */
  apply(whole?: boolean): Promise<void>
}
const digest = (s: string) => createHash('sha256').update(s).digest()
const changing = z.strictObject({ id: z.string().max(80), role: z.enum(['admin', 'viewer']).optional(), off: z.boolean().optional(), gone: z.literal(true).optional(), password: password.optional() })
const providing = z.strictObject({ provider: providerSchema.nullable(), secret: z.string().trim().max(1000).optional() })

/** Whether there is a provider at this address that this server can talk to. */
async function reach(issuer: string, clientId: string) {
  try { await oidc.discovery(new URL(issuer), clientId, undefined, oidc.None(), { timeout: 10 }) } catch (error) {
    console.warn(`Provider not reached: ${(error as { code?: string }).code ?? (error as Error).message}`)
    throw new Refusal('No OpenID Connect provider answers at that address, or it calls itself by another. Compare it with the issuer in its /.well-known/openid-configuration.')
  }
}

export function settingsRoutes(app: FastifyInstance, { settings, house, gate, config, apply }: Parts) {
  /** What may be told is told; the rest is for the log. */
  const attempt = async (reply: FastifyReply, work: () => Promise<unknown>) => {
    try { await work() } catch (error) {
      if (error instanceof Refusal) return reply.code(409).send({ trouble: error.message })
      console.error(`Setting not kept: ${(error as NodeJS.ErrnoException).code ?? (error as Error).message}`)
      return reply.code(500).send({ trouble: 'That could not be kept. The log of the server says why.' })
    }
    return reply.code(204).send()
  }
  const bad = (reply: FastifyReply, error: z.ZodError) => reply.code(400).send({ trouble: z.prettifyError(error).replaceAll('✖ ', '').slice(0, 300) })
  const nameOf = (id: string) => settings.users.find((u) => u.id === id)?.name

  app.get('/api/settings', async (request, reply): Promise<SettingsState> => {
    const c = config(), door = gate(), access = c?.access, { provider, clientSecret } = settings.now, fixed = c ? fixedIn(c) : [], filed = fixed.includes('oidc')
    const now = filed ? access?.oidc : provider, base = access?.publicUrl ?? settings.now.general.publicUrl
    reply.header('Cache-Control', 'no-store')
    return {
      canKeep: !!c && settings.canKeep, fixed, onePassword: !!door?.onePassword, firstUser: !!c && settings.canKeep && !settings.users.length && !door?.spare && !door?.fromProvider,
      general: { title: c?.title ?? 'Demo', refreshSeconds: c?.refreshSeconds ?? 15, remoteIcons: c?.remoteIcons ?? true, publicUrl: base ?? '', sessionHours: access?.sessionHours ?? settings.now.general.sessionHours ?? 168, openSummary: access?.openSummary ?? settings.now.general.openSummary ?? false },
      people: door ? settings.people(door.sessionOf(request)?.user) : [],
      ...(now && door && { provider: { issuer: now.issuer, clientId: now.clientId, name: now.name, scopes: now.scopes, groupsClaim: now.groupsClaim, allow: now.allow, manage: now.manage, hasSecret: filed ? !!(access!.oidc!.credentialsDir || access!.oidc!.secret) : !!clientSecret } }),
      ...(base && { callback: new URL('/api/oidc/callback', base).href }),
      // Without a login anybody might read this.
      ...(c && door && { file: shown(c) }),
    }
  })

  let tries: number[] = []
  app.post('/api/setup', { bodyLimit: 2048 }, async (request, reply) => {
    const now = Date.now(), asked = z.strictObject({ code: z.string().max(60), name: newUser.shape.name, password }).safeParse(request.body), door = gate()
    if (!config() || !settings.canKeep || settings.users.length || door?.spare || door?.fromProvider) return reply.code(404).send()
    tries = tries.filter((t) => now - t < 60000)
    if (tries.length >= 8) return reply.code(429).header('Retry-After', '60').send({ trouble: 'Too many tries. Wait a minute.' })
    if (!asked.success) return bad(reply, asked.error)
    if (!timingSafeEqual(digest(asked.data.code.trim()), digest(settings.code))) { tries.push(now); return reply.code(401).send({ trouble: 'That is not the code.' }) }
    let made: { id: string; name: string } | undefined
    try { made = await settings.add({ name: asked.data.name, password: asked.data.password, role: 'admin' }, true); await apply() } catch (error) {
      console.error(`No first user: ${(error as Error).message}`)
      return reply.code(error instanceof Refusal ? 409 : 500).send({ trouble: error instanceof Refusal ? error.message : 'That could not be kept. The log of the server says why.' })
    }
    house.note('user-added', made.name, made.name); settings.seen(made.id)
    return gate()!.admit(request, reply, made).code(204).send()
  })

  // From here on somebody has come in: without a login there is nobody to do any of it.
  const by = (request: Parameters<Gate['sessionOf']>[0]) => gate()?.sessionOf(request)
  app.post('/api/settings/general', { bodyLimit: 4096 }, async (request, reply) => {
    const who = by(request), asked = generalSchema.safeParse(request.body)
    if (!who || !settings.canKeep) return reply.code(404).send()
    if (!asked.success) return bad(reply, asked.error)
    const fixed = fixedIn(config()!), names = Object.keys(asked.data) as (keyof General)[]
    if (names.some((n) => fixed.includes(n))) return reply.code(409).send({ trouble: 'The config file decides that.' })
    // Another address, and the cookie of this very page might not be sent any more: nobody could get back in to correct it.
    if (asked.data.publicUrl && new URL(asked.data.publicUrl).origin !== request.headers.origin) return reply.code(409).send({ trouble: 'Open the map at that address first, and set it there. So it is sure to work.' })
    return attempt(reply, async () => {
      await settings.setGeneral(asked.data)
      await apply(['title', 'refreshSeconds', 'remoteIcons'].some((n) => names.includes(n as keyof General)))
      house.note('settings-changed', who.name, names.join(', '))
    })
  })
  app.post('/api/settings/users', { bodyLimit: 2048 }, async (request, reply) => {
    const who = by(request), asked = newUser.safeParse(request.body)
    if (!who || !settings.canKeep) return reply.code(404).send()
    if (!asked.success) return bad(reply, asked.error)
    return attempt(reply, async () => { await settings.add(asked.data); await apply(); house.note('user-added', who.name, asked.data.name) })
  })
  app.post('/api/settings/users/change', { bodyLimit: 2048 }, async (request, reply) => {
    const who = by(request), asked = changing.safeParse(request.body)
    if (!who) return reply.code(404).send()
    if (!asked.success) return bad(reply, asked.error)
    const { id, password: fresh, ...what } = asked.data, name = nameOf(id)
    if (!name) return reply.code(404).send()
    return attempt(reply, async () => {
      if (fresh) await settings.setPassword(id, fresh)
      if (Object.keys(what).length) await settings.change(id, what, !!gate()?.spare)
      await apply()
      house.note(what.gone ? 'user-removed' : fresh ? 'password-changed' : 'user-changed', who.name, name)
    })
  })
  app.post('/api/settings/oidc', { bodyLimit: 16 * 1024 }, async (request, reply) => {
    const who = by(request), asked = providing.safeParse(request.body), c = config()
    if (!who || !settings.canKeep) return reply.code(404).send()
    if (!asked.success) return bad(reply, asked.error)
    if (fixedIn(c!).includes('oidc')) return reply.code(409).send({ trouble: 'The config file decides that.' })
    const { provider, secret } = asked.data
    return attempt(reply, async () => {
      if (provider && !c!.access?.publicUrl) throw new Refusal('Set the address of the map first, under General: the provider sends people back to it.')
      if (provider) await reach(provider.issuer, provider.clientId)
      await settings.setProvider(provider ?? undefined, secret, !!gate()?.onePassword)
      await apply()
      house.note('settings-changed', who.name, provider ? 'identity provider' : 'identity provider removed')
    })
  })
  let wrong: number[] = []
  app.post('/api/me/password', { bodyLimit: 2048 }, async (request, reply) => {
    const who = by(request), user = settings.user(who?.user), now = Date.now(), asked = z.strictObject({ old: z.string().max(200), password }).safeParse(request.body)
    if (!user) return reply.code(404).send()
    if (!asked.success) return bad(reply, asked.error)
    wrong = wrong.filter((t) => now - t < 60000)
    if (wrong.length >= 8) return reply.code(429).header('Retry-After', '60').send({ trouble: 'Too many tries. Wait a minute.' })
    wrong.push(now)
    if (!await settings.login(user.name, asked.data.old)) return reply.code(401).send({ trouble: 'The old password is not right.' })
    wrong.splice(wrong.indexOf(now), 1)
    try { await settings.setPassword(user.id, asked.data.password); await apply() } catch (error) { console.error(`Password not kept: ${(error as NodeJS.ErrnoException).code ?? 'unknown error'}`); return reply.code(500).send({ trouble: 'That could not be kept. The log of the server says why.' }) }
    house.note('password-changed', user.name)
    // All other logins of this person have ended. This one goes on.
    return gate()!.admit(request, reply, user).code(204).send()
  })
}
