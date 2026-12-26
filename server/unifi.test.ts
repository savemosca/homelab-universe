import { afterEach, expect, it, vi } from 'vitest'
import type { Body } from '../shared/universe.ts'
import { discover } from './collectors/discover.ts'
import { mergeUnifi, unifiCollector } from './collectors/unifi.ts'

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })
const body = (b: Partial<Body>): Body => ({ id: 'x', systemId: 'n', kind: 'device', name: 'x', status: 'unknown', restarts: 0, moons: [], volumes: [], schedules: [], facts: [], ...b })

it('hangs devices on their uplinks and counts clients where they are, without naming them', () => {
  const lan = body({ id: 'lan', kind: 'network', facts: [{ label: 'VLAN', value: '1' }] }), gate = body({ id: 'gate' }), box = body({ id: 'box', facts: [{ label: 'IP', value: '192.0.2.9' }] })
  const { bodies, links } = mergeUnifi([lan, gate, box], {
    devices: [
      { mac: 'aa:01', type: 'udm', name: 'GW', state: 1, ip: '203.0.113.7' },
      { mac: 'aa:02', type: 'usw', name: 'SW', state: 1, uplink: { uplink_mac: 'aa:01', uplink_remote_port: 3, speed: 2500, type: 'wire', 'rx_bytes-r': 700, 'tx_bytes-r': 300 } },
      { mac: 'aa:03', type: 'uap', name: 'AP', state: 0, uplink: { uplink_mac: 'aa:02', type: 'wireless' } },
    ],
    clients: [
      { mac: 'cc:01', is_wired: true, sw_mac: 'aa:02', sw_port: 4, ip: '192.0.2.9', 'wired-rx_bytes-r': 50 } as never,
      { mac: 'cc:02', is_wired: false, ap_mac: 'aa:03', vlan: 7, hostname: 'phone-of-somebody', 'tx_bytes-r': 20 } as never,
    ],
    networks: [{ name: 'lan', purpose: 'corporate' }, { name: 'things', vlan: 7, ip_subnet: '192.0.2.97/27', purpose: 'corporate' }, { name: 'uplink', purpose: 'wan' }],
  }, { system: 'n', gateway: 'gate' })
  expect(bodies.map(b => b.id)).toEqual(['vlan/7', 'unifi/aa02', 'unifi/aa03'])
  expect(bodies[0].facts).toContainEqual({ label: 'Subnet', value: '192.0.2.96/27' })
  expect(links.map(l => [l.from, l.to])).toEqual([['unifi/aa02', 'gate'], ['unifi/aa03', 'unifi/aa02'], ['box', 'unifi/aa02']])
  expect([lan.traffic, bodies[0].traffic]).toEqual([{ clients: 1, wireless: 0, bytesPerSecond: 50 }, { clients: 1, wireless: 1, bytesPerSecond: 20 }])
  expect(bodies[1]).toMatchObject({ status: 'healthy', traffic: { clients: 1, bytesPerSecond: 1000 } })
  expect([bodies[2].status, gate.status, lan.status]).toEqual(['down', 'healthy', 'healthy'])
  expect(box.facts).toContainEqual({ label: 'Plugged into', value: 'SW, port 4' })
  const told = JSON.stringify([bodies, links, lan, gate, box])
  for (const secret of ['phone-of-somebody', 'cc:0', '203.0.113.7']) expect(told).not.toContain(secret)
})

it('asks once a minute, and keeps the last reading when UniFi fails', async () => {
  vi.useFakeTimers()
  let status = 200, calls = 0, bytes = 1000
  vi.stubGlobal('fetch', async (url: URL, init: RequestInit) => { calls++; expect(new Headers(init.headers).get('x-api-key')).toBe('k'); return status === 200 ? Response.json({ data: url.pathname.endsWith('device') ? [{ mac: 'aa', state: 1, uplink: { rx_bytes: bytes, tx_bytes: 0, 'rx_bytes-r': 0 } }] : [] }) : new Response('private text', { status }) })
  const read = unifiCollector({ url: 'https://u.example.com', site: 'default', system: 'n', secret: 'secret/u' }, { read: async () => ({ data: { api_key: 'k' }, version: '1' }), renew: async () => {} })
  await read(); await read()
  expect(calls).toBe(3)
  vi.advanceTimersByTime(60000); bytes += 60000
  expect((await read()).data?.devices[0].uplink?.['rx_bytes-r']).toBe(1000)
  vi.advanceTimersByTime(60000); status = 401
  const { data, error } = await read()
  expect([data?.devices.length, error?.message]).toEqual([1, 'UniFi refused the key'])
})

it('finds who calls whom, and lets no value out', () => {
  const app = (id: string, env: Record<string, string> = {}, host?: string) => { const [namespace, n] = id.split('/'); return { id, namespace, host, labels: { app: n }, template: { spec: { containers: [{ name: 'c', env: Object.entries(env).map(([name, value]) => ({ name, value })) }] } } } }
  const service = (namespace: string, name: string) => ({ metadata: { namespace, name }, spec: { selector: { app: name } } })
  const apps = [
    app('a/web', { DB: 'postgres://user:hunter2@db:5432/x', AI: 'http://llm.b.svc.cluster.local:80/v1', BOX: 'http://192.0.2.5:9000', SSO: 'https://login.example.lan/', REDIS_HOST: 'cache', MODE: 'db', URL: 'https://web.example.lan' }, 'web.example.lan'),
    app('a/db'), app('a/cache'), app('b/llm', { NOTE: 'not-db.b.svc and db' }), app('b/sso', {}, 'login.example.lan'), app('b/db'),
  ]
  const links = discover(apps, [service('a', 'db'), service('a', 'cache'), service('b', 'llm'), service('b', 'db')], new Map([['192.0.2.5', 'box']]))
  expect(links.map(l => `${l.from} ${l.to}`).sort()).toEqual(['a/web a/cache', 'a/web a/db', 'a/web b/llm', 'a/web b/sso', 'a/web box'])
  expect(JSON.stringify(links)).not.toContain('hunter2')
})
