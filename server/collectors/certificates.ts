import { connect } from 'node:tls'
import type { Body } from '../../shared/universe.ts'

const EVERY = 3600000
/** When the certificate a host shows runs out. Only its date is read: nothing is sent. */
export const expiry = (host: string, port = 443) => new Promise<string | undefined>(resolve => {
  const socket = connect({ host, port, servername: host, rejectUnauthorized: false, timeout: 4000 })
  const end = (value?: string) => { socket.destroy(); resolve(value) }
  socket.once('secureConnect', () => { const until = Date.parse(socket.getPeerCertificate().valid_to); end(Number.isFinite(until) ? new Date(until).toISOString() : undefined) })
  socket.once('error', () => end()); socket.once('timeout', () => end())
})

/** Looks at each address once an hour, a few at a time and never while a reading waits. */
export function certificates(look = expiry) {
  const known = new Map<string, { at: number; until?: string }>()
  let busy = false
  return (bodies: Body[], now = Date.now()) => {
    const hosts = new Set<string>()
    for (const b of bodies) {
      if (!b.url?.startsWith('https:')) continue
      const { hostname, port } = new URL(b.url), key = port ? `${hostname}:${port}` : hostname
      hosts.add(key)
      const until = known.get(key)?.until
      if (until) b.certificateUntil = until
    }
    const due = [...hosts].filter(h => now - (known.get(h)?.at ?? -Infinity) > EVERY)
    if (busy || !due.length) return
    busy = true
    const turn = async () => { for (let h = due.pop(); h; h = due.pop()) { const [host, port] = h.split(':'), until = await look(host, port ? Number(port) : 443); known.set(h, { at: now, until: until ?? known.get(h)?.until }) } }
    return Promise.all([1, 2, 3, 4].map(turn)).finally(() => { busy = false })
  }
}
