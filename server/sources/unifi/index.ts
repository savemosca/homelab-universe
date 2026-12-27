import { z } from 'zod'
import type { Body, Link, Traffic } from '../../../shared/universe.ts'
import { PRODUCTS, type Product } from '../../catalogue.ts'
import { Trouble } from '../../trouble.ts'
import { credentials, id, makeBody, ONE, oneOf, secure, source, text, type Lab } from '../source.ts'

const schema = z.strictObject({
  url: secure, site: text.default('default'), system: id.optional(),
  /** Body that stands for the gateway, if the config has one. */
  gateway: id.optional(),
  /** `api_key`. */
  ...credentials,
}).refine(oneOf, ONE)
type Settings = z.infer<typeof schema>
type Rates = Record<string, unknown>

/** Only what is used of the long answers of UniFi. */
export interface UnifiDevice {
  mac: string; name?: string; model?: string; sysid?: number; type?: string; ip?: string; state?: number; version?: string; upgradable?: boolean
  'system-stats'?: { cpu?: string; mem?: string; uptime?: string }; general_temperature?: number
  uplink?: { uplink_mac?: string; uplink_device_name?: string; uplink_remote_port?: number; type?: string; speed?: number } & Rates
}
export interface UnifiClient { mac: string; ip?: string; is_wired?: boolean; vlan?: number; network?: string; sw_mac?: string; ap_mac?: string; sw_port?: number }
export interface UnifiNetwork { name?: string; vlan?: number; purpose?: string; ip_subnet?: string }
export interface Unifi { devices: UnifiDevice[]; clients: UnifiClient[]; networks: UnifiNetwork[] }

const kinds: Record<string, string> = { uap: 'Access point', usw: 'Switch', udm: 'Gateway', ugw: 'Gateway', uxg: 'Gateway' }
const number = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0)
/** Wired clients are measured by the switch port, wireless ones by the access point. */
const rate = (r: Rates, prefix = '') => number(r[`${prefix}rx_bytes-r`]) + number(r[`${prefix}tx_bytes-r`])
const speed = (mbps: number) => (mbps >= 1000 ? `${mbps / 1000} Gbit/s` : `${mbps} Mbit/s`)
/** UniFi gives the address of the gateway: 192.0.2.97/27 stands for 192.0.2.96/27. */
function subnet(of: string | undefined) {
  const [ip, bits] = of?.split('/') ?? [], parts = ip?.split('.').map(Number)
  if (!bits || parts?.length !== 4) return of
  return `${parts.map((n, i) => n & (256 - 2 ** (8 - Math.min(8, Math.max(0, Number(bits) - i * 8))))).join('.')}/${bits}`
}
function age(seconds: number) {
  const days = Math.floor(seconds / 86400)
  return days ? `${days} d` : `${Math.floor(seconds / 3600)} h`
}

/**
 * Adds the devices of UniFi, and gives networks and devices their clients and traffic. No client gets a body: they are
 * counted where they are plugged in. What the config already names is completed, not repeated.
 */
export function mergeUnifi(bodies: Body[], { devices, clients, networks }: Unifi, { system, gateway }: { system: string; gateway?: string }, product: (sysid?: number) => Product | undefined = () => undefined): { bodies: Body[]; links: Link[] } {
  const added: Body[] = [], links: Link[] = []
  const blank = (id: string, name: string, kind: Body['kind']): Body => makeBody({ id, systemId: system, kind, name, status: 'healthy' })
  const tell = (b: Body, label: string, value: string | undefined) => { if (value && !b.facts.some(f => f.label === label)) b.facts.push({ label, value }) }
  const count = (list: UnifiClient[]): Traffic => ({
    clients: list.length, wireless: list.filter(c => !c.is_wired).length,
    bytesPerSecond: Math.round(list.reduce((n, c) => n + rate(c as unknown as Rates, c.is_wired ? 'wired-' : ''), 0)),
  })

  const vlans = new Map<string, Body>()
  for (const b of bodies) if (b.kind === 'network') { const id = b.facts.find(f => f.label === 'VLAN')?.value; if (id) vlans.set(id, b) }
  // The untagged network has no number: it is VLAN 1.
  for (const n of networks) {
    if (!n.name || !['corporate', 'guest', 'vlan-only'].includes(n.purpose ?? '')) continue
    const vlan = String(n.vlan ?? 1)
    const old = vlans.get(vlan)
    if (old) { if (old.status === 'unknown') old.status = 'healthy'; continue }
    const b = blank(`vlan/${vlan}`, n.name, 'network')
    tell(b, 'VLAN', vlan)
    tell(b, 'Subnet', subnet(n.ip_subnet))
    vlans.set(vlan, b)
    added.push(b)
  }
  for (const [vlan, b] of vlans) b.traffic = count(clients.filter(c => String(c.vlan ?? 1) === vlan))

  const own = new Map<string, Body>()
  for (const d of devices) {
    const kind = kinds[d.type ?? ''], old = kind === 'Gateway' ? bodies.find(b => b.id === gateway) : undefined
    const b = old ?? blank(`unifi/${d.mac.replaceAll(':', '')}`, d.name || d.model || d.mac, 'device')
    own.set(d.mac, b)
    if (!old) added.push(b)
    if (d.state === 0) { b.status = 'down'; b.statusReason = 'UniFi has lost contact with it.' }
    else if (d.state !== 1) { b.status = 'degraded'; b.statusReason = 'UniFi is updating it, or setting it up.' }
    else if (b.status === 'unknown') b.status = 'healthy'
    const made = product(d.sysid), model = made ? made.name.replace(/^(access point|switch|gateway) /i, '') : d.model && `model ${d.model}`
    b.icon ??= made?.icon
    if (!old && kind) b.description = `${kind}${model ? `, ${model}` : ''}.`
    // The gateway reports its address on the internet, which nobody needs to see.
    if (kind !== 'Gateway') tell(b, 'IP', d.ip)
    const { cpu, mem, uptime } = d['system-stats'] ?? {}
    const part = (s: string | undefined) => (s && Number.isFinite(Number(s)) ? `${Math.round(Number(s))}%` : undefined)
    tell(b, 'CPU', part(cpu))
    tell(b, 'Memory', part(mem))
    tell(b, 'Temperature', d.general_temperature ? `${d.general_temperature} °C` : undefined)
    tell(b, 'Up for', Number(uptime) ? age(Number(uptime)) : undefined)
    tell(b, 'Firmware', d.version && d.version + (d.upgradable ? ', update available' : ''))
  }
  for (const d of devices) {
    const b = own.get(d.mac)!, up = d.uplink, through = up?.uplink_mac ? own.get(up.uplink_mac) : [...own.values()].find(o => o.name === up?.uplink_device_name)
    const here = count(clients.filter(c => (c.is_wired ? c.sw_mac : c.ap_mac) === d.mac))
    // What crosses the way out includes the devices behind it.
    b.traffic = { ...here, bytesPerSecond: Math.round(up ? rate(up) : 0) || here.bytesPerSecond }
    if (!through || through === b) continue
    links.push({ from: b.id, to: through.id, kind: 'depends-on', label: 'Uplink' })
    tell(b, 'Uplink port', up?.type === 'wireless' ? 'wireless' : [up?.uplink_remote_port && `${up.uplink_remote_port}`, up?.speed && speed(up.speed)].filter(Boolean).join(', '))
  }
  // A device of the config is somebody's client: say where its cable goes.
  for (const b of bodies) {
    const ip = b.kind === 'device' && b.facts.find(f => f.label === 'IP')?.value, c = ip && clients.find(c => c.ip === ip && c.is_wired)
    const at = c && c.sw_mac ? own.get(c.sw_mac) : undefined
    if (at && at !== b) links.push({ from: b.id, to: at.id, kind: 'depends-on', label: 'Uplink' })
    if (at && c) tell(b, 'Plugged into', `${at.name}${c.sw_port ? `, port ${c.sw_port}` : ''}`)
  }
  return { bodies: added, links }
}

