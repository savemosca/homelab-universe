import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, expect, it } from 'vitest'
import type { Part } from '../../shared/ask.ts'
import { todosOf } from '../../shared/rules/todo.ts'
import { finder, mentions } from '../../shared/rules/names.ts'
import { assistant, type Ask } from './index.ts'
import { actOf, plainAct, sieve, wantsAct } from './acts.ts'
import { brief } from './brief.ts'
import { named } from './names.ts'
import { demo } from '../demo.ts'
import { buildServer } from '../index.ts'

const u = demo(), all = u.systems.flatMap((s) => s.bodies), ask = (question: string, more: Partial<Ask> = {}): Ask => ({ question, deep: false, turns: [], ...more })
const body = (name: string) => all.find((b) => b.name === name)!
let model: Server | undefined
afterEach(() => { model?.closeAllConnections(); model?.close(); model = undefined })
/** A model that answers with these lines, and says what it was asked. */
async function fake(lines: string[], status = 200, hold = false) {
  const seen: { body: { model: string; messages: { role: string; content: string }[] }; key?: string; left: boolean }[] = []
  model = createServer((req, res) => {
    let text = ''
    req.on('data', (d) => { text += d }).on('end', () => {
      const one = { body: JSON.parse(text), key: req.headers.authorization, left: false }
      seen.push(one)
      res.on('close', () => { one.left = !res.writableEnded })
      res.writeHead(status, { 'Content-Type': 'text/event-stream' })
      for (const l of lines) res.write(l)
      if (!hold) res.end()
    })
  })
  await new Promise<void>((done) => model!.listen(0, '127.0.0.1', done))
  return { url: `http://127.0.0.1:${(model.address() as AddressInfo).port}/v1`, seen }
}
const said = (delta: object, end?: string) => `data: ${JSON.stringify({ choices: [{ delta, finish_reason: end }] })}\n\n`
const collect = async (parts: AsyncGenerator<Part>) => { const out: Part[] = []; for await (const p of parts) out.push(p); return out }

