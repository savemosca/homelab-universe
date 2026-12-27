/**
 * What a source of the map is. A folder here with an `index.ts` that exports one by default is all it takes: its
 * `id` becomes a section of the config, checked by its `schema`. See docs/writing-a-source.md.
 * A source takes only types from config.ts and snapshot.ts: both wait for all sources, and would wait for ever.
 */
import { z } from 'zod'
import type { Body, Link, Universe } from '../../shared/universe.ts'
import type { Catalogue } from '../catalogue.ts'
import type { Config } from '../config.ts'
import type { Credentials, Secret } from '../openbao.ts'
import { Trouble } from '../trouble.ts'

/** The map while it is put together, anew at every reading. */
export interface Draft {
  /** Everything so far: what earlier sources found is there to be completed. */
  readonly bodies: Body[]
  /** New ones. One whose ID is taken is left out, and said so beside the source. */
  add(bodies: Body[]): void
  link(links: Link[]): void
  find(id: string): Body | undefined
  /** What is not about one body. */
  whole: Partial<Pick<Universe, 'power' | 'shield' | 'stores' | 'streakDays' | 'scan'>>
  /** Images and package names of an app, by its ID: for sources that know of updates. */
  runs: Map<string, { images: string[]; names: string[] }>
}
/** Writes what was read onto the map. It runs again with the last good reading while the source does not answer, so it must not change what it holds. May return a remark for the reader. */
export type Change = (draft: Draft) => string | void

export interface Lab {
  /** The parts of the config that belong to no source. */
  config: Config
  catalogue: Catalogue
  /** The fields of a login, given as in `credentials` below. Asked for at every login, so that new ones work at once. */
  secrets(settings: Credentials, ...fields: string[]): Promise<Secret>
  /** Keeps the token of the secret store alive. */
  renew(): void
  /** The system that claims a namespace, or else the first. */
  place(namespace?: string): string
}
export interface Reader {
  /** Reads, and changes nothing out there. Give `signal` to every request. */
  read(signal: AbortSignal): Promise<Change>
  /** Milliseconds between two readings. Without it, every refresh of the map. */
  every?: number
  /** Old readings are worse than none, as with a battery or an attack. */
  forget?: boolean
}
export interface Source<S = unknown> {
  /** Name of its folder, and of its section in the config. */
  id: string
  name: string
  /** Lower ones write first: 10 finds things, 50 completes what others found, 90 looks at the finished map. */
  order: number
  schema: z.ZodType<S>
  /** Fields that name a system, checked against the config. Without one, things go to the first system. */
  systems?(settings: S): Record<string, string | undefined>
  /** Where its pictures come from, besides the usual catalogues. */
  iconHosts?: string[]
  open(settings: S, lab: Lab): Reader
}
/** Where things go that name no system. No namespace can have such a name. */
export const MACHINES = '_machines', firstSystem = (config: Pick<Config, 'systems'>) => config.systems[0]?.id ?? MACHINES
/** Keeps the type of the settings between `schema` and `open`. */
export const source = <S>(s: Source<S>): Source => s as unknown as Source

export const text = z.string().trim().min(1)
export const id = text.regex(/^[\w.-]+(?:\/[\w.-]+)*$/, 'Expected an ID such as media or media/player')
export const address = z.url({ protocol: /^https?$/ }).refine((u) => { const { username, password } = new URL(u); return !username && !password }, 'Keep names and passwords out of addresses')
export const secure = z.url({ protocol: /^https$/ }).refine((u) => { const { username, password } = new URL(u); return !username && !password }, 'Keep names and passwords out of addresses')
/** Spread into the schema of a source that logs in: a folder with one file for each field, or a secret in OpenBao or Vault. */
export const credentials = { secret: text.regex(/^[\w.-]+(?:\/[\w.-]+)+$/, 'Expected mount/path').optional(), credentialsDir: text.optional() }
export const oneOf = (v: Credentials) => !v.secret !== !v.credentialsDir
export const ONE = 'Expected either credentialsDir or secret'

/** A body with everything that a theme expects, so that a source names only what it knows. */
export const makeBody = (b: Pick<Body, 'id' | 'systemId' | 'kind' | 'name'> & Partial<Body>): Body => ({ status: 'unknown', restarts: 0, moons: [], volumes: [], schedules: [], facts: [], ...b })

/** JSON from another program, in a size that a homelab can have, and never from another address than the one asked. */
export async function getJson<T>(who: string, url: URL | string, init: RequestInit & { signal: AbortSignal }, limit = 32 * 2 ** 20): Promise<T> {
  const reply = await fetch(url, { redirect: 'error', ...init }).catch(() => { throw new Trouble(`${who} is not answering`) })
  if (reply.status === 401 || reply.status === 403) { await reply.body?.cancel(); throw new Trouble(`${who} refused the credentials`) }
  if (!reply.ok) { await reply.body?.cancel(); throw new Trouble(`${who} answered ${reply.status}`) }
  const parts: Uint8Array[] = []
  let size = 0
  for await (const part of reply.body ?? []) { size += part.length; if (size > limit) throw new Trouble(`${who} sent too much`); parts.push(part) }
  try { return JSON.parse(Buffer.concat(parts).toString()) as T } catch { throw new Trouble(`${who} sent something else`) }
}
