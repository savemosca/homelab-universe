import { create } from 'zustand'
import type { Sound } from '../../shared/theme.ts'
import { aloud } from '../../shared/rules/aloud.ts'
import { audio, bed, speaker, talk } from './boot.ts'
import { lower } from './radio.ts'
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
/** So long a silence after the last word ends the question; and so long without any word ends the wait. */
const PAUSE = 1400, NOBODY = 8000
/** The press itself and the end of the music are heard too. */
const SETTLE = 450

/** Listens for the end of the question, which is a silence measured against the noise of the room. */
function untilQuiet(stream: MediaStream, done: (spoke: boolean) => void) {
  const ctx = audio(), from = new MediaStreamAudioSourceNode(ctx, { mediaStream: stream }), ear = new AnalyserNode(ctx, { fftSize: 1024 }), wave = new Float32Array(1024)
  // Where voices are: not the hum of a fan, nor the hiss.
  from.connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: 180 })).connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 3400 })).connect(ear)
  let floor = 0.02, run = 0, spoke = false, last = performance.now(), before = last
  const began = last, timer = setInterval(() => {
    const now = performance.now(), passed = now - before
    before = now
    if (ctx.state !== 'running' || now - began < SETTLE) { last = now; return }
    ear.getFloatTimeDomainData(wave)
    const loud = Math.sqrt(wave.reduce((sum, x) => sum + x * x, 0) / wave.length)
    floor = Math.min(floor * 1.004, Math.max(loud, 0.002))
    if (loud > Math.max(0.008, floor * 3)) { run += passed; last = now } else run = Math.max(0, run - passed)
    // A knock is loud too, but it does not last.
    if (run > 260) spoke = true
    if (spoke ? now - last > PAUSE : now - began > NOBODY && !run) { stop(); done(spoke) }
  }, 60)
  const stop = () => { clearInterval(timer); from.disconnect() }
  return stop
}

/** On an iPhone a page that only plays gets no microphone. */
const session = (type: 'playback' | 'play-and-record') => { const s = (navigator as { audioSession?: { type: string } }).audioSession; if (s) s.type = type }
/** The music makes room for a voice, and leaves when somebody has to be understood. */
function room() {
  const { ear, reading } = get(), ctx = audio()
  talk.on = ear !== 'off' || reading !== undefined
  lower(ear === 'opening' || ear === 'on' ? 0 : talk.on ? 0.2 : 1)
  bed().gain.setTargetAtTime(ear === 'opening' || ear === 'on' ? 0 : talk.on ? 0.2 : 1, ctx.currentTime, ear === 'opening' || ear === 'on' ? 0.03 : 0.12)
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
  let recorder: MediaRecorder | undefined, stream: MediaStream | undefined, limit: ReturnType<typeof setTimeout> | undefined, quiet: (() => void) | undefined
  const close = () => { clearTimeout(limit); quiet?.(); stream?.getTracks().forEach((t) => t.stop()); session('playback') }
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
    if (Date.now() - since < SHORTEST) return over('Too short. Press, then speak: it ends by itself when you stop.')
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
  // Some browsers refuse a microphone with another sample rate than the speakers. Then a second press ends the question.
  try { quiet = untilQuiet(stream, (spoke) => (spoke ? mine.stop() : over('No words were heard. Try again, closer to the microphone.'))) } catch { /* As said. */ }
  set({ ear: 'on' })
}
export const heard = () => ear?.stop()