/** The gateway has better things to do: it is asked once a minute, whatever the pace of the rest. */
const EVERY = 55000

/** Reads devices, clients and networks with an API key, and nothing else. */
export function unifiCollector(config: Settings, lab: Pick<Lab, 'secrets'>) {
  let networks: { at: number; list: UnifiNetwork[] } | undefined
  async function ask(signal: AbortSignal): Promise<Unifi> {
    const { data: { api_key: key } } = await lab.secrets(config, 'api_key')
    async function list<T>(path: string): Promise<T[]> {
      const reply = await fetch(new URL(`/proxy/network/api/s/${encodeURIComponent(config.site)}/${path}`, config.url), { headers: { 'x-api-key': key, accept: 'application/json' }, redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]) })
        .catch(() => { throw new Trouble('UniFi is not answering') })
      if (reply.status === 401 || reply.status === 403) throw new Trouble('UniFi refused the key')
      if (!reply.ok) throw new Trouble(`UniFi answered ${reply.status}`)
      const { data } = await reply.json().catch(() => ({})) as { data?: T[] }
      if (!Array.isArray(data)) throw new Trouble('UniFi sent something else')
      return data
    }
    // Networks hardly change.
    const [devices, clients] = await Promise.all([list<UnifiDevice>('stat/device'), list<UnifiClient>('stat/sta')])
    if (!networks || Date.now() - networks.at > 10 * 60000) networks = { at: Date.now(), list: await list<UnifiNetwork>('rest/networkconf') }
    measure(devices, Date.now())
    return { devices, clients, networks: networks.list }
  }
  /** UniFi often says that nothing passes where much does: its counters tell better, from the second reading on. */
  const counted = new Map<string, { at: number; bytes: number }>()
  function measure(devices: UnifiDevice[], now: number) {
    for (const { mac, uplink } of devices) {
      if (!uplink) continue
      const bytes = number(uplink.rx_bytes) + number(uplink.tx_bytes), before = counted.get(mac)
      counted.set(mac, { at: now, bytes })
      // After a restart they begin again from nothing.
      if (before && bytes > before.bytes) { uplink['rx_bytes-r'] = (bytes - before.bytes) / ((now - before.at) / 1000); uplink['tx_bytes-r'] = 0 }
    }
  }
  return ask
}

export default source({
  id: 'unifi', name: 'UniFi', order: 40, schema, iconHosts: [new URL(PRODUCTS).hostname], systems: ({ system }) => ({ system }),
  open(settings, lab) {
    const ask = unifiCollector(settings, lab), system = settings.system ?? lab.config.systems[0].id
    return {
      every: EVERY,
      async read(signal) {
        const [data] = await Promise.all([ask(signal), lab.config.remoteIcons && lab.catalogue.loadProducts()])
        return (draft) => {
          const { bodies, links } = mergeUnifi(draft.bodies, data, { system, gateway: settings.gateway }, sysid => lab.catalogue.product(sysid))
          draft.add(bodies)
          draft.link(links)
        }
      },
    }
  },
})
