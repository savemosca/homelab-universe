import { expect, test } from 'vitest'
import { parseConfig } from '../../config.ts'
import type { KubernetesSettings } from './index.ts'
import { gpuOf, gpuText, mapKubernetes as map, quantity } from './map.ts'
import type { Lists } from './map.ts'

const config = parseConfig(`
title: Lab
systems:
  - { id: core, name: Core, tagline: Core, color: "#000000" }
  - { id: apps, name: Apps, tagline: Apps, color: "#ffffff", namespaces: [lab] }
kubernetes:
  kubeconfig: /not-used
  nodesSystem: core
  defaultSystem: core
  ignoreNamespaces: [skip]
  ignoreWorkloads: [lab/ignored]
`)

const mapKubernetes = (lists: Lists, c = config) => map(lists, c, c.kubernetes as KubernetesSettings)
const meta = (name: string, namespace = 'lab') => ({ name, namespace })
function workload(name: string, desired = 1, ready = desired, namespace = 'lab') {
  const labels = { app: name }
  return {
    metadata: meta(name, namespace), status: { readyReplicas: ready, replicas: desired },
    spec: { replicas: desired, selector: { matchLabels: labels }, serviceName: name,
      template: { metadata: { labels }, spec: { containers: [], volumes: [
        { name: 'data', persistentVolumeClaim: { claimName: 'archive' } },
      ] } } },
  }
}
function route(name: string, title: string) {
  return {
    metadata: { ...meta(name), annotations: {
      'gethomepage.dev/name': title, 'gethomepage.dev/icon': 'sh-web.png', 'gethomepage.dev/description': 'A player',
    } },
    spec: { hostnames: [name + '.example.lan', 'other.example.lan'],
      rules: [{ backendRefs: [{ name: 'web' }, { name: 'admin' }] }] },
  }
}

test('quantity units and invalid values', () => {
  for (const [q, value] of Object.entries({
    '1n': 1e-9, '20u': 2e-5, '300m': 0.3, '1Ki': 1024, '2Mi': 2097152, '3Gi': 3 * 2 ** 30,
    '2.5': 2.5, '3k': 3000, '4M': 4e6, '0.5G': 5e8, '3e-4': 0.0003, '1E+6': 1e6,
  })) expect(quantity(q)).toBeCloseTo(value, 12)
  for (const q of ['', 'NaN', '1GiB', '1e500', undefined]) expect(quantity(q)).toBeUndefined()
})

test('filters workloads, derives replica health, and connects each shared claim as a star', () => {
  const { bodies, links } = mapKubernetes({
    deployments: [workload('a', 0), workload('b', 3, 1), workload('c', 1, 0), workload('ignored'),
      workload('other', 1, 1, 'other'), workload('skip', 1, 1, 'skip')],
    statefulSets: [workload('db')],
    daemonSets: [{ ...workload('agent'), status: { desiredNumberScheduled: 3, numberReady: 3, currentNumberScheduled: 3, numberMisscheduled: 0 } }] as Lists['daemonSets'],
    claims: [{ metadata: meta('archive'), status: { capacity: { storage: '1Gi' } } }],
  }, config)
  expect(bodies.map(b => b.status)).toEqual(['dormant', 'degraded', 'down', 'healthy', 'healthy', 'healthy'])
  expect(bodies.at(-1)?.replicas).toEqual({ desired: 3, ready: 3 })
  expect(bodies[3].systemId).toBe('core')
  expect(bodies[3].volumes[0].shared).toBe(false)
  expect(bodies[0].volumes[0]).toMatchObject({ shared: true, capacityBytes: 2 ** 30 })
  expect(links.map(l => [l.from, l.to])).toEqual(['b', 'c', 'db', 'agent'].map(s => ['lab/a', 'lab/' + s]))
})

test('one route decorates one app, exact route name wins even without running pods', () => {
  const { bodies } = mapKubernetes({
    deployments: [workload('admin'), workload('player', 0)],
    services: ['admin', 'web'].map(s => ({ metadata: meta(s), spec: { selector: { app: s === 'web' ? 'player' : s } } })),
    routes: [route('mirror', 'Wrong'), route('player', 'Cinema'), route('alias', 'Wrong')],
  }, config)
  expect(bodies[0]).toMatchObject({ name: 'Admin', icon: expect.stringContaining('/dashboard-icons/png/admin.png') })
  expect(bodies[1]).toMatchObject({ name: 'Cinema', description: 'A player', url: 'https://player.example.lan',
    icon: 'https://cdn.jsdelivr.net/gh/selfhst/icons/png/web.png' })
})

