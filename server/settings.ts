/**
 * What is set in the app and not in the config file: users, an identity provider, and a few general things. Passwords are kept as scrypt hashes.
 * The client secret has to be sent to the provider, so it is kept as it is, in a file that only the user of this server can read.
 */
import { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { z } from 'zod'
import { LEAST_PASSWORD, type Person, type Role } from '../shared/settings.ts'
import { Kept } from './kept.ts'

const name = z.string().trim().min(1).max(60).regex(/^[^\p{Cc}]+$/u)
export const password = z.string().min(LEAST_PASSWORD).max(200)
const words = z.array(z.string().trim().min(1).max(300)).max(50).default([])
const who = z.strictObject({ groups: words, emails: words, subjects: words }).refine((a) => a.groups.length + a.emails.length + a.subjects.length > 0, 'Name at least one group, address or subject')
export const providerSchema = z.strictObject({
  issuer: z.url({ protocol: /^https$/ }).max(500), clientId: z.string().trim().min(1).max(300), name: z.string().trim().min(1).max(60), scopes: words.refine((s) => s.includes('openid'), 'openid is needed'),
  groupsClaim: z.string().trim().min(1).max(100), allow: z.union([z.literal('everyone'), who]), manage: who.optional(),
})
export const generalSchema = z.strictObject({
  title: z.string().trim().min(1).max(100), refreshSeconds: z.number().min(5).max(86400), remoteIcons: z.boolean(), publicUrl: z.url({ protocol: /^https?$/ }).max(500), sessionHours: z.number().min(1).max(24 * 90), openSummary: z.boolean(),
}).partial()
export const newUser = z.strictObject({ name, password, role: z.enum(['admin', 'viewer']) })

const stored = z.object({
  /** Signs logins where the config file has no secret to make a key of. */
  key: z.string().default(() => randomBytes(32).toString('base64url')),
  users: z.array(z.object({ id: z.string(), name, hash: z.string(), role: z.enum(['admin', 'viewer']), off: z.boolean().default(false), at: z.string(), seen: z.string().optional() })).max(200).default([]),
  general: generalSchema.default({}),
  provider: providerSchema.optional(), clientSecret: z.string().optional(),
})
export type User = z.infer<typeof stored>['users'][number]

/** 32 MB and a tenth of a second for each: one at a time, so that many tries at once cannot fill the memory. */
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 2 ** 20 }
let turn: Promise<unknown> = Promise.resolve()
const stretch = (text: string, salt: Buffer) => { const done = turn.then(() => new Promise<Buffer>((yes, no) => scrypt(text.normalize('NFKC'), salt, 32, COST, (error, key) => (error ? no(error) : yes(key))))); turn = done.catch(() => {}); return done }
async function hashOf(text: string) { const salt = randomBytes(16); return `scrypt$${salt.toString('base64url')}$${(await stretch(text, salt)).toString('base64url')}` }
async function fits(text: string, hash: string) { const [, salt, key] = hash.split('$'); return timingSafeEqual(await stretch(text, Buffer.from(salt, 'base64url')), Buffer.from(key, 'base64url')) }
/** Checked against when there is no such user, so that the answer takes as long. */
const nobody = `scrypt$${randomBytes(16).toString('base64url')}$${randomBytes(32).toString('base64url')}`
const same = (a: string, b: string) => a.normalize('NFKC').toLowerCase() === b.normalize('NFKC').toLowerCase()

