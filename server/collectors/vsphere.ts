import type { Body, Link } from '../../shared/universe.ts'
import type { Config } from '../config.ts'
import type { SecretStore } from '../openbao.ts'

export interface Machine { vm: string; name: string; power_state: string; cpu_count?: number; memory_size_MiB?: number; ip?: string; os?: string }

/** vSphere's own agents come and go by themselves. */
const internal = /^vCLS-/

const facts = (m: Machine) => [{ label: 'IP', value: m.ip }, { label: 'System', value: m.os }]
  .flatMap(({ label, value }) => value ? [{ label, value }] : [])

/**
 * Adds the machines vCenter knows to the ones written in the config. A machine already in the
 * config (its `VM` fact, name or id) is completed; a Kubernetes node is left to Kubernetes.
 */
export function mergeMachines(bodies: Body[], machines: Machine[], { system, runsOn }: { system: string; runsOn?: string }): { bodies: Body[]; links: Link[] } {
  const added: Body[] = [], links: Link[] = []
  const known = new Map<string, Body>()
  for (const b of bodies) if (b.kind === 'vm' || b.kind === 'node') {
    for (const key of [b.facts.find(f => f.label === 'VM')?.value, b.name, b.id.replace(/^node\//, '')]) if (key) known.set(key.toLowerCase(), b)
  }
  for (const m of machines) {
    if (internal.test(m.name)) continue
    const off = m.power_state !== 'POWERED_ON'
    const memoryBytes = m.memory_size_MiB === undefined ? undefined : m.memory_size_MiB * 1024 ** 2
    const old = known.get(m.name.toLowerCase())
    if (old) {
      if (old.kind === 'node') continue
      old.memoryBytes = memoryBytes ?? old.memoryBytes
      old.cpuCores = m.cpu_count ?? old.cpuCores
      for (const f of facts(m)) if (!old.facts.some(o => o.label === f.label)) old.facts.push(f)
      if (off) { old.status = 'dormant'; old.statusReason = 'Powered off in vSphere.' }
      else if (old.status === 'unknown') old.status = 'healthy'
      continue
    }
    const id = `vm/${m.vm}`
    added.push({
      id, systemId: system, kind: 'vm', name: m.name, status: off ? 'dormant' : 'healthy',
      statusReason: off ? 'Powered off in vSphere.' : undefined, memoryBytes, cpuCores: m.cpu_count,
      restarts: 0, moons: [], volumes: [], schedules: [], facts: facts(m),
    })
    if (runsOn) links.push({ from: id, to: runsOn, kind: 'runs-on' })
  }
  return { bodies: added, links }
}

const PAUSE = 60000, DETAILS = 10 * 60000

/** Reads the virtual machines, and nothing else. The session is reused until vCenter drops it. */
export function vsphereCollector(config: NonNullable<Config['vsphere']>, secrets: SecretStore) {
  let session: string | undefined
  /** Version of the credentials that vCenter refused: using them again could lock the account. */
  let refused: string | undefined
  let quiet = { until: 0, reason: '' }
  const guests = new Map<string, { at: number; ip?: string; os?: string }>()
  const call = (path: string, init: RequestInit) => fetch(new URL(path, config.url), { ...init, redirect: 'error', signal: AbortSignal.timeout(10000) })
    .catch(() => { throw new Error('vCenter is not answering') })
  async function login() {
    const { data: { username, password }, version } = await secrets.read(config.secret)
    if (!username || !password) throw new Error(`${config.secret} needs username and password`)
    if (version === refused) throw new Error('login refused; waiting for new credentials in OpenBao')
    const reply = await call('/api/session', { method: 'POST', headers: { authorization: `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}` } })
    if (reply.ok) return await reply.json() as string
    if (reply.status !== 401) throw new Error(`login answered ${reply.status}`)
    refused = version
    throw new Error('login refused; waiting for new credentials in OpenBao')
  }
  async function get(path: string) {
    for (let attempt = 0; ; attempt++) {
      session ??= await login()
      const reply = await call(path, { headers: { 'vmware-api-session-id': session } })
      if (reply.status !== 401 || attempt) return reply
      session = undefined
    }
  }
  /** Address and system as told by the tools inside a machine; asked for rarely, they hardly change. */
  async function describe(m: Machine) {
    const old = guests.get(m.vm)
    if (m.power_state === 'POWERED_ON' && (!old || Date.now() - old.at > DETAILS)) {
      const reply = await get(`/api/vcenter/vm/${encodeURIComponent(m.vm)}/guest/identity`)
      const guest = reply.ok ? await reply.json() as { ip_address?: string; full_name?: { default_message?: string } } : {}
      guests.set(m.vm, { at: Date.now(), ip: guest.ip_address, os: guest.full_name?.default_message })
    }
    return { ...m, ip: guests.get(m.vm)?.ip, os: guests.get(m.vm)?.os }
  }
  return async (): Promise<Machine[]> => {
    if (Date.now() < quiet.until) throw new Error(quiet.reason)
    try {
      void secrets.renew()
      const reply = await get('/api/vcenter/vm')
      if (!reply.ok) throw new Error(`the list of machines answered ${reply.status}`)
      const machines = (await reply.json() as Machine[]).filter(m => !internal.test(m.name))
      return await Promise.all(machines.map(m => describe(m).catch(() => m)))
    } catch (error) {
      quiet = { until: Date.now() + PAUSE, reason: error instanceof Error ? error.message : 'unknown error' }
      throw error
    }
  }
}
