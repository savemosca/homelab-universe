import { afterEach, expect, it, vi } from 'vitest'
import type { Body } from '../../../shared/universe.ts'
import { mergeMachines } from '../machines.ts'
import { machineOf, vsphereCollector } from './index.ts'

const body = (id: string, extra: Partial<Body>): Body => ({ id, systemId: 's', kind: 'vm', name: id, status: 'unknown', restarts: 0, moons: [], volumes: [], schedules: [], facts: [], ...extra })
afterEach(() => { vi.unstubAllGlobals() })

it('completes known machines, adds the others, and tells each what it runs on', () => {
  const files = body('files', { facts: [{ label: 'VM', value: 'BOX05' }], memoryBytes: 1 })
  const old = body('old', { status: 'down' })
  const node = body('node/worker-1', { kind: 'node', name: 'worker 1' })
  const vm = (name: string, power_state = 'POWERED_ON') => ({ vm: `vm-${name}`, name, power_state, cpu_count: 2, memory_size_MiB: 2048 })
  const r = mergeMachines([files, old, node], [vm('box05'), vm('OLD', 'POWERED_OFF'), vm('worker-1'), vm('LAB1'), vm('LAB2', 'POWERED_OFF')].map(m => machineOf(m, 'host')), { system: 's', of: 'vSphere' })
  expect(files).toMatchObject({ memoryBytes: 2 * 1024 ** 3, status: 'healthy' })
  expect(old.status).toBe('dormant')
  expect(r.bodies.map(b => [b.name, b.status])).toEqual([['LAB1', 'healthy'], ['LAB2', 'dormant']])
  expect(r.links.map(l => `${l.from} ${l.kind} ${l.to}`)).toEqual(['files', 'old', 'node/worker-1', 'vm/vm-LAB1', 'vm/vm-LAB2'].map(id => `${id} runs-on host`))
})

it('reuses its session, renews it once, and does not repeat a refused login until the secret changes', async () => {
  vi.useFakeTimers()
  const calls: string[] = []
  let valid = 'a', next = 'a', refuse = false, version = '1'
  vi.stubGlobal('fetch', async (url: URL, init: RequestInit) => {
    calls.push(`${init.method ?? 'GET'} ${url.pathname}`)
    if (init.method === 'POST') return refuse ? new Response('', { status: 401 }) : Response.json(next)
    return new Headers(init.headers).get('vmware-api-session-id') === valid ? Response.json([]) : new Response('', { status: 401 })
  })
  const read = vsphereCollector({ url: 'https://vc.example.com', system: 's', secret: 'secret/vc' }, { secrets: async () => ({ data: { username: 'u', password: 'p' }, version }), renew() {} })
  await read(); await read()
  expect(calls).toEqual(['POST /api/session', 'GET /api/vcenter/vm', 'GET /api/vcenter/vm'])
  valid = next = 'b'
  await read()
  valid = next = 'c'; refuse = true
  await expect(read()).rejects.toThrow('login refused')
  const logins = () => calls.filter(c => c.startsWith('POST')).length, before = logins()
  vi.advanceTimersByTime(61000)
  await expect(read()).rejects.toThrow('login refused')
  expect(logins()).toBe(before)
  vi.advanceTimersByTime(61000)
  version = '2'; refuse = false
  await expect(read()).resolves.toEqual([])
  vi.useRealTimers()
})
