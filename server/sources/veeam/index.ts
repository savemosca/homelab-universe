import type { Body } from '../../../shared/universe.ts'
import { z } from 'zod'
import { Trouble } from '../../trouble.ts'
import { credentials, ONE, oneOf, secure, source, type Lab } from '../source.ts'

const schema = z.strictObject({
  url: secure, maxAgeHours: z.number().positive().default(48),
  /** `username` and `password`. */
  ...credentials,
}).refine(oneOf, ONE)

export interface Saved { name: string; at?: string; failed: boolean }
type Page<T> = { data: T[] }
const EVERY = 10 * 60000

/** The newest restore point of each machine, and whether its latest run failed. */
export function gather(objects: { name: string; lastRunFailed?: boolean; restorePointsCount?: number }[], points: { name: string; creationTime: string }[]): Saved[] {
  const all = new Map<string, Saved>()
  const get = (name: string) => { const key = name.toLowerCase(); return all.get(key) ?? all.set(key, { name, failed: false }).get(key)! }
  for (const o of objects) get(o.name).failed ||= !!o.lastRunFailed
  for (const p of points) { const s = get(p.name); if (!s.at || Date.parse(p.creationTime) > Date.parse(s.at)) s.at = new Date(p.creationTime).toISOString() }
  return [...all.values()]
}

/** Reads what Veeam has saved, and nothing else. Logs in every ten minutes and out again. */
function collector(config: z.infer<typeof schema>, lab: Lab) {
  /** Version of the credentials that were refused: using them again could lock the account. */
  let refused: string | undefined
  const call = (path: string, init: RequestInit = {}) => fetch(new URL(path, config.url), { ...init, headers: { 'x-api-version': '1.3-rev1', ...init.headers }, redirect: 'error', signal: AbortSignal.timeout(15000) })
    .catch(() => { throw new Trouble('Veeam is not answering') })
  return async (): Promise<Saved[]> => {
    const { data: { username, password }, version } = await lab.secrets(config, 'username', 'password')
    if (version === refused) throw new Trouble('login refused; waiting for new credentials')
    const reply = await call('/api/oauth2/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'password', username, password }) })
    if (reply.status === 400 || reply.status === 401) { refused = version; throw new Trouble('login refused; waiting for new credentials') }
    if (!reply.ok) throw new Trouble(`login answered ${reply.status}`)
    const headers = { authorization: `Bearer ${(await reply.json() as { access_token: string }).access_token}` }
    try {
      const get = async <T>(path: string) => { const r = await call(path, { headers }); if (!r.ok) throw new Trouble(`Veeam answered ${r.status}`); return (await r.json() as Page<T>).data }
      return gather(...await Promise.all([get<{ name: string }>('/api/v1/backupObjects?limit=500'), get<{ name: string; creationTime: string }>('/api/v1/restorePoints?limit=500&orderColumn=CreationTime&orderAsc=false')]))
    } finally { await call('/api/oauth2/logout', { method: 'POST', headers }).catch(() => {}) }
  }
}

/** A copy older than this many hours does not protect any more. */
export function mergeBackups(bodies: Body[], list: Saved[], maxAgeHours: number, now = Date.now()) {
  const saved = new Map(list.map(s => [s.name.toLowerCase(), s]))
  for (const b of bodies) {
    if (b.kind !== 'vm') continue
    const s = saved.get((b.facts.find(f => f.label === 'VM')?.value ?? b.name).toLowerCase())
    // Another source may know of a better one.
    if (s && !b.backup?.good) b.backup = { at: s.at, failed: s.failed, good: !s.failed && !!s.at && now - Date.parse(s.at) < maxAgeHours * 36e5 }
  }
}

export default source({
  id: 'veeam', name: 'Veeam', order: 50, schema,
  open(settings, lab) {
    const read = collector(settings, lab)
    return { every: EVERY, async read() { const list = await read(); return ({ bodies }) => mergeBackups(bodies, list, settings.maxAgeHours) } }
  },
})