let sound: Sound | undefined
/** How the next answer sounds: each theme has a speaker of its own. */
export const soundsLike = (s?: Sound) => { sound = s }
/** The way from the voice to the speakers, through the radio or the room of the theme. */
function booth(ctx: AudioContext, s?: Sound) {
  const into = new GainNode(ctx), out = new GainNode(ctx)
  out.connect(speaker())
  if (!s) { into.connect(out); return { into, out } }
  const [low, high] = s.band
  let end: AudioNode = into
  const then = (node: AudioNode) => { end = end.connect(node) }
  // Twice each, for a clear edge.
  for (let i = 0; i < 2; i++) { then(new BiquadFilterNode(ctx, { type: 'highpass', frequency: low })); then(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: high })) }
  if (s.grit) {
    const k = 1 + s.grit * 8, curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(k * (i / 512 - 1)) / Math.tanh(k))
    then(new WaveShaperNode(ctx, { curve, oversample: '2x' }))
    then(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: high }))
    then(new GainNode(ctx, { gain: 1 / (1 + s.grit * 2) }))
  }
  end.connect(out)
  if (s.room) {
    const [level, seconds] = s.room, length = Math.ceil(ctx.sampleRate * seconds), buffer = ctx.createBuffer(2, length, ctx.sampleRate)
    for (let c = 0; c < 2; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3 }
    end.connect(new ConvolverNode(ctx, { buffer })).connect(new GainNode(ctx, { gain: level })).connect(out)
  }
  return { into, out }
}

let voice: AbortController | undefined
/** Closes the microphone, and lets a voice finish. */
export const deaf = () => ear?.drop()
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
  const mine = (voice = new AbortController()), ctx = audio(), split = aloud(), manner = sound, { into, out } = booth(ctx, manner)
  let line: Promise<unknown> = Promise.resolve(), until = 0
  void ctx.resume()
  set({ reading: id })
  const stop = (trouble?: string) => { if (voice !== mine) return; hush(); if (trouble) set({ trouble }) }
  const beep = (hz: number, at: number) => {
    const osc = new OscillatorNode(ctx, { frequency: hz }), gain = new GainNode(ctx, { gain: 0 })
    osc.connect(gain).connect(out)
    gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(0.05, at + 0.01); gain.gain.setValueAtTime(0.05, at + 0.17); gain.gain.linearRampToValueAtTime(0, at + 0.19)
    osc.start(at); osc.stop(at + 0.2)
  }
  mine.signal.addEventListener('abort', () => { out.gain.setTargetAtTime(0, ctx.currentTime, 0.03); setTimeout(() => out.disconnect(), 300) }, { once: true })
  const say = (text: string) => {
    line = line.then(async () => {
      if (mine.signal.aborted) return
      const reply = await fetch('/api/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, theme: useStore.getState().themeId }), signal: mine.signal })
      if (!reply.ok) throw new Told(await troubleOf(reply))
      const buffer = await ctx.decodeAudioData(await reply.arrayBuffer())
      if (mine.signal.aborted) return
      if (!until && manner?.tones) { beep(manner.tones[0], ctx.currentTime + 0.03); until = ctx.currentTime + 0.32 }
      const source = new AudioBufferSourceNode(ctx, { buffer }), at = Math.max(ctx.currentTime + 0.03, until)
      source.connect(into)
      source.start(at)
      until = at + buffer.duration + 0.12
      mine.signal.addEventListener('abort', () => source.stop(ctx.currentTime + 0.2), { once: true })
    }).catch((error) => { if (!mine.signal.aborted) stop(wordsOf(error)) })
  }
  return {
    add(piece: string) { if (!mine.signal.aborted) split(piece).forEach(say) },
    end() {
      if (mine.signal.aborted) return
      split('', true).forEach(say)
      void line.then(() => {
        if (mine.signal.aborted) return
        if (until && manner?.tones) { beep(manner.tones[1], Math.max(until, ctx.currentTime)); until += 0.2 }
        until += manner?.room?.[1] ?? 0
        const t = setTimeout(() => stop(), Math.max(0, until - ctx.currentTime) * 1000); mine.signal.addEventListener('abort', () => clearTimeout(t), { once: true })
      })
    },
    stop: () => stop(),
  }
}
export function readOut(id: number, text: string) { const r = reader(id); r.add(text); r.end() }
