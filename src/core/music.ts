import { useStore } from './store.ts'

/** calm: the whole picture; near: one machine; dark: a simulated failure. */
export type Mood = 'calm' | 'near' | 'dark'

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
/** Bass and chord. Wide, unresolved harmony around E major; the dark one sinks to F minor. */
const chords: Record<Mood, [number, number[]][]> = {
  calm: [[33, [56, 61, 64, 71]], [38, [57, 64, 66, 73]], [33, [59, 64, 68, 75]], [30, [57, 61, 64, 71]], [38, [54, 61, 64, 68]], [40, [56, 59, 66, 71]]],
  near: [[33, [57, 64, 68, 71]], [30, [57, 61, 64, 68]], [38, [54, 61, 66, 69]], [40, [56, 59, 64, 66]]],
  dark: [[29, [56, 60, 63, 67]], [25, [56, 60, 61, 68]], [27, [55, 58, 61, 68]]],
}
const BAR = 8, STEP = 0.125

/** Writes the music ahead of time into any audio context, so it can also be rendered to a file. */
export class Score {
  mood: Mood = 'calm'
  private ctx: BaseAudioContext
  private bus: GainNode
  private echo: DelayNode
  private bar = 0
  private next: number

  constructor(ctx: BaseAudioContext, out: AudioNode) {
    this.ctx = ctx
    this.next = ctx.currentTime + 0.1
    this.bus = new GainNode(ctx)
    const limit = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 5, attack: 0.02, release: 0.4 })
    // A hall: noise that dies away in five seconds, darker as it goes.
    const length = Math.floor(ctx.sampleRate * 5), space = ctx.createBuffer(2, length, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const d = space.getChannelData(c)
      let low = 0
      for (let i = 0; i < length; i++) { const t = i / length; low += (Math.random() * 2 - 1 - low) * (0.5 - 0.42 * t); d[i] = low * (1 - t) ** 3 }
    }
    const hall = new ConvolverNode(ctx, { buffer: space }), wet = new GainNode(ctx, { gain: 0.9 })
    this.echo = new DelayNode(ctx, { delayTime: STEP * 3, maxDelayTime: 1 })
    const again = new GainNode(ctx, { gain: 0.45 })
    this.echo.connect(again).connect(this.echo)
    this.echo.connect(this.bus)
    this.bus.connect(limit)
    this.bus.connect(hall).connect(wet).connect(limit)
    limit.connect(out)
  }

  /** Writes everything that starts before `time`. */
  advance(time: number) {
    while (this.next < time) { this.write(this.next); this.next += BAR; this.bar++ }
  }

  private tone(type: OscillatorType, at: number, end: number, pan: number, to: AudioNode) {
    const osc = new OscillatorNode(this.ctx, { type }), gain = new GainNode(this.ctx, { gain: 0 }), side = new StereoPannerNode(this.ctx, { pan })
    osc.connect(gain).connect(side).connect(to)
    osc.start(at); osc.stop(end)
    osc.onended = () => side.disconnect()
    return { osc, gain: gain.gain }
  }

  private write(at: number) {
    const { ctx, mood, bar } = this
    const list = chords[mood], [bass, notes] = list[bar % list.length], end = at + BAR + 5

    // The ground: a low fifth that breathes once a second.
    for (const [n, level] of [[bass, 0.15], [bass + 12, 0.07], [bass + 19, 0.045]]) {
      const { osc, gain } = this.tone('sine', at, end, 0, this.bus)
      osc.frequency.value = hz(n)
      gain.setValueAtTime(0, at)
      for (let i = 0; i <= BAR; i++) {
        gain.linearRampToValueAtTime(level * Math.min(1, 0.45 + i * 0.3), at + i + 0.5)
        gain.linearRampToValueAtTime(level * 0.66, at + i + 1)
      }
      gain.linearRampToValueAtTime(0, end)
    }

    // The pad: each voice slides up into its note, one after the other.
    const filter = new BiquadFilterNode(ctx, { type: 'lowpass', Q: 1.2, frequency: 260 })
    filter.connect(this.bus)
    filter.frequency.setValueAtTime(260, at)
    filter.frequency.exponentialRampToValueAtTime(mood === 'dark' ? 620 : mood === 'near' ? 1900 : 1450, at + BAR * 0.6)
    filter.frequency.exponentialRampToValueAtTime(240, end)
    notes.forEach((n, i) => {
      const start = at + i * 0.55, arrive = start + 1.6 + i * 0.5
      for (const detune of [-7, 6]) {
        const { osc, gain } = this.tone('sawtooth', start, end, (i / 3 - 0.5) * 1.2 + detune * 0.02, filter)
        osc.detune.value = detune
        osc.frequency.setValueAtTime(hz(n - (i === (bar % 4) ? 12 : 2)), start)
        osc.frequency.exponentialRampToValueAtTime(hz(n), arrive)
        gain.setValueAtTime(0, start)
        gain.linearRampToValueAtTime(0.034, arrive + 0.6)
        gain.setValueAtTime(0.034, at + BAR)
        gain.linearRampToValueAtTime(0, end)
      }
    })
    setTimeout(() => filter.disconnect(), Math.max(0, end + 1 - ctx.currentTime) * 1000)

    // Far away, something answers. Close to a machine it becomes a steady run of small notes.
    const busy = mood === 'near' ? 0.72 : mood === 'calm' ? 0.1 : 0
    for (let s = 0; s < BAR / STEP; s++) {
      if (Math.random() > busy * (0.55 + 0.45 * Math.sin((s / 64) * Math.PI))) continue
      const t = at + s * STEP, n = notes[(s * 3 + bar) % notes.length] + (s % 8 > 4 ? 12 : 0) + (mood === 'calm' ? 12 : 0)
      const { osc, gain } = this.tone('triangle', t, t + 0.5, Math.sin(s * 1.7) * 0.7, this.echo)
      osc.frequency.value = hz(n)
      gain.setValueAtTime(0, t)
      gain.linearRampToValueAtTime(mood === 'near' ? 0.05 : 0.04, t + 0.008)
      gain.exponentialRampToValueAtTime(0.0004, t + 0.45)
    }
  }

  /** A machine loses power. */
  fall() {
    const t = this.ctx.currentTime + 0.02
    for (const [type, from, level] of [['sawtooth', 220, 0.12], ['sine', 110, 0.4]] as const) {
      const { osc, gain } = this.tone(type, t, t + 2.4, 0, this.bus)
      osc.frequency.setValueAtTime(from, t)
      osc.frequency.exponentialRampToValueAtTime(24, t + 2)
      gain.setValueAtTime(level, t)
      gain.exponentialRampToValueAtTime(0.0005, t + 2.3)
    }
  }
}

