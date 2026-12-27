import { describe, expect, it } from 'vitest'
import { mapKubernetes, type Lists } from './sources/kubernetes/map.ts'
import type { KubernetesSettings } from './sources/kubernetes/index.ts'
import { parseConfig } from './config.ts'
import { allowedIcon, Icons } from './icons.ts'
import { knownHost } from './index.ts'
import { vsphereCollector } from './sources/vsphere/index.ts'

const config = parseConfig(`
title: t
kubernetes: { kubeconfig: /x, nodesSystem: s, defaultSystem: s }
systems: [{ id: s, name: s, tagline: "", color: "#ffffff" }]`)
const workload = (name: string, app = name) => ({
  metadata: { name, namespace: 'n' }, spec: { replicas: 1, selector: { matchLabels: { app } }, template: { metadata: { labels: { app } } } }, status: { readyReplicas: 1 },
})
const map = (lists: unknown) => mapKubernetes(lists as Lists, config, config.kubernetes as KubernetesSettings).bodies
const pod = (name: string, app: string, kind: string, owner: string) => ({
  metadata: { name, namespace: 'n', labels: { app, 'pod-template-hash': 'h1' }, ownerReferences: [{ kind, name: owner, controller: true }] }, status: { phase: 'Running' },
})
const cron = (name: string, status = {}) => ({ metadata: { name, namespace: 'n' }, spec: { schedule: '* * * * *' }, status })

describe('mapping edge cases', () => {
  it('keeps workloads of different kinds that share a name, each with its own pods', () => {
    const bodies = map({ deployments: [workload('db')], statefulSets: [workload('db')], pods: [pod('a', 'db', 'ReplicaSet', 'db-h1'), pod('b', 'db', 'StatefulSet', 'db')] })
    expect(bodies.map((b) => [b.id, b.moons.map((m) => m.name)])).toEqual([['n/db', ['a']], ['n/db.statefulset', ['b']]])
  })
  it('attaches a CronJob to the longest whole name', () => {
    const bodies = map({ deployments: [workload('api'), workload('api-worker')], cronJobs: [cron('api-worker-backup'), cron('apiary')] })
    expect(bodies.find((b) => b.id === 'n/api-worker')!.schedules).toHaveLength(1)
    expect(bodies.find((b) => b.id === 'n/api')!.schedules).toHaveLength(0)
    expect(bodies.some((b) => b.id === 'n/apiary')).toBe(true)
  })
  it('does not call a running job a failed one', () => {
    const times = { lastScheduleTime: new Date(2e12), lastSuccessfulTime: new Date(1e12) }
    expect(map({ cronJobs: [cron('x', { ...times, active: [{}] })] })[0].status).toBe('healthy')
    expect(map({ cronJobs: [cron('x', times)] })[0].status).toBe('degraded')
  })
})

it('fetches icons from trusted hosts only', () => {
  expect(allowedIcon('https://cdn.jsdelivr.net/a.png')).toBe(true)
  expect(allowedIcon('https://internal.example.com/a.png')).toBe(false)
  expect(allowedIcon('https://internal.example.com/a.png', ['internal.example.com'])).toBe(true)
})
it('refuses to probe SSH', () => {
  expect(() => parseConfig(`
title: t
systems: [{ id: s, name: s, tagline: "", color: "#ffffff", bodies: [{ id: a, name: a, kind: vm, probe: { host: h, port: 22 } }] }]`)).toThrow(/SSH/)
})

it('stops announcing an icon that the catalogue does not have', async () => {
  const icons = new Icons(), url = 'https://cdn.jsdelivr.net/none.png'
  const make = () => ({ id: 'a', systemId: 's', kind: 'app' as const, name: 'a', status: 'healthy' as const, restarts: 0, moons: [], volumes: [], schedules: [], facts: [], icon: url })
  const original = globalThis.fetch
  globalThis.fetch = async () => new Response('', { status: 404 })
  try {
    const first = make(), second = make()
    icons.publish([first])
    expect(first.icon).toBe('/api/icon/a')
    expect(await icons.get('a')).toBeUndefined()
    icons.publish([second])
    expect(second.icon).toBeUndefined()
  } finally { globalThis.fetch = original }
})

describe('vCenter', () => {
  it('logs in once for all requests that wait', async () => {
    let logins = 0, valid = ''
    const real = globalThis.fetch
    globalThis.fetch = (async (url: URL, init: RequestInit) => {
      if (url.pathname === '/api/session') { logins++; valid = `s${logins}`; return Response.json(valid) }
      if ((init.headers as Record<string, string>)['vmware-api-session-id'] !== valid) return new Response('', { status: 401 })
      // The session ends between the list and the details.
      if (url.pathname === '/api/vcenter/vm') { valid = 'gone'; return Response.json([1, 2, 3, 4, 5].map((i) => ({ vm: `vm-${i}`, name: `m${i}`, power_state: 'POWERED_ON' }))) }
      return Response.json({ ip_address: '10.0.0.1' })
    }) as typeof fetch
    try {
      const list = await vsphereCollector({ url: 'https://vc.example', system: 's', credentialsDir: '/x' }, { renew() {}, secrets: async () => ({ data: { username: 'u', password: 'p' }, version: '1' }) })()
      expect(list.every((m) => m.ip === '10.0.0.1')).toBe(true)
      expect(logins).toBe(2)
    } finally { globalThis.fetch = real }
  })
})

describe('who may ask', () => {
  it('answers to its own names and to addresses only', () => {
    expect(['localhost:8420', '127.0.0.1:8420', '[::1]:8420', '10.42.1.7:8420'].every((h) => knownHost(h, ''))).toBe(true)
    expect(knownHost('evil.example', '')).toBe(false)
    expect(knownHost(undefined, '')).toBe(false)
    expect(knownHost('universe.example', 'a.example, universe.example')).toBe(true)
  })
})
