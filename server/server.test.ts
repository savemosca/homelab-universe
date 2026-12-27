import { homedir } from 'node:os'
import { afterEach, expect, test, vi } from 'vitest'
import { loadConfig, parseConfig } from './config.ts'
import { z } from 'zod'
import { demo } from './demo.ts'
import { allowedIcon, iconUrl, Icons } from './icons.ts'
import { buildServer, summary } from './index.ts'
import type { KubernetesSettings } from './sources/kubernetes/index.ts'
import { snapshots } from './snapshot.ts'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const yaml = `
title: Test
iconHosts: [example.com]
systems:
  - { id: empty, name: Empty, tagline: Empty, color: "#ffffff" }
  - id: lab
    name: Lab
    tagline: Lab
    color: "#abcd12"
    bodies:
      - { id: box, name: Box, kind: vm, memoryGb: 1, facts: { Cores: 2 } }
`
const cluster = '\nkubernetes: { nodesSystem: lab, defaultSystem: lab }'

test('config defaults, example, forced demo and readable errors', () => {
  vi.stubEnv('DEMO', '0')
  vi.stubEnv('UNIVERSE_CONFIG', 'config/universe.example.yaml')
  expect(loadConfig()?.systems).toHaveLength(3)
  vi.stubEnv('UNIVERSE_CONFIG', 'server/nonexistent.yaml')
  expect(() => loadConfig()).toThrow('nonexistent.yaml')
  vi.stubEnv('DEMO', '1')
  expect(loadConfig()).toBeUndefined()
  expect(parseConfig(yaml).refreshSeconds).toBe(15)
  expect(() => parseConfig(yaml + 'refreshSeconds: 0')).toThrow('refreshSeconds')
  expect(() => parseConfig(yaml.replace('id: empty', 'id: lab'))).toThrow('Duplicate')
  expect(() => parseConfig(yaml.replace('kind: vm', 'kind: vm, url: "javascript:alert(1)"'))).toThrow('url')
  expect(() => parseConfig(yaml + cluster.replace('nodesSystem: lab', 'nodesSystem: missing'))).toThrow('nodesSystem')
})

test('never selects ambient kubectl context outside a cluster', () => {
  vi.stubEnv('KUBERNETES_SERVICE_HOST', undefined)
  vi.stubEnv('KUBECONFIG', '/unused')
  expect(() => parseConfig(yaml + cluster)).toThrow('kubeconfig')
  const k = parseConfig(yaml + cluster.replace('{', '{ kubeconfig: ~/lab,')).kubernetes as KubernetesSettings
  expect(k.kubeconfig).toBe(homedir() + '/lab')
  vi.stubEnv('KUBERNETES_SERVICE_HOST', '192.0.2.1')
  expect((parseConfig(yaml + cluster).kubernetes as KubernetesSettings).enabled).toBe(true)
})

test('icon sources, normalization and literal host guard', () => {
  for (const host of ['127.1', '2130706433', 'localhost.', 'sub.LOCALHOST', '[::1]', '192.0.2.1'])
    expect(allowedIcon('https://' + host + '/icon', [host, new URL('https://' + host).hostname])).toBe(false)
  expect(allowedIcon('http://example.com/a', ['example.com'])).toBe(false)
  expect(allowedIcon('https://example.com/a', ['example.com'])).toBe(true)
  expect(iconUrl('foo.svg')).toEqual(iconUrl('foo.png'))
  expect(iconUrl('foo')).toEqual(iconUrl('foo.png'))
  expect(iconUrl('mdi-test')).toBeUndefined()
  expect(iconUrl('si-test')).toBeUndefined()
})

test('icon cache only serves current IDs and caches rejected images', async () => {
  const mock = vi.fn().mockResolvedValueOnce(new Response('bad', { headers: { 'Content-Type': 'text/html' } }))
    .mockResolvedValueOnce(new Response(new Uint8Array(1024 ** 2 + 1), { headers: { 'Content-Type': 'image/png' } }))
    .mockResolvedValueOnce(new Response('ok', { headers: { 'Content-Type': 'image/png' } }))
  vi.stubGlobal('fetch', mock)
  const icons = new Icons(['example.com'])
  const body = demo().systems[1].bodies[0]
  expect(icons.get('https://example.com')).toBeUndefined()
  for (const path of ['bad', 'large', 'ok']) {
    icons.publish([{ ...body, icon: 'https://example.com/' + path }])
    const image = await icons.get(body.id)
    expect(image?.data.toString()).toBe(path === 'ok' ? 'ok' : undefined)
    expect(await icons.get(body.id)).toBe(image)
  }
  expect(mock).toHaveBeenCalledTimes(3)
  icons.publish([])
  expect(icons.get(body.id)).toBeUndefined()
})