it('finds what a question names, the longer name first', () => {
  const list = [{ id: 'm/sonarr', name: 'Sonarr' }, { id: 'm/sonarr-exporter', name: 'Sonarr exporter' }, { id: 'h/home', name: 'Home' }, { id: 'x/perche', name: 'Perché' }] as typeof all
  expect(named(list, 'why is the sonarr exporter down?').map((b) => b.id)).toEqual(['m/sonarr-exporter'])
  expect(named(list, 'Sonarr, e il sonarr-exporter?').map((b) => b.id)).toEqual(['m/sonarr-exporter', 'm/sonarr'])
  expect(named(list, 'who is at home').map((b) => b.id)).toEqual([])
  expect(named(list, 'is Home fine').map((b) => b.id)).toEqual(['h/home'])
})
it('gives the facts that a question is about, and stays small', () => {
  const sick = body('Greenhouse'), node = all.find((b) => b.kind === 'node')!
  const why = brief(u, ask(`Why is ${sick.name} down?`))
  expect(why.about).toContain(sick.id)
  expect(why.user).toContain(sick.statusReason)
  const stop = brief(u, ask('Cosa succede se si ferma?', { bodyId: node.id }))
  expect(stop.read).toContain('a simulation')
  expect(stop.user).toContain(`If ${node.name} stopped`)
  // The subject of the question before holds on.
  expect(brief(u, ask('and if it stops?', { turns: [{ question: `How is ${sick.name}?`, answer: 'Down.' }] })).about).toContain(sick.id)
  expect(brief(u, ask('quali dischi si riempiono?')).read).toContain('disks')
  // Folders of one share are one disk.
  const shared = structuredClone(u), two = shared.systems.flatMap((x) => x.bodies).filter((b) => b.kind === 'app').slice(0, 2)
  two.forEach((b, i) => { b.volumes = [{ name: `media-${i}`, capacityBytes: 1e12, usedBytes: 9e11, source: `//nas.lan/folder-${i}`, fullInDays: 1, shared: true }] })
  expect(brief(shared, ask('which disk is full?')).user.match(/The share on nas, used by/g)).toHaveLength(1)
  expect(brief(u, ask('tell me something')).read).toEqual(['the list of things to do'])
  // An item of the list by its title, and a simulation that is on the map.
  const item = todosOf(u)[0], how = brief(u, ask(`${item.title}: what does it mean?`))
  expect(how.about).toEqual(expect.arrayContaining(item.ids))
  expect(how.user).toContain(`[${item.grade}] ${item.title}. ${item.why}`)
  expect(brief(u, ask('and Plex?', { simulated: node.id })).user).toContain(`If ${node.name} stopped`)
  const heavy = brief(u, ask('memoria cpu dischi backup sicurezza aggiornamenti riavvii rete certificati nodi cron stop', { bodyId: node.id }))
  expect(heavy.user.length).toBeLessThan(20_000)
  // What a server may keep from one question to the next is the same.
  expect(heavy.system).toBe(why.system)
})
it('passes the answer on as it comes, and says when it was thought over', async () => {
  const whole = said({ reasoning_content: 'hm' }) + said({ content: 'Tutto ' }) + said({ content: 'bene.' }, 'stop') + 'data: [DONE]\n\n'
  const { url, seen } = await fake([whole.slice(0, 40), whole.slice(40)]), answer = assistant({ url, model: 'm', deepModel: 'deep', secret: 'secret/x' }, { read: async () => ({ data: { key: 'k1' }, version: '1' }) })
  const parts = await collect(answer(() => u, ask('Come va?', { deep: true, turns: [{ question: 'a', answer: 'b' }] }), new AbortController().signal))
  expect(parts.map((p) => p.text).join('')).toBe('Tutto bene.')
  expect(parts.some((p) => p.thinking)).toBe(true)
  expect([seen[0].key, seen[0].body.model, seen[0].body.messages.map((m) => m.role)]).toEqual(['Bearer k1', 'deep', ['system', 'user', 'assistant', 'user']])
})
it('tells what went wrong in words, without what the other side said', async () => {
  const one = async (lines: string[], status = 200) => { const { url } = await fake(lines, status); const e = await collect(assistant({ url, model: 'm' })(() => u, ask('x'), new AbortController().signal)).catch((e: Error) => e.message); model!.close(); return e }
  expect(await one(['key sk-secret is wrong'], 401)).toBe('The model does not accept the key of this map.')
  expect(await one([], 429)).toMatch(/too much to do/)
  expect(await one([said({})])).toMatch(/without an answer/)
  expect(await one(['data: {"error":{"message":"sk-secret"}}\n\n'])).toMatch(/not answering/)
  expect(await collect(assistant({ url: 'http://127.0.0.1:1', model: 'm' })(() => u, ask('x'), new AbortController().signal)).catch((e: Error) => e.message)).toMatch(/not answering/)
})
it('answers one at a time, and lets go of the model when the reader leaves', async () => {
  const { url, seen } = await fake([said({ content: 'a\n' })], 200, true), answer = assistant({ url, model: 'm' }), go = new AbortController(), one = answer(() => u, ask('1'), go.signal)
  await one.next(); await one.next()
  const two = answer(() => u, ask('2'), new AbortController().signal)
  expect((await two.next()).value).toEqual({ ahead: 1 })
  const next = two.next()
  await new Promise((r) => setTimeout(r, 50))
  expect(seen.length).toBe(1)
  go.abort(); await one.next()
  expect((await next).value).toHaveProperty('about')
  await new Promise((r) => setTimeout(r, 50))
  expect(seen[0].left).toBe(true)
  await two.return(undefined)
})
it('lets only this page ask', async () => {
  const app = await buildServer(), post = (payload: object | string, headers = {}) => app.inject({ method: 'POST', url: '/api/ask', headers: { host: 'localhost', 'content-type': 'application/json', ...headers }, payload })
  expect((await post({ question: 'x' }, { origin: 'https://evil.example' })).statusCode).toBe(403)
  expect((await post('question=x', { 'content-type': 'application/x-www-form-urlencoded' })).statusCode).toBe(415)
  expect((await post({ question: '' })).statusCode).toBe(400)
  expect((await post({ question: 'x'.repeat(601) })).statusCode).toBe(400)
  expect((await app.inject({ method: 'POST', url: '/api/universe', headers: { host: 'localhost' } })).statusCode).toBe(405)
  const fine = await post({ question: 'Why is Greenhouse down?' }, { origin: 'http://localhost' })
  expect(fine.body.trim().split('\n').map((l) => JSON.parse(l) as Part).at(-1)).toEqual({ done: true })
  await app.close()
}, 15000)
it('finds names in an answer, but not inside other words', () => {
  const f = finder([{ id: 'a', name: 'Plex', kind: 'app' }, { id: 'b', name: 'node', kind: 'app' }, { id: 'c', name: 'Open WebUI', kind: 'app' }] as typeof all)
  expect(mentions('Open WebUI calls Plex; Plexiglas and the node do not. Plex-exporter neither.', f)).toEqual(['c', 'a'])
})

