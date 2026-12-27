/** Questions that are spoken and answers that are read out, by speech models behind an OpenAI-compatible address. Nothing is kept. */
import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import type { Universe } from '../../shared/universe.ts'
import type { Config } from '../config.ts'
import type { Credentials, SecretStore } from '../openbao.ts'
import { Trouble } from '../trouble.ts'
import { keyOf } from './key.ts'

/** A minute of speech is well under this, whatever the browser records. */
export const MOST_AUDIO = 4 * 1024 * 1024
export const speakSchema = z.strictObject({ text: z.string().trim().min(1).max(700), /** Whose voice: each theme may have its own. */ theme: z.string().max(40).optional() })
/** What browsers record. The other side goes by the name of the file. */
const kinds: Record<string, string> = { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav' }
export const kindOf = (type = '') => { const mime = type.split(';')[0].trim().toLowerCase(); return Object.hasOwn(kinds, mime) ? { mime, file: `question.${kinds[mime]}` } : undefined }

export interface Speech {
  listen?(audio: Buffer, type: string, universe: Universe, gone: AbortSignal): Promise<string>
  speak?(text: string, gone: AbortSignal, theme?: string): Promise<{ type: string; audio: Buffer }>
}

/** More at once than a few open pages need would only wait. */
const AT_ONCE = 6
const LISTEN = 60_000, SPEAK = 30_000

/** Names of apps are no words of any language: without this list they are misheard. Models read only about this much of it. */
export function namesFor(u: Universe, most = 600) {
  const names = new Set(u.systems.flatMap((s) => s.bodies).sort((a, b) => Number(b.kind === 'app') - Number(a.kind === 'app')).map((b) => b.name))
  let out = ''
  for (const n of names) if (out.length + n.length + 2 <= most) out += `${out && ', '}${n}`
  return out
}

/** What such models make of a noise without words: they learned from subtitles, and these end many of them. A plain hello or thanks is let through: people say it. */
const phantom = /^(?:grazie (?:a tutti|per (?:la visione|l'attenzione|aver guardato.*))|ciao a tutti|sottotitoli (?:creati|a cura|e revisione).*|.*amara\.org.*|thank(?:s| you)(?: (?:so|very) much)? for watching.*|you|subtitles by .*|gracias por ver.*|merci d'avoir regardé.*|sous-titr(?:es|age) .*(?:par|société).*|untertitel (?:von|der|im auftrag).*|vielen dank fürs zuschauen.*)$/i
export const isPhantom = (text: string) => phantom.test(text.replace(/[.!?…♪\s]+$/u, '').trim())

export function speech(config: NonNullable<Config['assistant']>, secrets?: Pick<SecretStore, 'read'>): Speech {
  const { listen, speak } = config.speech ?? {}
  let busy = 0
  async function call(to: Credentials & { url?: string }, path: string, body: FormData | string, most: number, gone: AbortSignal) {
    if (busy >= AT_ONCE) throw new Trouble('Too many voices at once. Try again in a moment.')
    busy++
    const slow = AbortSignal.timeout(most)
    try {
      // The key of the chat model is for its own server only.
      const { url, ...login } = to.url ? { ...to, url: to.url } : config
      const token = await keyOf(login, secrets)
      const reply = await fetch(`${url.replace(/\/$/, '')}/audio/${path}`, { method: 'POST', redirect: 'error', signal: AbortSignal.any([gone, slow]), body, headers: { ...typeof body === 'string' && { 'Content-Type': 'application/json' }, ...token && { Authorization: `Bearer ${token}` } } })
      // Answers of the other side may hold addresses and keys: they are never passed on.
      if (!reply.ok) { await reply.body?.cancel(); throw new Trouble(reply.status === 401 || reply.status === 403 ? 'The speech model does not accept the key of this map.' : reply.status === 429 ? 'The speech model has too much to do. Try again later.' : 'The speech model is not answering. It may be starting, or its computer may be off.') }
      return { type: reply.headers.get('content-type') ?? '', data: Buffer.from(await reply.arrayBuffer()) }
    } catch (error) {
      throw error instanceof Trouble ? error : new Trouble(slow.aborted ? 'The speech model took too long. It may be busy with something else.' : 'The speech model is not answering. It may be starting, or its computer may be off.')
    } finally { busy-- }
  }
  return {
    ...listen && { async listen(audio, type, universe, gone) {
      const { mime, file } = kindOf(type)!, form = new FormData()
      form.set('file', new Blob([new Uint8Array(audio)], { type: mime }), file)
      form.set('model', listen.model)
      form.set('response_format', 'json')
      if (listen.language) form.set('language', listen.language)
      const names = namesFor(universe)
      if (names) form.set('prompt', names)
      const { data } = await call(listen, 'transcriptions', form, LISTEN, gone)
      let text: unknown
      try { text = (JSON.parse(data.toString()) as { text?: unknown }).text } catch { /* Said below. */ }
      if (typeof text !== 'string') throw new Trouble('The speech model gave an answer that this map does not understand.')
      return isPhantom(text) ? '' : text.trim().slice(0, 600)
    } },
    ...speak && { async speak(text, gone, theme) {
      const { type, data } = await call(speak, 'speech', JSON.stringify({ model: speak.model, voice: theme && speak.voices && Object.hasOwn(speak.voices, theme) ? speak.voices[theme] : speak.voice, input: text, response_format: 'mp3' }), SPEAK, gone)
      if (!type.startsWith('audio/') || !data.length) throw new Trouble('The speech model gave an answer that this map does not understand.')
      return { type: 'audio/mpeg', audio: data }
    } },
  }
}

/** For the demo, where nobody listens: it always hears the same question, and hums the answer. */
export const pretendSpeech: Speech = {
  async listen() { await sleep(600); return 'What should I do first today, and why?' },
  async speak(text) { return { type: 'audio/wav', audio: hum(text) } },
}
/** One soft note for each word. */
function hum(text: string) {
  const rate = 8000, note = rate * 0.16, words = text.split(/\s+/).slice(0, 60), out = Buffer.alloc(44 + words.length * note * 2)
  out.write('RIFF', 0); out.writeUInt32LE(out.length - 8, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22)
  out.writeUInt32LE(rate, 24); out.writeUInt32LE(rate * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(out.length - 44, 40)
  words.forEach((w, i) => { const hz = 196 * 2 ** ([0, 2, 4, 7, 9][w.length % 5] / 12); for (let t = 0; t < note; t++) out.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * t) / rate) * Math.sin((Math.PI * t) / note) ** 2 * 9000), 44 + (i * note + t) * 2) })
  return out
}
