import { beforeEach, expect, it } from 'vitest'
import type { Body, Universe } from '../universe.ts'
import { mend, mends } from './mend.ts'

const risk = { exploited: 1, critical: 0, holes: [{ id: 'CVE-1', pkg: 'p', installed: '1', severity: 'high', exploited: true }] }
const read = (extra: Partial<Body>, scan = true): Universe => ({ title: 't', generatedAt: '', mode: 'live', links: [], sources: [], ...scan && { scan: { at: '', images: 1, failed: 0 } }, systems: [{ id: 's', name: 's', tagline: '', color: '#fff', bodies: [{ id: 'a', name: 'a', systemId: 's', kind: 'app', status: 'healthy', restarts: 0, moons: [], volumes: [], schedules: [], facts: [], ...extra }] }] })
/** What each reading after the first leads to. */
const follow = (...list: Universe[]) => list.slice(1).map((u, i) => [mend(list[i], u, i * 1000).length, mends.get('a')?.phase])
beforeEach(() => mends.clear())

it('lets a crack cool until a scan finds the new image clean', () => {
  expect(follow(read({ risk }), read({ unscanned: 'new' }), read({ unscanned: 'new' }), read({}), read({}))).toEqual([[0, 'cooling'], [0, 'cooling'], [1, 'closed'], [0, 'closed']])
  mend(read({}), read({}), 60000)
  expect(mends.size).toBe(0)
})
it('opens the crack again when the new image has a hole too', () => {
  expect(follow(read({ risk }), read({ unscanned: 'new' }), read({ risk }))).toEqual([[0, 'cooling'], [0, undefined]])
})
it('calls nothing closed without a scan that says so', () => {
  expect(follow(read({ risk }), read({}, false), read({ risk }))).toEqual([[0, 'cooling'], [0, undefined]])
  expect(follow(read({ risk }), read({ status: 'dormant' }))).toEqual([[0, 'cooling']])
  mends.clear()
  const critical = { ...risk, exploited: 0, critical: 1 }
  expect(follow(read({ risk: critical, reach: 'internet' }), read({ risk: critical }))).toEqual([[0, undefined]])
  expect(follow(read({ unscanned: 'new' }), read({}))).toEqual([[0, undefined]])
})
