import { create } from 'zustand'
import { aloud } from '../../shared/rules/aloud.ts'
import { audio, bed, speaker, talk } from './boot.ts'
import { useStore } from './store.ts'

interface Speaking {
  /** From the press on the microphone until the words are there. */
  ear: 'off' | 'opening' | 'on' | 'reading'
  /** The answer that is read out. */
  reading?: number
  trouble?: string
}
export const useSpeech = create<Speaking>(() => ({ ear: 'off' }))
const { setState: set, getState: get } = useSpeech

/** A browser gives the microphone only to a page that came over HTTPS, or from this computer. */
export const canRecord = () => !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'
const LONGEST = 60_000, SHORTEST = 400

/** On an iPhone a page that only plays gets no microphone. */
const session = (type: 'playback' | 'play-and-record') => { const s = (navigator as { audioSession?: { type: string } }).audioSession; if (s) s.type = type }
/** The music makes room for a voice, and leaves when somebody has to be understood. */
function room() {
  const { ear, reading } = get(), ctx = audio()
  talk.on = ear !== 'off' || reading !== undefined
  bed().gain.setTargetAtTime(ear === 'opening' || ear === 'on' ? 0 : talk.on ? 0.2 : 1, ctx.currentTime, 0.12)
  if (!talk.on && !useStore.getState().music) setTimeout(() => { if (!talk.on && !useStore.getState().music) void ctx.suspend() }, 600)
}
useSpeech.subscribe((now, was) => { if (now.ear !== was.ear || now.reading !== was.reading) room() })

async function troubleOf(reply: Response) {
  return ((await reply.json().catch(() => undefined)) as { trouble?: string } | undefined)?.trouble ?? 'The connection to the map was lost. Try again.'
}
const wordsOf = (error: unknown) => (error instanceof Told ? error.message : 'The connection to the map was lost. Try again.')
class Told extends Error {}

let ear: { stop(): void; drop(): void } | undefined
/** Records until `stop`, then gives the words to `then`. Has to be called from a press, or an iPhone plays no answer later. */
export async function listen(then: (words: string) => void) {
  if (get().ear !== 'off') return
  hush()
  void audio().resume()
  const gone = new AbortController()
  let recorder: MediaRecorder | undefined, stream: MediaStream | undefined, limit: ReturnType<typeof setTimeout> | undefined
  const close = () => { clearTimeout(limit); stream?.getTracks().forEach((t) => t.stop()); session('playback') }
  const mine = (ear = {
    stop() { if (recorder?.state === 'recording') recorder.stop(); else if (!recorder) mine.drop() },
    drop() { gone.abort(); close(); if (recorder?.state === 'recording') recorder.stop(); if (ear === mine) { ear = undefined; set({ ear: 'off' }) } },
  })
  const over = (trouble?: string) => { if (gone.signal.aborted) return; mine.drop(); set({ trouble }) }
  set({ ear: 'opening', trouble: undefined })
  session('play-and-record')
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }) } catch (error) {
    return over((error as Error).name === 'NotFoundError' ? 'No microphone was found.' : 'The browser does not give the microphone to this page. Its settings can change that.')
  }
  // It was closed while the browser asked.
  if (gone.signal.aborted) return close()
  const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t)), parts: Blob[] = [], since = Date.now()
  try { recorder = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 48000 }) } catch { return over('This browser cannot record.') }
  recorder.ondataavailable = (e) => parts.push(e.data)
  recorder.onstop = async () => {
    close()
    if (gone.signal.aborted) return
    if (Date.now() - since < SHORTEST) return over('Too short. Press once to speak, and once more when you are done.')
    set({ ear: 'reading' })
    try {
      const body = new Blob(parts, { type: recorder!.mimeType })
      const reply = await fetch('/api/listen', { method: 'POST', headers: { 'Content-Type': body.type }, body, signal: gone.signal })
      if (!reply.ok) throw new Told(await troubleOf(reply))
      const { text } = await reply.json() as { text: string }
      if (!text) return over('No words were heard. Try again, closer to the microphone.')
      over()
      then(text)
    } catch (error) { over(wordsOf(error)) }
  }
  recorder.start()
  limit = setTimeout(() => mine.stop(), LONGEST)
  set({ ear: 'on' })
}
export const heard = () => ear?.stop()

let voice: AbortController | undefined
/** Nobody speaks and nobody listens any more. */
export function hush() {
  voice?.abort()
  voice = undefined
  ear?.drop()
  if (get().reading !== undefined || get().trouble) set({ reading: undefined, trouble: undefined })
}

/** Reads an answer out while it is still being written: each sentence is fetched while the one before it sounds. */
export function reader(id: number) {
  hush()
  const mine = (voice = new AbortController()), ctx = audio(), split = aloud()
  let line: Promise<unknown> = Promise.resolve(), until = 0
  void ctx.resume()
  set({ reading: id })
  const stop = (trouble?: string) => { if (voice !== mine) return; hush(); if (trouble) set({ trouble }) }
  const say = (text: string) => {
    line = line.then(async () => {
      if (mine.signal.aborted) return
      const reply = await fetch('/api/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), signal: mine.signal })
      if (!reply.ok) throw new Told(await troubleOf(reply))
      const buffer = await ctx.decodeAudioData(await reply.arrayBuffer())
      if (mine.signal.aborted) return
      const source = new AudioBufferSourceNode(ctx, { buffer }), at = Math.max(ctx.currentTime + 0.03, until)
      source.connect(speaker())
      source.start(at)
      until = at + buffer.duration + 0.12
      mine.signal.addEventListener('abort', () => source.stop(), { once: true })
    }).catch((error) => { if (!mine.signal.aborted) stop(wordsOf(error)) })
  }
  return {
    add(piece: string) { if (!mine.signal.aborted) split(piece).forEach(say) },
    end() {
      if (mine.signal.aborted) return
      split('', true).forEach(say)
      void line.then(() => { const t = setTimeout(() => stop(), Math.max(0, until - ctx.currentTime) * 1000); mine.signal.addEventListener('abort', () => clearTimeout(t), { once: true }) })
    },
    stop: () => stop(),
  }
}
export function readOut(id: number, text: string) { const r = reader(id); r.add(text); r.end() }