test('selector, failing containers, metrics sums, node facts and deduplication', () => {
  const host = 'lab-control-plane-jmgm4'
  const pod = (name: string, phase = 'Running') => ({
    metadata: { ...meta(name), labels: { app: 'web' } }, spec: { nodeName: host, containers: [] },
    status: { phase, containerStatuses: [{ ready: false, restartCount: 2, state: { waiting: { reason: 'CrashLoopBackOff' } } }] },
  })
  const { bodies: [node, app], links } = mapKubernetes({
    deployments: [workload('web', 2)],
    pods: [pod('one'), pod('two'), pod('done', 'Succeeded'), { metadata: meta('unrelated') }],
    podMetrics: ['one', 'two'].map(n => ({ metadata: meta(n),
      containers: [{ usage: { cpu: '20m', memory: '1Mi' } }, { usage: { cpu: '10m', memory: '2Mi' } }] })),
    nodes: [{ metadata: { name: host, labels: { 'node-role.kubernetes.io/control-plane': '' } },
      status: { conditions: [{ type: 'Ready', status: 'True' }], addresses: [{ type: 'InternalIP', address: '192.0.2.3' }],
        allocatable: { cpu: '2', memory: '4Gi', 'nvidia.com/gpu': '1' } } }],
    nodeMetrics: [{ metadata: { name: host }, usage: { cpu: '500m', memory: '5Gi' } }],
  } as Lists, config)
  expect(app).toMatchObject({ systemId: 'apps', restarts: 4, status: 'degraded', memoryBytes: 6 * 2 ** 20 })
  expect(app.statusReason).toContain('CrashLoopBackOff')
  expect(app.cpuCores).toBeCloseTo(0.06)
  expect(app.moons).toHaveLength(2)
  expect(node).toMatchObject({ systemId: 'core', name: 'control-plane jmgm4', cpuRatio: 0.25, memoryRatio: 1 })
  expect(node.facts.map(f => f.value)).toEqual(expect.arrayContaining(['192.0.2.3', 'one card', 'control-plane']))
  expect(links).toEqual([{ from: app.id, to: node.id, kind: 'runs-on' }])
})

test('longest schedule prefix wins and standalone schedules track successful runs', () => {
  const cronJobs = ['web-api-sync', 'nightly', 'paused', 'done'].map(name => ({
    metadata: meta(name), spec: { schedule: '0 * * * *', suspend: name === 'paused' },
    status: { lastScheduleTime: new Date(5000), lastSuccessfulTime: new Date(name === 'done' ? 6000 : 4000) },
  })) as Lists['cronJobs']
  const { bodies } = mapKubernetes({ deployments: [workload('web'), workload('web-api')], cronJobs }, config)
  expect(bodies[0].schedules).toHaveLength(0)
  expect(bodies[1].schedules[0].name).toBe('web-api-sync')
  expect(bodies.slice(2).map(b => b.status)).toEqual(['degraded', 'dormant', 'healthy'])
})

