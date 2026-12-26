import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Body, Link, Universe } from '../../shared/universe.ts'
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

/** WINDOWS_SERVER_2025 and RHEL_9_64, as people write them. */
export const systemName = (id?: string) => id && !/^OTHER/.test(id) ? id.replace(/_64$/, '').replace(/^RHEL/, 'RED_HAT').split('_').map(w => w[0] + w.slice(1).toLowerCase()).join(' ') : undefined

const PAUSE = 60000, DETAILS = 10 * 60000

/** Credentials as two files, `username` and `password`, the way Kubernetes mounts a Secret. Read again at every login. */
export const fileSecrets: SecretStore = {
  async renew() {},
  async read(folder) {
    const [username, password] = await Promise.all(['username', 'password'].map(f => readFile(join(folder, f), 'utf8').then(t => t.trim())))
      .catch(() => { throw new Error('no credentials in the folder') })
    return { data: { username, password }, version: createHash('sha256').update(`${username}\n${password}`).digest('hex') }
  },
}

/** Reads the virtual machines, and nothing else. The session is reused until vCenter drops it. */
export function vsphereCollector(config: NonNullable<Config['vsphere']>, secrets: SecretStore) {
  const source = (config.credentialsDir ?? config.secret)!
  let session: string | undefined, entering: Promise<string> | undefined
  /** Version of the credentials that vCenter refused: using them again could lock the account. */
  let refused: string | undefined
  let quiet = { until: 0, reason: '' }
  const guests = new Map<string, { at: number; on: boolean; ip?: string; os?: string }>()
  const call = (path: string, init: RequestInit) => fetch(new URL(path, config.url), { ...init, redirect: 'error', signal: AbortSignal.timeout(10000) })
    .catch(() => { throw new Error('vCenter is not answering') })
  async function login() {
    const { data: { username, password }, version } = await secrets.read(source)
    if (!username || !password) throw new Error('the vCenter credentials are incomplete')
    if (version === refused) throw new Error('login refused; waiting for new credentials')
    const reply = await call('/api/session', { method: 'POST', headers: { authorization: `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}` } })
    if (reply.ok) return await reply.json() as string
    if (reply.status !== 401) throw new Error(`login answered ${reply.status}`)
    refused = version
    throw new Error('login refused; waiting for new credentials')
  }
  async function get(path: string) {
    for (let attempt = 0; ; attempt++) {
      // One login for all who wait: several with a wrong password would lock the account.
      if (!session) session = await (entering ??= login().finally(() => { entering = undefined }))
      const mine = session
      const reply = await call(path, { headers: { 'vmware-api-session-id': mine } })
      if (reply.status !== 401 || attempt) return reply
      if (session === mine) session = undefined
    }
  }
  /** Address and system as told by the tools inside a machine; asked for rarely, they hardly change. */
  async function describe(m: Machine) {
    const old = guests.get(m.vm)
    const on = m.power_state === 'POWERED_ON'
    if (!old || old.on !== on || Date.now() - old.at > DETAILS) {
      const path = `/api/vcenter/vm/${encodeURIComponent(m.vm)}`, reply = on ? await get(`${path}/guest/identity`) : undefined
      const guest = reply?.ok ? await reply.json() as { ip_address?: string; full_name?: { default_message?: string } } : {}
      let os = guest.full_name?.default_message
      // One that is off, or has no tools, cannot tell: then what it was made for.
      if (!os) { const made = await get(path); os = made.ok ? systemName((await made.json() as { guest_OS?: string }).guest_OS) : undefined }
      guests.set(m.vm, { at: Date.now(), on, ip: guest.ip_address ?? (on ? undefined : old?.ip), os })
    }
    return { ...m, ip: guests.get(m.vm)?.ip, os: guests.get(m.vm)?.os }
  }
  /** Asked for now and then: a full one stops every machine on it. */
  let disks: { at: number; list: NonNullable<Universe['stores']> } = { at: 0, list: [] }
  async function stores() {
    if (Date.now() - disks.at < DETAILS || Date.now() < quiet.until) return disks.list
    const reply = await get('/api/vcenter/datastore').catch(() => undefined)
    if (reply?.ok) disks = { at: Date.now(), list: (await reply.json() as { name: string; capacity?: number; free_space?: number }[]).flatMap(d => d.capacity && d.free_space !== undefined ? [{ name: d.name, capacityBytes: d.capacity, freeBytes: d.free_space }] : []) }
    return disks.list
  }
  return Object.assign(async (): Promise<Machine[]> => {
    if (Date.now() < quiet.until) throw new Error(quiet.reason)
    try {
      void secrets.renew()
      const reply = await get('/api/vcenter/vm')
      if (!reply.ok) throw new Error(`the list of machines answered ${reply.status}`)
      const machines = (await reply.json() as Machine[]).filter(m => !internal.test(m.name))
      const there = new Set(machines.map(m => m.vm)), out: Machine[] = [...machines], left = [...machines.keys()]
      for (const vm of guests.keys()) if (!there.has(vm)) guests.delete(vm)
      // A few at a time.
      await Promise.all([1, 2, 3, 4].map(async () => { for (let i; (i = left.shift()) !== undefined;) out[i] = await describe(machines[i]).catch(() => machines[i]) }))
      return out
    } catch (error) {
      quiet = { until: Date.now() + PAUSE, reason: error instanceof Error ? error.message : 'unknown error' }
      throw error
    }
  }, { stores })
}
