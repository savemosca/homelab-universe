/** Puts a question about the homelab to a language model behind an OpenAI-compatible address, and passes the answer on as it comes. */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import type { Universe } from '../../shared/universe.ts'
import type { Act, Part } from '../../shared/ask.ts'
import { todosOf } from '../../shared/rules/todo.ts'
import { actOf, done, inOrder, plainAct, sieve, wantsAct } from './acts.ts'
import { brief } from './brief.ts'
import type { Config } from '../config.ts'
import type { SecretStore } from '../openbao.ts'
import { guard, languageOf, verdictsOf } from './verdicts.ts'

const text = (most: number) => z.string().trim().min(1).max(most)
export const askSchema = z.strictObject({
  question: text(600), bodyId: z.string().max(300).optional(), simulated: z.string().max(300).optional(), voice: z.string().max(40).optional(), lens: z.string().max(20).optional(), deep: z.boolean().default(false),
  turns: z.array(z.strictObject({ question: text(600), answer: text(4000) })).max(4).default([]),
})
export type Ask = z.infer<typeof askSchema>

/** The model answers one question at a time. More than these would wait for minutes. */
const WAITING = 3
const FIRST = 150_000, WHOLE = 300_000

/** What went wrong, in words for the reader. Answers of the other side may hold addresses and keys: they are never passed on. */
export class Trouble extends Error {}
const refusal = (status: number) => new Trouble(status === 401 || status === 403 ? 'The model does not accept the key of this map.' : status === 429 ? 'The model has too much to do, or its budget is used up. Try again later.' : status === 400 || status === 413 ? 'The question was too long for the model.' : 'The model is not answering. It may be starting, or its computer may be off.')

