import { existsSync, readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { z } from 'zod'
import type { General, Provider } from '../shared/settings.ts'
import { sources } from './sources/index.ts'
import { credentials, id, text, type Source } from './sources/source.ts'

const body = z.strictObject({
  id, name: text, kind: z.enum(['vm', 'network', 'device', 'app', 'node']),
  description: text.optional(), url: z.httpUrl().optional(), icon: text.optional(),
  facts: z.record(text, z.union([text, z.number(), z.boolean()])).optional(),
  probe: z.strictObject({ host: text, port: z.int().min(1).max(65535)
    // OpenSSH counts bare connections as abuse and locks the source address out.
    .refine(port => port !== 22, 'Do not probe SSH: sshd penalises repeated connections without a login') }).optional(),
  /** ID of the machine under it. */
  runsOn: id.optional(),
  cpuCores: z.number().nonnegative().optional(), memoryGb: z.number().nonnegative().optional(),
})
/** Without a `url` it is at the address of the chat model, and takes the same key. With one it has a key of its own, or none. */
const speechModel = { model: text, url: z.url({ protocol: /^https?$/ }).optional(), ...credentials }
const ownKey = (v: { url?: string; secret?: string; credentialsDir?: string }) => !(v.secret && v.credentialsDir) && (!!v.url || !(v.secret || v.credentialsDir))
const OWN_KEY = 'Expected one of secret and credentialsDir at most, and only with a url'
const base = z.strictObject({
  title: text.default('My homelab'),
  /** Shorter than this, the readings would overtake each other. */
  refreshSeconds: z.number().min(5).max(2147483).default(15),
  iconHosts: z.array(text.toLowerCase()).default([]),
  /** Where icons written as a path, such as /icons/app.png, are served: the address of Homepage. */
  iconBase: z.url({ protocol: /^https$/ }).optional(),
  /** Whether pictures of products may be fetched from public catalogues. Nothing about the homelab is sent for them. */
  remoteIcons: z.boolean().default(true),
  /** A language model behind an OpenAI-compatible address, for questions about the homelab. It is sent what the map shows. */
  assistant: z.strictObject({
    url: z.url({ protocol: /^https?$/ }), model: text,
    /** The same or another model that thinks first: slower, asked for with a button. */
    deepModel: text.optional(),
    /** `key`. Without either, no key is sent. */
    ...credentials,
    /** Models that hear a question and read out the answer, each where it runs. Without them there is only text. */
    speech: z.strictObject({
      listen: z.strictObject({
        ...speechModel,
        /** The language of the questions, such as `it`. Without it the model guesses. */
        language: text.regex(/^[a-z]{2,3}$/, 'Expected a code such as "it"').optional(),
      }).refine(ownKey, OWN_KEY).optional(),
      speak: z.strictObject({
        ...speechModel, voice: text,
        /** Another voice for a theme, by its id, such as `aquarium`. */
        voices: z.record(text, text).optional(),
      }).refine(ownKey, OWN_KEY).optional(),
    }).refine(v => v.listen || v.speak, 'Expected listen, speak or both').optional(),
  }).refine(v => !(v.secret && v.credentialsDir), 'Expected secret or credentialsDir, not both').optional(),
  /** Music from elsewhere. `themes` says what goes with a theme, by its id: a station, or the name of a playlist. */
  music: z.strictObject({
    /** Streams that the browser opens itself. */
    stations: z.array(z.strictObject({ name: text.max(60), url: z.url({ protocol: /^https$/ }), page: z.url({ protocol: /^https$/ }).optional(), theme: text.optional() })).max(40).default([]),
    /** Navidrome, or another server that speaks Subsonic: `username` and `password`. */
    navidrome: z.strictObject({ url: z.url({ protocol: /^https?$/ }), ...credentials, /** Names. Without them all that this user sees. */ playlists: z.array(text).optional(), themes: z.record(text, text).optional() })
      .refine(v => !v.secret !== !v.credentialsDir, 'Expected either secret or credentialsDir').optional(),
    /** Speakers of the house: `token`. */
    musicAssistant: z.strictObject({ url: z.url({ protocol: /^https?$/ }), ...credentials, /** Names. Without them all. */ players: z.array(text).optional(), themes: z.record(text, text).optional() })
      .refine(v => !v.secret !== !v.credentialsDir, 'Expected either secret or credentialsDir').optional(),
  }).optional(),
  /** Who may look. Without it everybody who reaches the server. */
  access: z.strictObject({
    /** The address that people open. A provider sends them back to it. */
    publicUrl: z.url({ protocol: /^https?$/ }).optional(),
    /** Users are made in the app. Said here, nobody comes in without a login even when the file that holds them is lost. */
    users: z.literal(true).optional(),
    /** `password` in the secret, or a file of that name. */
    password: z.strictObject(credentials)
      .refine(v => !v.secret !== !v.credentialsDir, 'Expected either secret or credentialsDir').optional(),
    oidc: z.strictObject({
      /** Without encryption only on this same computer: the login could be taken on the way. */
      issuer: z.url().refine(u => /^https:/.test(u) || /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(`${u}/`), 'Expected https'),
      clientId: text, name: text.default('your account'), scopes: z.array(text).default(['openid', 'profile', 'email']), groupsClaim: text.default('groups'),
      /** `client_secret`. Neither for a public client. */
      ...credentials,
      /** With a public provider, `everyone` is everyone in the world. */
      allow: z.union([z.literal('everyone'), z.strictObject({ groups: z.array(text).default([]), emails: z.array(text).default([]), subjects: z.array(text).default([]) })
        .refine(a => a.groups.length + a.emails.length + a.subjects.length > 0, 'Expected at least one group, email or subject')]),
      /** Who of them may also make links for screens and end logins. Nobody, unless it is said. */
      manage: z.strictObject({ groups: z.array(text).default([]), emails: z.array(text).default([]), subjects: z.array(text).default([]) })
        .refine(a => a.groups.length + a.emails.length + a.subjects.length > 0, 'Expected at least one group, email or subject').optional(),
    }).refine(v => !(v.secret && v.credentialsDir), 'Expected secret or credentialsDir, not both').refine(v => v.scopes.includes('openid'), 'scopes must have openid').optional(),
    /** Links for screens on a wall, made with `node server/kiosk.ts`. They only look, and see no holes, no past and no chat. */
    kiosks: z.array(z.strictObject({
      name: text.max(60), token: text.regex(/^sha256:[\da-f]{64}$/, 'Expected the line that server/kiosk.ts prints, not the token itself'),
      /** What the screen opens on, as in the address. */
      view: text.regex(/^[\w:=&-]+$/, 'Expected something like tour=wall&clean').default('tour=wall&clean'),
    })).default([]),
    sessionHours: z.number().positive().max(24 * 90).default(24 * 7),
    /** Lets a dashboard read the few numbers of /api/summary without a login. */
    openSummary: z.boolean().default(false),
  }).refine(a => a.password || a.oidc || a.users, 'Expected password, oidc or both, or users: true').refine(a => new Set(a.kiosks.map(k => k.token)).size === a.kiosks.length, 'Each kiosk needs a token of its own').refine(a => !a.oidc || a.publicUrl, 'oidc needs publicUrl').optional(),
  openbao: z.strictObject({
    url: z.url({ protocol: /^https$/ }), keychain: text.optional(), tokenFile: text.optional(),
  }).refine(o => !o.keychain !== !o.tokenFile, 'Expected either keychain or tokenFile').optional(),
  systems: z.array(z.strictObject({
    id, name: text, tagline: z.string(), color: text.regex(/^#[\da-f]{6}$/i, 'Expected #rrggbb'),
    namespaces: z.array(text).default([]), bodies: z.array(body).default([]),
  })).default([]),
  links: z.array(z.strictObject({
    from: id, to: id, kind: z.enum(['runs-on', 'shares-storage', 'depends-on']), label: text.optional(),
  })).default([]),
})
/** Each source adds a section of its own, under its ID. */
const schema = z.strictObject({ ...base.shape, ...Object.fromEntries(sources.map(s => [s.id, s.schema.optional()])) }).superRefine((whole, ctx) => {
  const config = whole as Config, { systems, assistant, openbao, access } = config
  const vaulted = (who: string, settings: unknown) => { if ((settings as { secret?: string } | undefined)?.secret && !openbao) ctx.addIssue({ code: 'custom', path: ['openbao'], message: `${who} takes its credentials from openbao` }) }
  vaulted('access', access?.password); vaulted('access', access?.oidc); vaulted('music.navidrome', config.music?.navidrome); vaulted('music.musicAssistant', config.music?.musicAssistant); vaulted('assistant', assistant); vaulted('assistant.speech.listen', assistant?.speech?.listen); vaulted('assistant.speech.speak', assistant?.speech?.speak)
  for (const s of sources) {
    const settings = settingsOf(config, s)
    if (settings === undefined) continue
    vaulted(s.id, settings)
    for (const [field, value] of Object.entries(s.systems?.(settings) ?? {})) if (value && !systems.some(s => s.id === value)) ctx.addIssue({ code: 'custom', path: [s.id, field], message: 'Unknown system ID' })
  }
  function unique(values: string[], field: string) {
    const seen = new Set<string>()
    for (const value of values) {
      if (seen.has(value)) ctx.addIssue({ code: 'custom', message: `Duplicate ${field} "${value}"` })
      seen.add(value)
    }
  }
  unique(systems.map(s => s.id), 'system ID')
  unique(systems.flatMap(s => s.namespaces), 'namespace')
  unique(systems.flatMap(s => s.bodies.map(b => b.id)), 'body ID')
})

export type Config = z.infer<typeof base> & Record<string, unknown>
/** The section of a source, unless it is absent or switched off. */
export function settingsOf(config: Config, { id }: Pick<Source, 'id'>) {
  const settings = config[id]
  return settings === false || (settings as { enabled?: boolean } | undefined)?.enabled === false ? undefined : settings
}

/** What was set in the app. The file wins over it, field by field. */
export interface Panel { general: Partial<General>; provider?: Provider; users: boolean }
const raws = new WeakMap<Config, Record<string, unknown>>()
const HERE = ['title', 'refreshSeconds', 'remoteIcons'] as const, DOOR = ['publicUrl', 'sessionHours', 'openSummary'] as const
/** The same file, with what was set in the app added again. */
export const withPanel = (config: Config, panel: Panel) => build(raws.get(config)!, panel)
export function fixedIn(config: Config): (keyof General | 'oidc')[] {
  const raw = raws.get(config)!, door = (raw.access ?? {}) as Record<string, unknown>
  return [...HERE.filter(k => raw[k] !== undefined), ...DOOR.filter(k => door[k] !== undefined), ...(door.oidc !== undefined ? ['oidc' as const] : [])]
}
/** For reading only: every section of the file but the long ones. The file holds no secrets, only where they are; a login inside an address is left out all the same. */
export function shown(config: Config): [string, string][] {
  const out: [string, string][] = [], plain = (v: string) => v.replace(/(\w:\/\/)[^/@\s]*@/g, '$1…@')
  const walk = (path: string, v: unknown, deep = 0) => {
    if (v === null || v === undefined) return
    if (Array.isArray(v)) return void (v.every(x => typeof x !== 'object') ? out.push([path, plain(v.join(', '))]) : deep < 4 ? v.slice(0, 30).forEach((x, i) => { walk(`${path}[${i}]`, x, deep + 1) }) : 0)
    if (typeof v === 'object') { if (deep < 5) for (const [k, x] of Object.entries(v)) walk(path ? `${path}.${k}` : k, x, deep + 1); return }
    out.push([path, plain(String(v as string | number | boolean))])
  }
  const { systems, links, ...rest } = raws.get(config)!
  walk('', rest)
  if (Array.isArray(systems)) out.push(['systems', String(systems.length)])
  if (Array.isArray(links)) out.push(['links', String(links.length)])
  return out.slice(0, 200)
}

export function parseConfig(yaml: string): Config {
  const read: unknown = parse(yaml)
  // Editors empty a file before they write it, and an empty config would have no login.
  if (read === null || read === undefined) throw new Error('The file is empty')
  return build(read as Record<string, unknown>)
}
function build(read: Record<string, unknown>, panel?: Panel): Config {
  const result = schema.safeParse(panel ? merged(read, panel) : read)
  if (!result.success) throw new Error(z.prettifyError(result.error))
  const config = result.data as Config
  raws.set(config, read)
  config.links.push(...config.systems.flatMap(s => s.bodies.flatMap(b => b.runsOn ? [{ from: b.id, to: b.runsOn, kind: 'runs-on' as const }] : [])))
  return config
}

function merged(raw: Record<string, unknown>, { general, provider, users }: Panel) {
  const take = (keys: readonly (keyof General)[]) => Object.fromEntries(keys.flatMap(k => (general[k] === undefined ? [] : [[k, general[k]]])))
  const file = raw.access as Record<string, unknown> | undefined, door = { ...take(DOOR), ...file }
  // A provider sends people back to an address, and is of no use without one.
  const oidc = provider && door.publicUrl !== undefined && door.oidc === undefined ? { oidc: provider } : {}
  return { ...take(HERE), ...raw, ...((file || users || 'oidc' in oidc) && { access: { ...door, ...oidc, ...(users && { users: true }) } }) }
}

const candidates = () => process.env.UNIVERSE_CONFIG ? [process.env.UNIVERSE_CONFIG] : ['config/universe.local.yaml', 'config/universe.yaml']
/** The file in use, to watch for changes. */
export const configFile = () => process.env.DEMO === '1' ? undefined : candidates().find(existsSync)

export function loadConfig(): Config | undefined {
  if (process.env.DEMO === '1') return
  const path = process.env.UNIVERSE_CONFIG
  for (const file of candidates()) {
    try {
      return parseConfig(readFileSync(file, 'utf8'))
    } catch (error) {
      if (!path && (error as NodeJS.ErrnoException).code === 'ENOENT') continue
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new Error(`There is no config at ${file}. Write one, or start with DEMO=1 to look around.`)
      throw new Error(`${file}: ${error instanceof Error ? error.message : error}`)
    }
  }
}
