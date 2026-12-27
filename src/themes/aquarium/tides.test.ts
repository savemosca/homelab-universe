import { expect, it } from 'vitest'
import { demo } from '../../../server/demo.ts'
import type { Universe } from '../../../shared/universe.ts'
import { isPink, tides } from './tides.ts'

const calm = () => { const u = structuredClone(demo()) as Universe; for (const b of u.systems.flatMap((s) => s.bodies)) if (b.status === 'down' || b.status === 'degraded') b.status = 'healthy'; return u }
const app = (u: Universe, n = 0) => u.systems.flatMap((s) => s.bodies).filter((b) => b.kind === 'app' && b.status === 'healthy')[n]
it('sends nobody when nothing happened', () => { expect(tides(calm(), calm())).toEqual([]) })
it('sends the moray when something breaks, and once for all of it', () => {
  const u = calm(), a = app(u), b = app(u, 1); a.status = 'degraded'; b.status = 'down'
  expect(tides(calm(), u)).toEqual([{ kind: 'moray', bodyId: b.id, text: `${b.name} is down, and 1 more` }])
  expect(tides(u, structuredClone(u))).toEqual([])
})
it('sends the dolphins when the last thing works again, or a machine is back', () => {
  const bad = calm(), a = app(bad), b = app(bad, 1); a.status = b.status = 'down'
  const half = structuredClone(bad); half.systems.flatMap((s) => s.bodies).find((x) => x.id === a.id)!.status = 'healthy'
  expect(tides(bad, half)).toEqual([])
  expect(tides(half, calm())).toEqual([{ kind: 'dolphins', text: 'Everything works again' }])
  const off = structuredClone(half), node = off.systems.flatMap((s) => s.bodies).find((x) => x.kind === 'node')!; node.status = 'down'
  expect(tides(off, half)).toEqual([{ kind: 'dolphins', bodyId: node.id, text: `${node.name} is back` }])
})
it('sends the serpent when a machine stops, once, and not the moray', () => {
  const u = calm(), node = u.systems.flatMap((s) => s.bodies).find((x) => x.kind === 'node')!; node.status = 'degraded'; expect(tides(calm(), u)).toEqual([])
  const off = structuredClone(u); off.systems.flatMap((s) => s.bodies).find((x) => x.id === node.id)!.status = 'down'
  expect(tides(u, off)).toEqual([{ kind: 'serpent', bodyId: node.id, text: `${node.name} has stopped` }]); expect(tides(off, off)).toEqual([])
})
it('has a pink dolphin now and then', () => { expect(Array.from({ length: 21 }, (_, i) => i).filter(isPink)).toEqual([6, 13, 20]) })
it('sends the crab after a good backup and the squid after a scan', () => {
  const u = calm(), vm = u.systems.flatMap((s) => s.bodies).find((b) => b.kind === 'vm')!, was = calm(), old = was.systems.flatMap((s) => s.bodies).find((b) => b.id === vm.id)!
  old.backup = { at: '2026-01-01T00:00:00Z', failed: false, good: true }; vm.backup = { at: '2026-01-02T00:00:00Z', failed: false, good: true }
  was.scan = { at: '2026-01-01T00:00:00Z', images: 40, failed: 0 }; u.scan = { at: '2026-01-02T00:00:00Z', images: 41, failed: 0 }
  expect(tides(was, u).map((v) => v.kind)).toEqual(['crab', 'squid'])
  vm.backup.failed = true; expect(tides(was, u).map((v) => v.kind)).toEqual(['squid'])
})