it('opens what it is asked to open', async () => {
  const sick = body('Greenhouse')
  expect([plainAct(u, 'apri Greenhouse'), plainAct(u, 'Show me Greenhouse on the map'), plainAct(u, 'simula Greenhouse')]).toEqual([{ kind: 'open', id: sick.id }, { kind: 'open', id: sick.id }, { kind: 'simulate', id: sick.id }])
  // More than an order: that is for the model.
  expect([plainAct(u, 'apri il pianeta con la gpu'), plainAct(u, 'apri Greenhouse e dimmi perché non va'), plainAct(u, 'Why is Greenhouse down?')]).toEqual([undefined, undefined, undefined])
  expect([actOf(u, '>>open "greenhouse"'), actOf(u, '>> simulate Greenhouse'), actOf(u, '>>overview'), actOf(u, '>>open Nothing'), actOf(u, 'open Greenhouse')]).toEqual([{ kind: 'open', id: sick.id }, { kind: 'simulate', id: sick.id }, { kind: 'overview' }, undefined, undefined])
  const orders = ['light Greenhouse, Lightbox', 'color data', 'colour red', 'tour wall', `tour ${u.systems[0].name}`, 'theme island', 'crt off', 'music maybe', 'past 24', 'past x', 'delete Greenhouse', 'end']
  expect(orders.map((o) => actOf(u, `>>${o}`))).toEqual([{ kind: 'light', ids: [sick.id, body('Lightbox').id] }, { kind: 'colour', to: 'data' }, undefined, { kind: 'tour', to: 'wall' }, { kind: 'tour', to: `purpose:${u.systems[0].id}` }, { kind: 'theme', to: 'night-desk' }, { kind: 'crt', on: false }, undefined, { kind: 'past', hours: 24 }, undefined, undefined, { kind: 'end' }])
  const said1 = async (question: string) => { const { url } = await fake([said({ content: '>>op' }), said({ content: 'en Greenhouse\n' }), said({ content: '\nEcco ' }), said({ content: 'la serra.' })]); const parts = await collect(assistant({ url, model: 'm' })(() => u, ask(question), new AbortController().signal)); model!.close(); return parts }
  const parts = await said1('apri il pianeta verde')
  expect([parts.find((p) => p.act)?.act, parts.map((p) => p.text ?? '').join('')]).toEqual([{ kind: 'open', id: sick.id }, 'Ecco la serra.'])
  // Nobody asked: the map stays where it is, and the order is not read out.
  const quiet = await said1('come va?')
  expect([quiet.some((p) => p.act), quiet.map((p) => p.text ?? '').join('')]).toEqual([false, 'Ecco la serra.'])
})
it('lets text through, but for orders', () => {
  const orders: string[] = [], pass = sieve((l) => orders.push(l))
  expect(['Hi > there\n', '>', '>overview', '\nBye\n', '\n- x', '\n> quote'].map((x) => pass(x)).join('') + pass('', true)).toBe('Hi > there\nBye\n\n- x\n> quote')
  expect(orders).toEqual(['>>overview'])
  expect([wantsAct('apri il pianeta con la gpu'), wantsAct('torna alla vista completa'), wantsAct('perché è lento?')]).toEqual([true, true, false])
})
it('needs no facts for a greeting', () => {
  expect(brief(u, ask('come ti chiami?'))).toMatchObject({ read: [], about: [], user: 'QUESTION\ncome ti chiami?' })
  expect(brief(u, ask('ciao, perché Greenhouse non va?')).read).toContain('Greenhouse')
})

it('takes orders only at the start, and one view at a time', async () => {
  const one = async (question: string, text: string) => { const { url } = await fake([said({ content: text })]); const parts = await collect(assistant({ url, model: 'm' })(() => u, ask(question), new AbortController().signal)); model!.close(); return [parts.flatMap((p) => p.act?.kind ?? []), parts.map((p) => p.text ?? '').join('')] }
  expect(await one('mi mostri un pianeta?', '>>open Greenhouse\n>>light Greenhouse\n>>colour data\nEcco.\n>>overview\nFine.')).toEqual([['colour', 'light'], 'Ecco.\nFine.'])
  expect(await one('mostra tutto', '>>overview')).toEqual([['overview'], 'Fatto.'])
})
it('says on which machine a weak app runs', () => {
  const { user } = brief(u, ask('mostrami un pianeta con una cve')), weak = all.find((b) => b.risk?.exploited)!, on = all.find((b) => b.id === weak.moons[0].nodeId)!
  expect(user).toContain(`App ${weak.name}, on ${on.name}`)
  expect(user).toMatch(new RegExp(`Node ${on.name}.*: \\d+ apps? with holes`))
  expect(user).toMatch(/ is the safest: /)
})
