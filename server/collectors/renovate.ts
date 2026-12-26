import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Config } from '../config.ts'
import type { SecretStore } from '../openbao.ts'

export interface Update { title: string; /** Images or packages it is about. */ names: string[]; to?: string }
const EVERY = 15 * 60000

/** Without the parts that all names of Docker Hub may leave out. */
export const plainImage = (ref: string) => ref.split('@')[0].replace(/:[^/:]*$/, '').replace(/^(?:index\.)?docker\.io\//, '').replace(/^library\//, '').toLowerCase()

/** The updates that Renovate lists as waiting or open on its dashboard; those that someone turned down are left out. */
export function waiting(dashboard: string): Update[] {
  const out: Update[] = []
  for (const [, action, rest] of dashboard.split('## Detected Dependencies')[0].matchAll(/^ *- \[[ x]\] <!-- (\w+)-branch=\S+ -->(.+)$/gm)) {
    if (action === 'recreate') continue
    const title = rest.replace(/^\[(.+)\]\(\S+\)/, '$1').replace(/^\w+(?:\([^)]*\))?!?: */, '').trim(), said = title.replace(/ \(`.*$/, '')
    const listed = [...title.matchAll(/`([^`]+)`/g)].map(m => m[1])
    const one = said.match(/^update (?:helm release |dependency )?(\S+?)(?: docker tag| docker digest| digest)? to (\S+)/i)
    out.push({ title: said, names: listed.length ? listed : one ? [one[1]] : [], to: one?.[2] })
  }
  return out
}

export function renovateCollector(config: NonNullable<Config['renovate']>, secrets?: SecretStore) {
  let last: { at: number; list: Update[]; error?: Error } | undefined
  async function read() {
    const token = config.credentialsDir ? (await readFile(join(config.credentialsDir, 'token'), 'utf8').catch(() => { throw new Error('no token in the folder') })).trim() : (await secrets!.read(config.secret!)).data.token
    if (!token) throw new Error('the token is missing')
    const reply = await fetch(`https://api.github.com/repos/${config.repo}/issues?state=open&creator=app/renovate&per_page=100`, { headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'homelab-universe' }, redirect: 'error', signal: AbortSignal.timeout(10000) }).catch(() => { throw new Error('GitHub is not answering') })
    if (!reply.ok) throw new Error(`GitHub answered ${reply.status}`)
    const board = (await reply.json() as { title: string; body: string | null; pull_request?: unknown }[]).find(i => !i.pull_request && i.title === config.dashboard)
    if (!board) throw new Error('there is no dashboard issue')
    return waiting(board.body ?? '')
  }
  return async () => {
    if (!last || Date.now() - last.at > EVERY) {
      const list = await read().catch((error: Error) => error)
      last = list instanceof Error ? { at: Date.now(), list: last?.list ?? [], error: list } : { at: Date.now(), list }
    }
    return last
  }
}