/** Browsers allow sound only after the first click or key, so that is when it begins. */
export function playMusic(): () => void {
  let ctx: AudioContext | undefined, master: GainNode, score: Score, timer: ReturnType<typeof setInterval> | undefined
  const moodOf = (s: ReturnType<typeof useStore.getState>): Mood => (s.impact ? 'dark' : s.focus.boardId ? 'near' : 'calm')
  const apply = () => {
    const { music, volume } = useStore.getState(), on = music && !document.hidden
    if (!ctx) return
    if (on) void ctx.resume()
    master.gain.cancelScheduledValues(ctx.currentTime)
    master.gain.setTargetAtTime(on ? volume ** 2 * 1.6 : 0, ctx.currentTime, on ? 0.6 : 0.15)
    clearInterval(timer)
    // Silent also means idle: nothing is written or computed.
    timer = on ? setInterval(tick, 400) : undefined
    if (!on) setTimeout(() => { if (!useStore.getState().music || document.hidden) void ctx?.suspend() }, 900)
  }
  const tick = () => { score.mood = moodOf(useStore.getState()); score.advance(ctx!.currentTime + 1.5) }
  const begin = () => {
    if (!useStore.getState().music) return
    if (!ctx) {
      ctx = new AudioContext()
      master = new GainNode(ctx, { gain: 0 })
      master.connect(ctx.destination)
      score = new Score(ctx, master)
      tick()
      apply()
    } else if (ctx.state !== 'running' && !document.hidden) void ctx.resume()
  }
  const off = useStore.subscribe((now, before) => {
    if (now.music !== before.music || now.volume !== before.volume) { begin(); apply() }
    if (ctx && now.music && now.impact && now.impact.source.id !== before.impact?.source.id) score.fall()
  })
  addEventListener('pointerdown', begin)
  addEventListener('keydown', begin)
  document.addEventListener('visibilitychange', apply)
  return () => {
    off(); clearInterval(timer)
    removeEventListener('pointerdown', begin); removeEventListener('keydown', begin); document.removeEventListener('visibilitychange', apply)
    void ctx?.close()
  }
}