export class Settings {
  #kept: Kept<typeof stored>
  /** For the first user, told only in the log of the server. */
  readonly code = randomBytes(9).toString('base64url')
  constructor(dir?: string) { this.#kept = new Kept(dir, 'settings.json', stored) }
  async load() { await this.#kept.load(); return this }
  /** Whether the server could work with it. Asked before anything is kept: what stops the next start must never get into the file. */
  check?: (next: z.infer<typeof stored>) => void
  #change(next: (now: z.infer<typeof stored>) => z.infer<typeof stored>) {
    return this.#kept.change((now) => {
      const then = next(now)
      try { this.check?.(then) } catch (error) { throw new Refusal(`That does not go together with the rest: ${(error as Error).message.replaceAll('✖ ', '').slice(0, 300)}`) }
      return then
    })
  }
  /** Logins that this key signs have to outlive a restart. */
  async keepKey() { if (this.canKeep && !this.#kept.written) await this.#kept.change((now) => now).catch((error: NodeJS.ErrnoException) => { console.warn(`HISTORY_DIR cannot be written (${error.code ?? 'unknown error'}): all logins end with the next restart`) }) }
  get canKeep() { return !!this.#kept.dir }
  get now() { return this.#kept.now }
  get users(): User[] { return this.#kept.now.users }
  user(id: string | undefined) { return id === undefined ? undefined : this.users.find((u) => u.id === id && !u.off) }
  /** Of a login: another password, and those made with the old one end. */
  mark(user: User) { return createHash('sha256').update(user.hash).digest('base64url').slice(0, 22) }
  people(you?: string): Person[] { return this.users.map(({ id, name, role, off, at, seen }) => ({ id, name, role, off, at, seen, ...(id === you && { you: true }) })) }

  async login(name: string, text: string): Promise<User | undefined> {
    const user = this.users.find((u) => !u.off && same(u.name, name))
    return (await fits(text.slice(0, 200), user?.hash ?? nobody)) && user ? this.user(user.id) : undefined
  }
  seen(id: string) { void this.#edit(id, (u) => ({ ...u, seen: new Date().toISOString() })).catch(() => {}) }

  #edit(id: string, how: (u: User) => User) { return this.#change((now) => ({ ...now, users: now.users.map((u) => (u.id === id ? how(u) : u)) })) }
  /** `first`: only while there is nobody. Asked in turn, so that two at once do not both become the first. */
  async add({ name, password, role }: z.infer<typeof newUser>, first = false): Promise<User> {
    const user: User = { id: randomUUID(), name, hash: await hashOf(password), role, off: false, at: new Date().toISOString() }
    await this.#change((now) => {
      if (first && now.users.length) throw new Refusal('There is a user already.')
      if (now.users.some((u) => same(u.name, name))) throw new Refusal('There is somebody by that name already.')
      if (now.users.length >= 200) throw new Refusal('There are as many users as there can be.')
      return { ...now, users: [...now.users, user] }
    })
    return user
  }
  async setPassword(id: string, text: string) { const hash = await hashOf(text); await this.#edit(id, (u) => ({ ...u, hash })) }
  /** `spare`: somebody else could still manage, by the config or through the provider. */
  async change(id: string, what: { role?: Role; off?: boolean; gone?: true }, spare: boolean) {
    await this.#change((now) => {
      const users = now.users.flatMap((u) => (u.id !== id ? [u] : what.gone ? [] : [{ ...u, ...(what.role && { role: what.role }), ...(what.off !== undefined && { off: what.off }) }]))
      if (!spare && !users.some((u) => u.role === 'admin' && !u.off)) throw new Refusal('This is the last one who may change anything here. Make another administrator first.')
      return { ...now, users }
    })
  }
  setGeneral(general: z.infer<typeof generalSchema>) { return this.#change((now) => ({ ...now, general: { ...now.general, ...general } })) }
  /** Without a new secret the old one stays, but only for the same client at the same provider: it must not be sent elsewhere. */
  setProvider(provider: z.infer<typeof providerSchema> | undefined, secret?: string, spare = true) {
    return this.#change((now) => {
      if (!spare && !provider?.manage && !now.users.some((u) => u.role === 'admin' && !u.off)) throw new Refusal('Nobody could change anything here any more. Make an administrator first.')
      if (!provider) return { ...now, provider: undefined, clientSecret: undefined }
      const same = now.provider?.issuer === provider.issuer && now.provider.clientId === provider.clientId
      return { ...now, provider, clientSecret: secret || (same ? now.clientSecret : undefined) }
    })
  }
}
/** Said to whoever asked, in these words. */
export class Refusal extends Error {}