test('refresh coalesces, retains good data and reports its age', async () => {
  vi.useFakeTimers()
  const config = parseConfig(yaml + cluster.replace('{', '{ kubeconfig: /unused,'))
  const body = { ...demo().systems[1].bodies[0], systemId: 'lab', icon: 'https://example.com/icon.png' }
  const collect = vi.fn().mockResolvedValueOnce({ bodies: [body], links: [], message: 'Unavailable: HTTPRoutes.' })
    .mockRejectedValue(new Error('private'))
  const store = snapshots(config, [{ id: 'kubernetes', name: 'Kubernetes', order: 10, schema: z.any(), open: () => ({ async read() { const { bodies, message } = await collect(); return d => { d.add(bodies); return message } } }) }])
  const first = store.refresh()
  expect(store.refresh()).toBe(first)
  const result = await first
  expect(result.sources.at(-1)?.message).toContain('HTTPRoutes')
  expect(result.systems.map(s => s.id)).toEqual(['lab'])
  expect(result.systems[0].bodies[0]).toMatchObject({ status: 'unknown', memoryBytes: 2 ** 30, facts: [{ label: 'Cores', value: '2' }] })
  expect(result.systems[0].bodies[1].icon).toBe('/api/icon/media%2Flantern-cinema')
  vi.advanceTimersByTime(27000)
  const stale = await store.refresh()
  expect(stale.sources.at(-1)).toMatchObject({ ok: false, message: expect.stringContaining('27 seconds') })
  expect(stale.systems).toEqual(result.systems)
  expect(collect).toHaveBeenCalledTimes(2)
})

test('demo has unique bodies, valid edges, stable identity, bounded ratios and animated load', () => {
  const universe = demo(10000000000)
  const bodies = universe.systems.flatMap(s => s.bodies)
  const ids = new Set(bodies.map(b => b.id))
  expect(ids.size).toBe(50)
  expect(new Set(bodies.map(b => b.status)).size).toBe(5)
  for (const link of universe.links) expect(ids.has(link.from) && ids.has(link.to)).toBe(true)
  for (const body of bodies) {
    expect(body.icon).toBeUndefined()
    for (const moon of body.moons) expect(ids.has(moon.nodeId!)).toBe(true)
    if (body.kind === 'node') expect(body.cpuRatio! >= 0 && body.cpuRatio! <= 1).toBe(true)
  }
  expect(demo(10000000000)).toEqual(universe)
  expect(demo(10000015000).systems[0].bodies[0].cpuCores).not.toBe(bodies[0].cpuCores)
})

test('HTTP surface is read-only and proxies encoded IDs without leaking upstream URLs', async () => {
  const mock = vi.fn(async () => new Response('png', { headers: { 'content-type': 'image/png' } }))
  vi.stubGlobal('fetch', mock)
  const app = await buildServer(parseConfig(yaml.replace('id: box', 'id: lab/box, icon: https://example.com/icon')))
  try {
    const response = await app.inject('/api/universe')
    expect(response.headers['content-security-policy']).toContain("frame-ancestors 'self'")
    expect(response.headers['x-content-type-options']).toBe('nosniff')
    expect(response.body).not.toContain('example.com')
    expect((await app.inject('/api/health')).json().ok).toBe(true)
    expect((await app.inject({ method: 'POST', url: '/api/universe' })).statusCode).toBe(405)
    expect((await app.inject('/api/icon/missing')).statusCode).toBe(404)
    expect((await app.inject('/api/icon/lab%2Fbox')).body).toBe('png')
    expect(mock).toHaveBeenCalledOnce()
  } finally {
    await app.close()
  }
})

test('sums up for a card elsewhere', () => {
  const sum = summary(demo(0))
  expect(sum).toMatchObject({ status: '2 to look at', clients: 34 })
  expect(sum.apps).toBeGreaterThan(20)
  expect(sum.freeMemoryBytes).toBeGreaterThan(0)
})
