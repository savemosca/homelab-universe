import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { promisify } from 'node:util'
import type { Config } from './config.ts'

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
    } catch { throw new Error(`no OpenBao token in the ${config.keychain ? 'keychain' : 'token file'}`) }
    const reply = await fetch(new URL(`/v1/${path}`, config.url), { method, headers: { 'x-vault-token': token }, redirect: 'error', signal: AbortSignal.timeout(10000) })
      .catch(() => { throw new Error('OpenBao is not answering') })
    if (reply.status === 403) throw new Error('OpenBao refused the token')
    if (!reply.ok) throw new Error(`OpenBao answered ${reply.status}`)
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
      if (!data?.data) throw new Error('the secret is not in OpenBao')
      return { data: data.data, version: String(data.metadata?.version ?? 0) }
    },
  }
}
export type SecretStore = Pick<ReturnType<typeof openbao>, 'read' | 'renew'>