export function assistant(config: NonNullable<Config['assistant']>, secrets?: Pick<SecretStore, 'read'>) {
  let turn: Promise<unknown> = Promise.resolve(), waiting = 0
  const key = async () => {
    try {
      if (config.credentialsDir) return (await readFile(join(config.credentialsDir, 'key'), 'utf8')).trim()
      return config.secret ? (await secrets!.read(config.secret)).data.key : undefined
    } catch { throw new Trouble('The key of the model is missing.') }
  }
  async function* answer(universe: () => Universe, ask: Ask, gone: AbortSignal, lately: () => string[] = () => []): AsyncGenerator<Part> {
    const quick = plainAct(universe(), ask.question)
    if (quick) { yield { act: quick }; yield { text: done(universe(), quick, ask.question) }; return }
    const { system, user, about, read } = brief(universe(), { ...ask, lately: lately(), model: ask.deep && config.deepModel ? config.deepModel : config.model }), deep = ask.deep && !!config.deepModel
    yield { about, read, at: universe().generatedAt }
    const slow = new AbortController(), first = setTimeout(() => slow.abort(), FIRST), whole = setTimeout(() => slow.abort(), WHOLE)
    try {
      const token = await key()
      const reply = await fetch(`${config.url.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST', redirect: 'error', signal: AbortSignal.any([gone, slow.signal]),
        headers: { 'Content-Type': 'application/json', ...token && { Authorization: `Bearer ${token}` } },
        body: JSON.stringify({
          model: deep ? config.deepModel : config.model, stream: true, ...!deep && { max_tokens: 900, temperature: 0.3 },
          messages: [{ role: 'system', content: system }, ...ask.turns.flatMap((t) => [{ role: 'user', content: t.question }, { role: 'assistant', content: t.answer }]), { role: 'user', content: user }],
        }),
      })
      if (!reply.ok || !reply.body) { await reply.body?.cancel(); throw refusal(reply.status) }
      let rest = '', said = false, spoken = false, thinking = false
      const check = guard(verdictsOf(universe()), languageOf(ask.question, ...ask.turns.map((t) => t.question).reverse()), [system, user, ...ask.turns.map((t) => t.answer)].join('\n'))
      const may = wantsAct(ask.question), acts: Act[] = [], pass = sieve((l) => {
        // Orders come first. What looks like one further down is only talk.
        const act = may && !spoken && acts.length < 6 ? actOf(universe(), l) : undefined
        if (act) acts.push(act)
      })
      function* say(piece: string, end = false): Generator<Part> {
        const words = pass(piece, end)
        if (!spoken && (words.trim() || end)) { spoken = true; for (const act of inOrder(acts)) yield { act } }
        const out = check.pass(words, end)
        if (said ? out : out.trim()) { yield { text: said ? out : out.trimStart() }; said = true }
        if (end && check.unsure.size) yield { unsure: [...check.unsure] }
      }
      const decoder = new TextDecoder()
      for await (const chunk of reply.body) {
        rest += decoder.decode(chunk, { stream: true })
        const lines = rest.split('\n')
        rest = lines.pop()!
        for (const line of lines) {
          const data = line.match(/^data:\s*(\{.*)/)?.[1]
          if (!data) continue
          const got = JSON.parse(data) as { error?: unknown; choices?: { delta?: { content?: string; reasoning_content?: string }; finish_reason?: string }[] }
          if (got.error) throw refusal(500)
          const { delta, finish_reason: end } = got.choices?.[0] ?? {}
          clearTimeout(first)
          if (delta?.reasoning_content && !thinking) { thinking = true; yield { thinking } }
          if (delta?.content) for (const l of delta.content.match(/[^\n]*\n|[^\n]+$/g) ?? []) yield* say(l)
          if (end === 'length') yield { cut: true }
        }
      }
      yield* say('', true)
      if (!said && acts.length) { said = true; yield { text: done(universe(), acts[0], ask.question) } }
      if (!said) throw new Trouble('The model came back without an answer. Try asking in another way.')
    } catch (error) {
      if (gone.aborted) return
      throw error instanceof Trouble ? error : new Trouble(slow.signal.aborted ? 'The model took too long. It may be busy with something else.' : refusal(500).message)
    } finally { clearTimeout(first); clearTimeout(whole) }
  }
  return async function* (universe: () => Universe, ask: Ask, gone: AbortSignal, lately: () => string[] = () => []): AsyncGenerator<Part> {
    if (waiting > WAITING) throw new Trouble('Too many questions at once. Try again in a minute.')
    const before = turn, mine = Promise.withResolvers<void>(), ahead = waiting++
    turn = before.then(() => mine.promise)
    try {
      if (ahead) yield { ahead }
      await Promise.race([before, new Promise((done) => gone.addEventListener('abort', done, { once: true }))])
      if (!gone.aborted) yield* answer(universe, ask, gone, lately)
    } finally { waiting--; mine.resolve() }
  }
}

/** For the demo, where there is no model: it reads out what the map has worked out. */
export async function* pretend(universe: () => Universe, ask: Ask, gone: AbortSignal, lately: () => string[] = () => []): AsyncGenerator<Part> {
  const { about, read } = brief(universe(), ask), all = universe().systems.flatMap((s) => s.bodies), body = all.find((b) => b.id === about[0])
  const todos = todosOf(universe()).filter((t) => !body || t.ids.includes(body.id)).slice(0, 3)
  const quick = plainAct(universe(), ask.question)
  if (quick) { yield { act: quick }; yield { text: done(universe(), quick, ask.question) }; return }
  yield { about, read, at: universe().generatedAt }
  await sleep(ask.deep ? 1500 : 700)
  if (ask.deep) { yield { thinking: true }; await sleep(1500) }
  const said = `${body ? `${body.name} is ${body.status}. ${body.statusReason ?? ''}` : 'This is a demo, so no model is listening. This is what the map has worked out by itself.'}\n\n${todos.map((t) => `- **${t.title}** ${t.why} ${t.how}`).join('\n') || 'Nothing about it asks for attention.'}`
  for (const word of said.match(/\S+\s*/g)!) { if (gone.aborted) return; yield { text: word }; await sleep(28) }
}