test('placement: reservations, rules of the pods, and the way in from outside', () => {
  const node = (name: string, labels: Record<string, string>, extra: object = {}, gpus?: string) => ({ metadata: { name, labels }, spec: extra, status: { conditions: [{ type: 'Ready', status: 'True' }], allocatable: { memory: '8Gi', ...(gpus && { 'nvidia.com/gpu': gpus }) } } })
  const taint = { taints: [{ key: 'nvidia.com/gpu', effect: 'NoSchedule' }] }
  const app = (name: string, spec: object) => { const w = workload(name); Object.assign(w.spec.template.spec, { containers: [{ name, resources: { requests: { memory: '1Gi' } } }], ...spec }); return w }
  const gpu = { containers: [{ name: 'x', resources: { limits: { 'nvidia.com/gpu': '1' } } }], tolerations: [{ key: 'nvidia.com/gpu', operator: 'Exists' }] }
  const pod = (name: string, on: string, phase = 'Running') => ({ metadata: { ...meta(name + '-1'), labels: { app: name } }, spec: { nodeName: on, containers: [{ name, resources: { requests: { memory: '1Gi' } } }], initContainers: [{ name: 'first', resources: { requests: { memory: '3Gi' } } }, { name: 'beside', restartPolicy: 'Always', resources: { requests: { memory: '512Mi' } } }] }, status: { phase } })
  const { bodies } = mapKubernetes({
    nodes: [node('a', { pool: 'plain' }), node('b', { pool: 'other' }), node('g', { pool: 'gpu' }, taint, '1')],
    deployments: [app('any', {}), app('chosen', { nodeSelector: { pool: 'other' } }), app('gpu', gpu), app('door', {}), app('web', {}),
      app('brave', { tolerations: [{ operator: 'Exists' }], affinity: { nodeAffinity: { requiredDuringSchedulingIgnoredDuringExecution: { nodeSelectorTerms: [{ matchExpressions: [{ key: 'pool', operator: 'NotIn', values: ['plain'] }] }] } } } }),
      app('apart', { affinity: { podAntiAffinity: { requiredDuringSchedulingIgnoredDuringExecution: [{ topologyKey: 'kubernetes.io/hostname', labelSelector: { matchLabels: { app: 'apart' } } }] } } })],
    pods: [pod('any', 'a'), pod('gone', 'a', 'Succeeded')],
    services: [{ metadata: meta('door'), spec: { type: 'LoadBalancer', selector: { app: 'door' } } }, { metadata: meta('web'), spec: { selector: { app: 'web' } } }],
    routes: [{ metadata: { ...meta('web'), annotations: { public: 'true' } }, spec: { parentRefs: [{ name: 'main' }], hostnames: ['web.example.lan'], rules: [{ backendRefs: [{ name: 'web' }] }] } }],
  } as unknown as Lists, { ...config, kubernetes: { ...config.kubernetes!, publicRoutes: ['public=true'] } })
  const get = (id: string) => bodies.find((b) => b.id === id)!
  expect([get('lab/any').hosts, get('lab/chosen').hosts, get('lab/gpu').hosts, get('lab/brave').hosts]).toEqual([undefined, ['node/b'], ['node/g'], ['node/b', 'node/g']])
  expect(get('lab/any').moons[0].requestBytes).toBe(3 * 2 ** 30)
  expect(get('node/a').reservedBytes).toBe(3 * 2 ** 30)
  expect(get('node/b').reservedBytes).toBe(0)
  expect(get('lab/apart').spread).toBe(true)
  expect([get('lab/web').via, get('lab/web').reach, get('lab/door').via]).toEqual(['lab/door', 'internet', undefined])
})

test('a shared GPU is one card, two GPUs are two', () => {
  const node = (gpu: string, labels: Record<string, string> = {}) => ({ metadata: { labels }, status: { capacity: { 'nvidia.com/gpu': gpu } } })
  const shared = node('4', { 'nvidia.com/gpu.count': '1', 'nvidia.com/gpu.product': 'Tesla-P4-SHARED', 'nvidia.com/gpu.memory': '8192' })
  expect(gpuOf(shared)).toEqual({ cards: 1, shares: 4 })
  expect(gpuText(shared, gpuOf(shared)!)).toBe('Tesla P4, 8 GB, in 4 shares')
  expect(gpuOf(node('2', { 'nvidia.com/gpu.count': '2' }))).toEqual({ cards: 2, shares: 1 })
  expect(gpuOf(node('8', { 'nvidia.com/gpu.count': '2' }))).toEqual({ cards: 2, shares: 4 })
  // Without the labels, each one offered is a card. None offered: none.
  expect([gpuOf(node('2')), gpuOf(node('0')), gpuOf({})]).toEqual([{ cards: 2, shares: 1 }, undefined, undefined])
})

test('an Ingress gives each app the name that leads to it', () => {
  const service = (n: string) => ({ metadata: meta(n), spec: { selector: { app: n } } }), rule = (host: string, to: string) => ({ host, http: { paths: [{ path: '/', pathType: 'Prefix', backend: { service: { name: to } } }] } })
  const { bodies } = mapKubernetes({ deployments: [workload('photos'), workload('music')], services: [service('photos'), service('music')], ingresses: [{ metadata: meta('all'), spec: { tls: [{}], rules: [rule('*.example.lan', 'music'), rule('photos.example.lan', 'photos'), rule('music.example.lan', 'music')] } }] } as unknown as Lists)
  expect(bodies.map(b => [b.name, b.url])).toEqual([['Photos', 'https://photos.example.lan'], ['Music', 'https://music.example.lan']])
})
