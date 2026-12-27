import { expect, it } from 'vitest'
import type { Universe } from '../../shared/universe.ts'
import { demo } from '../demo.ts'
import { brief } from './brief.ts'
import { chronicle, guide, signsNow, signsOn } from './signs.ts'
import { guard, languageOf, verdictsOf } from './verdicts.ts'
import { themes } from '../themes.ts'

const u = demo(), all = u.systems.flatMap((s) => s.bodies)
it('knows the whole legend of the theme, in every answer', () => {
  expect(themes.map((t) => t.id)).toEqual(['planets', 'night-desk', 'blueprint', 'aquarium'])
  for (const { id: voice, legend: groups } of themes) {
    const { system } = brief(u, { question: 'x', turns: [], voice })
    for (const s of groups.flatMap((g) => g.signs)) expect(system).toContain(`- ${s.name}: ${s.text}`)
  }
  expect(guide()).toMatch(/every 15 seconds/)
})
it('says what lights a sign up, with the reading', () => {
  const node = all.find((b) => b.kind === 'node' && b.cpuRatio !== undefined)!, down = all.find((b) => b.status === 'down')!
  expect(signsOn(u, node).join()).toMatch(/Polar lights.*CPU \d+%/)
  expect(signsOn(u, down).join()).toContain('Smoke and fire')
  expect(signsNow(u).join()).toContain(down.name)
  expect(signsNow(u, 'blueprint').join()).not.toMatch(/Smoke|Constellation/)
  // Every theme with events in its own words, and only in words that its legend explains.
  expect(signsOn(u, down, 'aquarium').join()).toContain('Red bones')
  expect(signsNow(u, 'aquarium').join()).not.toMatch(/Smoke|Storm|Volcano|Constellation|Barrier tape/)
  const { words, legend } = themes.find((t) => t.id === 'aquarium')!, known = legend.flatMap((g) => g.signs.map((s) => s.name))
  for (const k of ['down', 'degraded', 'ring', 'cpu', 'gpu', 'closed', 'waiting', 'database', 'page', 'hole', 'restarted', 'backup', 'sending', 'battery', 'streak', 'ward', 'cargo', 'nova', 'comet', 'job', 'burst', 'moved'] as const) expect(known.some((n) => n.startsWith(words![k])), words![k]).toBe(true)
  expect(brief(u, { question: "cosa significa l'aurora?", turns: [], bodyId: node.id }).user).toMatch(new RegExp(`On ${node.name}: .*Polar lights`))
})
it('speaks of monuments only where the theme has them', () => {
  const said = (voice: string) => all.filter((b) => b.kind === 'app').flatMap((b) => signsOn(u, b, voice)).filter((x) => /one of the oldest apps/.test(x))
  expect(said('planets')[0]).toMatch(/^Monument: /)
  expect(said('aquarium')).toEqual([])
})
it('remembers what was seen, and why', () => {
  const log = chronicle(), at = Date.parse('2026-01-01T10:00:00Z'), next = structuredClone(u) as Universe
  const app = next.systems.flatMap((s) => s.bodies).find((b) => b.kind === 'app' && b.moons.length === 1 && b.status === 'healthy')!, to = all.find((b) => b.kind === 'node' && b.id !== app.moons[0].nodeId)!
  app.moons[0].nodeId = to.id; next.generatedAt = new Date(at).toISOString()
  log.add(u, at - 15000); expect(log.lately(at)).toEqual([])
  log.add(next, at)
  expect(log.lately(at + 12e4)[0]).toMatch(new RegExp(`^2 minutes ago, Flight between planets: ${app.name} moved from .+ to ${to.name}$`))
  expect(log.lately(at + 12e4, 'aquarium')[0]).toContain('Swim between shoals')
})
it('lets through only comparisons that the readings bear out', () => {
  const v = verdictsOf(u), say = (text: string, l: 'it' | 'en' = 'it') => { const g = guard(v, l, '85%'); return g.pass(text) + g.pass('', true) }, worst = v.find((x) => x.subject === 'security')!
  expect(say('È aperto. Qui girano le app con le falle peggiori. Ha 85% di memoria.')).toBe('È aperto. Ha 85% di memoria.')
  expect(say(`${worst.names[0]} è l'app con le falle peggiori di tutte.`)).toBe(worst.it)
  for (const fine of ['Quando è rossa, la copia più vecchia è fallita.', 'Più lavora la CPU, più gira veloce.', 'Non è più in errore.', 'Il riflesso è la CPU: a 16% è debole.', 'Apri `kubectl top` e guarda il peggiore.']) expect(say(fine)).toBe(fine)
  expect(say('The most dangerous app is here. All is well.', 'en')).toBe('All is well.')
  const g = guard(v, 'it', 'usa 512 MB'); g.pass('Usa 512 MB, non 777 MB.', true); expect([...g.unsure]).toEqual(['777'])
  expect([languageOf('cosa significa l’aurora?'), languageOf('what is the ring?'), languageOf('Grafana')]).toEqual(['it', 'en', undefined])
})
