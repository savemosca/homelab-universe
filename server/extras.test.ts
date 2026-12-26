import { expect, it, vi } from 'vitest'
import type { Body } from '../shared/universe.ts'
import { certificates } from './collectors/certificates.ts'
import { mergeMetrics, streak } from './collectors/metrics.ts'
import { gather, mergeBackups } from './collectors/veeam.ts'

const body = (id: string, extra: Partial<Body>): Body => ({ id, systemId: 's', kind: 'app', name: id, status: 'healthy', restarts: 0, moons: [], volumes: [], schedules: [], facts: [], ...extra })
const moon = (name: string) => ({ id: name, name, status: 'healthy' as const, restarts: 0 })
const s = (value: number, metric = {}) => ({ metric, value: [0, String(value)] as [number, string] })

it('writes readings onto the bodies they are about', () => {
  const player = body('media/player', { namespace: 'media', moons: [moon('player-1')], volumes: [{ name: 'films', shared: false, capacityBytes: 1 }] }), guard = body('edge/crowdsec', { moons: [moon('g')] })
  const card = body('node/a', { kind: 'node', facts: [{ label: 'GPUs', value: '4' }] })
  const whole = mergeMetrics([player, guard, card], {
    flags: [s(1, { flag: 'OB' })], charge: [s(80)], load: [s(30)], runtime: [s(0)], alerts: [s(39)], bans: [s(15, { origin: 'CAPI' }), s(2, { origin: 'crowdsec' })], gpu: [s(0.4)],
    disks: [s(9, { namespace: 'media', persistentvolumeclaim: 'films' })], sizes: [s(10, { namespace: 'media', persistentvolumeclaim: 'films' })], sending: [s(5e6, { namespace: 'media', pod: 'player-1' })], streakDays: 12,
  })
  expect(whole).toEqual({ power: { battery: true, low: false, charge: 0.8, load: 0.3, minutes: undefined }, shield: { alerts: 39, banned: 2, known: 15, bodyId: 'edge/crowdsec' }, streakDays: 12 })
  expect([player.volumes[0].usedBytes, player.volumes[0].capacityBytes, player.sendingBytes, card.gpuRatio]).toEqual([9, 10, 5e6, 0.4])
  expect(mergeMetrics([], {})).toEqual({ power: undefined, shield: undefined, streakDays: undefined })
})
it('counts the days since the last break', () => {
  const days = (...n: number[]) => n.map((x, i): [number, string] => [i, String(x)])
  expect([streak(days(23, 288, 200, 287, 288)), streak(days(288, 100)), streak([])]).toEqual([2, 0, 0])
})
it('tells a good copy from an old or failed one, and leaves machines without any alone', () => {
  const list = gather([{ name: 'BOX1' }, { name: 'BOX1', lastRunFailed: true }, { name: 'box2' }, { name: 'BOX3' }], [{ name: 'BOX1', creationTime: '2026-01-09T10:00:00Z' }, { name: 'box2', creationTime: '2026-01-01T10:00:00Z' }, { name: 'BOX2', creationTime: '2026-01-09T12:00:00Z' }])
  const [a, b, c, d] = ['BOX1', 'BOX2', 'BOX3', 'BOX4'].map(n => body(n, { kind: 'vm', facts: [{ label: 'VM', value: n }] }))
  mergeBackups([a, b, c, d], list, 48, Date.parse('2026-01-10T10:00:00Z'))
  expect([a, b, c, d].map(x => x.backup)).toEqual([{ at: '2026-01-09T10:00:00.000Z', failed: true, good: false }, { at: '2026-01-09T12:00:00.000Z', failed: false, good: true }, { at: undefined, failed: false, good: false }, undefined])
})
it('asks each address once an hour', async () => {
  const look = vi.fn(async (host: string) => host === 'b.example' ? undefined : '2026-02-01T00:00:00.000Z'), run = certificates(look)
  const bodies = [body('a', { url: 'https://a.example/x' }), body('a2', { url: 'https://a.example' }), body('b', { url: 'https://b.example:8443' }), body('c', { url: 'http://c.example' })]
  await run(bodies, 0)
  expect(look.mock.calls.map(c => c.slice(0, 2))).toEqual(expect.arrayContaining([['a.example', 443], ['b.example', 8443]]))
  await run(bodies, 1000)
  expect(look).toHaveBeenCalledTimes(2)
  expect(bodies.map(b => b.certificateUntil?.slice(0, 7))).toEqual(['2026-02', '2026-02', undefined, undefined])
})
