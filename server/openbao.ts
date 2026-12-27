import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { Config } from './config.ts'
import { Trouble } from './trouble.ts'

export interface Secret { data: Record<string, string>; version: string }

/**
 * Reads single secrets from OpenBao (or Vault), with a token from the macOS keychain or a file. The token is fetched
 * for each call and not kept, so a new one works at once. Nothing is logged. A token in a file belongs to this server,
 * which renews it; one in the keychain is somebody else's and is only used to read.
 */
export function openbao(config: NonNullable<Config['openbao']>) {
  let renewed = 0
  async function call(path: string, method = 'GET') {
    let token: string
    try {
      token = (config.keychain
        ? (await promisify(execFile)('/usr/bin/security', ['find-generic-password', '-s', config.keychain, '-w'], { timeout: 30000 })).stdout
        : await readFile(config.tokenFile!.replace(/^~(?=\/)/, homedir()), 'utf8')).trim()
    } catch { throw new Trouble(`no OpenBao token in the ${config.keychain ? 'keychain' : 'token file'}`) }
    const reply = await fetch(new URL(`/v1/${path}`, config.url), { method, headers: { 'x-vault-token': token }, redirect: 'error', signal: AbortSignal.timeout(10000) })
      .catch(() => { throw new Trouble('OpenBao is not answering') })
    if (reply.status === 403) throw new Trouble('OpenBao refused the token')
    if (!reply.ok) throw new Trouble(`OpenBao answered ${reply.status}`)
    return await reply.json() as { data?: { data?: Record<string, string>; metadata?: { version?: number } } }
  }
  return {
    async renew() {
      if (config.keychain || Date.now() - renewed < 6 * 36e5) return
      renewed = Date.now()
      // A token that cannot be renewed works until it ends.
      await call('auth/token/renew-self', 'POST').catch(() => {})
    },
    /** `path` as in `bao kv get -mount=<mount> <name>`, joined: `secret/vsphere/reader`. */
    async read(path: string): Promise<Secret> {
      const [mount, ...name] = path.split('/')
      const { data } = await call(`${mount}/data/${name.join('/')}`)
      if (!data?.data) throw new Trouble('the secret is not in OpenBao')
      return { data: data.data, version: String(data.metadata?.version ?? 0) }
    },
  }
}
export type SecretStore = Pick<ReturnType<typeof openbao>, 'read' | 'renew'>

/** How a login is given in the config: a secret in OpenBao or Vault, or a folder with one file for each field, the way Kubernetes and Docker mount secrets. */
export interface Credentials { secret?: string; credentialsDir?: string }
export const readSecrets = (vault?: Pick<SecretStore, 'read'>) => async ({ secret, credentialsDir }: Credentials, ...fields: string[]): Promise<Secret> => {
  const found: Secret = secret ? await vault!.read(secret) : { data: {}, version: '' }
  if (credentialsDir) for (const f of fields) found.data[f] = (await readFile(join(credentialsDir, f), 'utf8').catch(() => '')).trim()
  const missing = fields.filter((f) => !found.data[f])
  if (missing.length) throw new Trouble(`the credentials lack ${missing.join(' and ')}`)
  // Files have no version of their own.
  return { data: found.data, version: found.version || createHash('sha256').update(fields.map((f) => found.data[f]).join('\n')).digest('hex') }
}
