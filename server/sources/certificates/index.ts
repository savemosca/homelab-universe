import { isIP } from 'node:net'
import { connect } from 'node:tls'
import { z } from 'zod'
import type { Body } from '../../../shared/universe.ts'
import { source } from '../source.ts'

const EVERY = 3600000, MOST = 300
/** When the certificate a host shows runs out. Only its date is read: nothing is sent. */
export const expiry = (host: string, port = 443) => new Promise<string | undefined>(resolve => {
  const socket = connect({ host, port, ...!isIP(host) && { servername: host }, rejectUnauthorized: false, timeout: 4000 })
  const end = (value?: string) => { socket.destroy(); resolve(value) }
  socket.once('secureConnect', () => { const until = Date.parse(socket.getPeerCertificate().valid_to); end(Number.isFinite(until) ? new Date(until).toISOString() : undefined) })
  socket.once('error', () => end()); socket.once('timeout', () => end())
})

/** Looks at each address once an hour, a few at a time and never while a reading waits. */
export function certificates(look = expiry) {
  const known = new Map<string, { at: number; until?: string }>()
  let busy = false
  return (bodies: Body[], now = Date.now()) => {
    const hosts = new Map<string, { host: string; port: number }>()
    for (const b of bodies) {
      if (!b.url?.startsWith('https:')) continue
      const { host: key, hostname, port } = new URL(b.url), host = hostname.replace(/^\[|\]$/g, '')
      // Addresses come from what runs in the lab. This computer itself is no part of it.
      if (hosts.size >= MOST || /^(localhost|127\.|169\.254\.|0\.|::1?$|fe80:)|\.localhost$/i.test(host)) continue
      hosts.set(key, { host, port: Number(port || 443) })
      const until = known.get(key)?.until
      if (until) b.certificateUntil = until
    }
    for (const h of known.keys()) if (!hosts.has(h)) known.delete(h)
    const due = [...hosts.keys()].filter(h => now - (known.get(h)?.at ?? -Infinity) > EVERY)
    if (busy || !due.length) return
    busy = true
    const turn = async () => { for (let h = due.pop(); h; h = due.pop()) { const { host, port } = hosts.get(h)!, until = await look(host, port); known.set(h, { at: now, until: until ?? known.get(h)?.until }) } }
    return Promise.all([1, 2, 3, 4].map(turn)).finally(() => { busy = false })
  }
}

export default source({
  id: 'certificates', name: 'Certificates', order: 90, schema: z.boolean(),
  open() { const look = certificates(); return { read: async () => ({ bodies }) => void look(bodies) } },
})
