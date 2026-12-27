import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
import { z } from 'zod'

const text = z.string().trim().min(1)
const id = text.regex(/^[\w.-]+(?:\/[\w.-]+)*$/, 'Expected an ID such as media or media/player')
const body = z.strictObject({
  id, name: text, kind: z.enum(['vm', 'network', 'device', 'app', 'node']),
  description: text.optional(), url: z.httpUrl().optional(), icon: text.optional(),
  facts: z.record(text, z.union([text, z.number(), z.boolean()])).optional(),
  probe: z.strictObject({ host: text, port: z.int().min(1).max(65535)
    // OpenSSH counts bare connections as abuse and locks the source address out.
    .refine(port => port !== 22, 'Do not probe SSH: sshd penalises repeated connections without a login') }).optional(),
  cpuCores: z.number().nonnegative().optional(), memoryGb: z.number().nonnegative().optional(),
})
const schema = z.strictObject({
  title: text,
  refreshSeconds: z.number().positive().max(2147483).default(15),
  iconHosts: z.array(text.toLowerCase()).default([]),
  /** Where icons written as a path, such as /icons/app.png, are served: the address of Homepage. */
  iconBase: z.url({ protocol: /^https$/ }).optional(),
  kubernetes: z.strictObject({
    enabled: z.boolean().default(true),
    kubeconfig: text.transform(path => path === '~' ? homedir() :
      path.startsWith('~/') ? join(homedir(), path.slice(2)) : path).optional(),
    context: text.optional(), nodesSystem: id, defaultSystem: id,
    nodesRunOn: id.optional(),
    storageHosts: z.record(text, id).default({}),
    ignoreNamespaces: z.array(text).default([]),
    publicRoutes: z.array(text.regex(/^[^=\s]+=\S*$/, 'Expected annotation=value')).default([]),
    /** Looks for volumes that nobody copies. Listed as namespace/claim: those that something else copies, and those that may be lost. */
    volumeCopies: z.strictObject({ elsewhere: z.array(text).default([]), disposable: z.array(text).default([]) }).optional(),
    /** ConfigMap, as namespace/name, where server/scan.ts leaves what it finds. */
    findings: text.regex(/^[^/\s]+\/[^/\s]+$/, 'Expected namespace/name').optional(),
    ignoreWorkloads: z.array(text.regex(/^[^/\s]+\/[^/\s]+$/, 'Expected namespace/name')).default([]),
  }).optional(),
  vsphere: z.strictObject({
    url: z.url({ protocol: /^https$/ }), system: id, runsOn: id.optional(),
    /** Secret with `username` and `password`, written as mount/path. */
    secret: text.regex(/^[\w.-]+(?:\/[\w.-]+)+$/, 'Expected mount/path').optional(),
    /** Or a folder with the files `username` and `password`. */
    credentialsDir: text.optional(),
  }).refine(v => !v.secret !== !v.credentialsDir, 'Expected either secret or credentialsDir').optional(),
  unifi: z.strictObject({
    url: z.url({ protocol: /^https$/ }), site: text.default('default'), system: id,
    /** Body that stands for the gateway, if the config has one. */
    gateway: id.optional(),
    /** Secret with `api_key`, written as mount/path. */
    secret: text.regex(/^[\w.-]+(?:\/[\w.-]+)+$/, 'Expected mount/path').optional(),
    /** Or a folder with the file `api_key`. */
    credentialsDir: text.optional(),
  }).refine(v => !v.secret !== !v.credentialsDir, 'Expected either secret or credentialsDir').optional(),
  /** Prometheus or VictoriaMetrics, read without a login. */
  metrics: z.strictObject({ url: z.url({ protocol: /^https?$/ }) }).optional(),
  veeam: z.strictObject({
    url: z.url({ protocol: /^https$/ }), maxAgeHours: z.number().positive().default(48),
    /** Secret with `username` and `password`, written as mount/path. */
    secret: text.regex(/^[\w.-]+(?:\/[\w.-]+)+$/, 'Expected mount/path').optional(),
    /** Or a folder with the files `username` and `password`. */
    credentialsDir: text.optional(),
  }).refine(v => !v.secret !== !v.credentialsDir, 'Expected either secret or credentialsDir').optional(),
  /** The dashboard issue of Renovate on GitHub. */
  renovate: z.strictObject({
    repo: text.regex(/^[\w.-]+\/[\w.-]+$/, 'Expected owner/name'), dashboard: text.default('Dependency Dashboard'),
    /** Secret with `token`, written as mount/path. */
    secret: text.regex(/^[\w.-]+(?:\/[\w.-]+)+$/, 'Expected mount/path').optional(),
    /** Or a folder with the file `token`. */
    credentialsDir: text.optional(),
  }).refine(v => !v.secret !== !v.credentialsDir, 'Expected either secret or credentialsDir').optional(),
  /** A language model behind an OpenAI-compatible address, for questions about the homelab. It is sent what the map shows. */
  assistant: z.strictObject({
    url: z.url({ protocol: /^https?$/ }), model: text,
    /** The same or another model that thinks first: slower, asked for with a button. */
    deepModel: text.optional(),
    /** Secret with `key`, written as mount/path. */
    secret: text.regex(/^[\w.-]+(?:\/[\w.-]+)+$/, 'Expected mount/path').optional(),
    /** Or a folder with the file `key`. Without either, no key is sent. */
    credentialsDir: text.optional(),
  }).refine(v => !(v.secret && v.credentialsDir), 'Expected secret or credentialsDir, not both').optional(),
  /** Looks at the certificate of each address, once an hour. */
  certificates: z.boolean().default(false),
  /** Who may look. Without it everybody who reaches the server. */
  access: z.strictObject({
    /** The address that people open. A provider sends them back to it. */
    publicUrl: z.url({ protocol: /^https?$/ }).optional(),
    /** `password` in the secret, or a file of that name. */
    password: z.strictObject({ secret: text.regex(/^[\w.-]+(?:\/[\w.-]+)+$/, 'Expected mount/path').optional(), credentialsDir: text.optional() })
      .refine(v => !v.secret !== !v.credentialsDir, 'Expected either secret or credentialsDir').optional(),
    oidc: z.strictObject({
      /** Without encryption only on this same computer: the login could be taken on the way. */
      issuer: z.url().refine(u => /^https:/.test(u) || /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(`${u}/`), 'Expected https'),
      clientId: text, name: text.default('your account'), scopes: z.array(text).default(['openid', 'profile', 'email']), groupsClaim: text.default('groups'),
      /** `client_secret`. Neither for a public client. */
      secret: text.regex(/^[\w.-]+(?:\/[\w.-]+)+$/, 'Expected mount/path').optional(), credentialsDir: text.optional(),
      /** With a public provider, `everyone` is everyone in the world. */
      allow: z.union([z.literal('everyone'), z.strictObject({ groups: z.array(text).default([]), emails: z.array(text).default([]), subjects: z.array(text).default([]) })
        .refine(a => a.groups.length + a.emails.length + a.subjects.length > 0, 'Expected at least one group, email or subject')]),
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
  }).refine(a => a.password || a.oidc, 'Expected password, oidc or both').refine(a => new Set(a.kiosks.map(k => k.token)).size === a.kiosks.length, 'Each kiosk needs a token of its own').refine(a => !a.oidc || a.publicUrl, 'oidc needs publicUrl').optional(),
  openbao: z.strictObject({
    url: z.url({ protocol: /^https$/ }), keychain: text.optional(), tokenFile: text.optional(),
  }).refine(o => !o.keychain !== !o.tokenFile, 'Expected either keychain or tokenFile').optional(),
  systems: z.array(z.strictObject({
    id, name: text, tagline: z.string(), color: text.regex(/^#[\da-f]{6}$/i, 'Expected #rrggbb'),
    namespaces: z.array(text).default([]), bodies: z.array(body).default([]),
  })).min(1),
  links: z.array(z.strictObject({
    from: id, to: id, kind: z.enum(['runs-on', 'shares-storage', 'depends-on']), label: text.optional(),
  })).default([]),
}).superRefine(({ systems, kubernetes: k, vsphere, unifi, veeam, renovate, assistant, openbao, access }, ctx) => {
  if ((access?.password?.secret || access?.oidc?.secret) && !openbao) ctx.addIssue({ code: 'custom', path: ['openbao'], message: 'access takes its secrets from openbao' })
  if (renovate?.secret && !openbao) ctx.addIssue({ code: 'custom', path: ['openbao'], message: 'renovate takes its token from openbao' })
  if (assistant?.secret && !openbao) ctx.addIssue({ code: 'custom', path: ['openbao'], message: 'assistant takes its key from openbao' })
  if (veeam?.secret && !openbao) ctx.addIssue({ code: 'custom', path: ['openbao'], message: 'veeam takes its credentials from openbao' })
  if (vsphere?.secret && !openbao) ctx.addIssue({ code: 'custom', path: ['openbao'], message: 'vsphere takes its credentials from openbao' })
  if (unifi?.secret && !openbao) ctx.addIssue({ code: 'custom', path: ['openbao'], message: 'unifi takes its key from openbao' })
  if (unifi && !systems.some(s => s.id === unifi.system))
    ctx.addIssue({ code: 'custom', path: ['unifi', 'system'], message: 'Unknown system ID' })
  if (vsphere && !systems.some(s => s.id === vsphere.system))
    ctx.addIssue({ code: 'custom', path: ['vsphere', 'system'], message: 'Unknown system ID' })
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
  if (k?.enabled) {
    for (const field of ['nodesSystem', 'defaultSystem'] as const) {
      if (!systems.some(s => s.id === k[field]))
        ctx.addIssue({ code: 'custom', path: ['kubernetes', field], message: 'Unknown system ID' })
    }
    if (!k.kubeconfig && !process.env.KUBERNETES_SERVICE_HOST)
      ctx.addIssue({ code: 'custom', path: ['kubernetes', 'kubeconfig'], message: 'A kubeconfig is required outside a cluster' })
    if (!k.kubeconfig && k.context)
      ctx.addIssue({ code: 'custom', path: ['kubernetes', 'context'], message: 'A context requires an explicit kubeconfig' })
  }
})

export type Config = z.infer<typeof schema>
export type KubernetesConfig = NonNullable<Config['kubernetes']>

export function parseConfig(yaml: string): Config {
  const result = schema.safeParse(parse(yaml))
  if (!result.success) throw new Error(z.prettifyError(result.error))
  return result.data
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
      throw new Error(`${file}: ${error instanceof Error ? error.message : error}`)
    }
  }
}
