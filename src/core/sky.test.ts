import { expect, it } from 'vitest'
import type { Body, Universe } from '../../shared/universe.ts'
import { aligned, isRare, news, showerOn } from './sky.ts'

const app = (id: string, extra: Partial<Body> = {}): Body => ({ id, name: id, systemId: 's', kind: 'app', status: 'healthy', restarts: 0, moons: [{ id: 'p', name: 'p', status: 'healthy', restarts: 0 }], volumes: [], schedules: [], facts: [], ...extra })
const make = (...bodies: Body[]): Universe => ({ title: 't', generatedAt: '', mode: 'live', links: [], sources: [], systems: [{ id: 's', name: 's', tagline: '', color: '#fff', bodies }] })
const job = (cron: string, lastSuccess: string) => ({ schedules: [{ name: 'backup', cron, suspended: false, lastSuccess }] })

it('sends a comet for a daily job, not for an hourly one', () => {
  const run = (cron: string) => news(make(app('a', job(cron, '2026-01-01T05:00:00Z'))), make(app('a', job(cron, '2026-01-02T05:00:00Z')))).map((e) => e.kind)
  expect(run('45 5 * * *')).toEqual(['comet'])
  expect(run('18 * * * *')).toEqual([])
  expect(['*/5 1 * * *', '0 */2 * * *', '0 1,13 * * *'].some(isRare)).toBe(false)
})
it('lights a nova when an app recovers or is born, and only then', () => {
  expect(news(make(app('a', { status: 'down' })), make(app('a'))).map((e) => e.text)).toEqual(['Nova: a shines again'])
  expect(news(make(app('a')), make(app('a'), app('b'))).map((e) => e.text)).toEqual(['New star: b'])
  expect(news(make(app('a')), make(app('a')))).toEqual([])
  expect(news(make(), make(...['a', 'b', 'c', 'd'].map((x) => app(x))))).toEqual([])
})
it('knows the nights of the showers', () => {
  expect(showerOn(new Date(2026, 7, 13))).toBe('Perseids')
  expect(showerOn(new Date(2027, 11, 14))).toBe('Geminids')
  expect(showerOn(new Date(2026, 5, 1))).toBeUndefined()
})
it('finds three orbits in a line, also across the zero', () => {
  const p = (id: string, ring: number, angle: number) => ({ id, ring, angle })
  expect(aligned([p('c', 2, 0.02), p('a', 0, 6.27), p('b', 1, 0.01), p('x', 1, 2)])).toEqual(['a', 'b', 'c'])
  expect(aligned([p('a', 0, 1), p('b', 0, 1.01), p('c', 1, 1.02)])).toBeUndefined()
})
