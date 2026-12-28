import { audio, bed, talk } from './boot.ts'
import { useRadio } from './radio.ts'
import { useSky } from './sky.ts'
import { useStore } from './store.ts'
import { themeById } from '../themes/index.ts'

/** calm: the whole picture; near: one machine; dark: a simulated failure. */
export type Mood = 'calm' | 'near' | 'dark'

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
/** Bass and chord. Wide, unresolved harmony around E major; the dark one sinks to F minor. */
type Chords = Record<Mood, [number, number[]][]>
export interface Piece {
  id: string
  name: string
  /** Bass and chord for each bar, as MIDI notes. The dark ones play during a simulated failure. */
  chords: Chords
  /** Seconds in a bar, and beats of the low pulse in it. */
  bar: number
  beats: number
  /** How deep the pulse cuts: 0 is a drone, 1 stops between beats. */
  pulse: number
  pad: { wave: OscillatorType; open: number; level: number; glide: number }
  /** Small notes: how many fit in a bar, and how often one sounds from afar and close by. */
  run: { wave: OscillatorType; steps: number; calm: number; near: number; length: number; level: number; pattern: number[] }
  level: number
  /** A slow voice above the rest: for each bar, which notes of the chord it sings and when, as a share of the bar. Silent on some bars. */
  lead?: { wave: OscillatorType; level: number; lines: [at: number, note: number][][] }
  /**
   * An electric piano. `arp`: for each bar, which note of the chord sounds on each step, counting on into the octave above; -1 is a rest.
   * `tune`: for each bar, a step and the note that sings there, as a MIDI note. It is silent during a simulated failure.
   */
  keys?: { level: number; length: number; arp: number[][]; tune?: [step: number, note: number][][] }
  /** Soft drum, on these beats. `near`: only close to a machine. */
  thump?: { beats: number[]; level: number; near?: boolean }
  /** Wind that rises and falls once in a bar. */
  air?: { level: number; low: number; high: number }
}

/** One family: a breathing low end, wide chords that slide into place, small notes with an echo. */
export const pieces: Piece[] = [
  {
    id: 'drift', name: 'Drift', bar: 8, beats: 8, pulse: 0.34, level: 1.38,
    chords: {
      calm: [[33, [56, 61, 64, 71]], [38, [57, 64, 66, 73]], [33, [59, 64, 68, 75]], [30, [57, 61, 64, 71]], [38, [54, 61, 64, 68]], [40, [56, 59, 66, 71]]],
      near: [[33, [57, 64, 68, 71]], [30, [57, 61, 64, 68]], [38, [54, 61, 66, 69]], [40, [56, 59, 64, 66]]],
      dark: [[29, [56, 60, 63, 67]], [25, [56, 60, 61, 68]], [27, [55, 58, 61, 68]]],
    },
    pad: { wave: 'sawtooth', open: 1450, level: 0.034, glide: 2 },
    run: { wave: 'triangle', steps: 64, calm: 0.1, near: 0.72, length: 0.45, level: 0.045, pattern: [0, 3, 2, 1] },
  },
  {
    id: 'far-side', name: 'Far side', bar: 12, beats: 6, pulse: 0.2, level: 0.92,
    chords: {
      calm: [[38, [57, 62, 65, 72]], [36, [55, 62, 64, 71]], [34, [57, 60, 65, 74]], [31, [58, 62, 65, 69]]],
      near: [[38, [57, 60, 65, 69]], [34, [58, 62, 65, 69]], [31, [57, 62, 65, 70]], [36, [55, 60, 64, 67]]],
      dark: [[26, [53, 57, 60, 64]], [34, [53, 58, 61, 65]], [31, [55, 58, 61, 65]]],
    },
    pad: { wave: 'triangle', open: 2600, level: 0.06, glide: 5 },
    run: { wave: 'sine', steps: 24, calm: 0.28, near: 0.6, length: 1.6, level: 0.05, pattern: [3, 1, 2, 0, 2] },
  },
  {
    id: 'night-shift', name: 'Night shift', bar: 6, beats: 12, pulse: 0.85, level: 1.84,
    chords: {
      calm: [[33, [57, 60, 64, 71]], [33, [57, 62, 64, 69]], [29, [57, 60, 64, 67]], [36, [55, 59, 64, 67]]],
      near: [[33, [57, 60, 64, 71]], [29, [57, 60, 64, 72]], [36, [55, 60, 64, 71]], [31, [55, 59, 62, 69]]],
      dark: [[33, [57, 60, 63, 68]], [29, [56, 60, 63, 68]], [28, [56, 59, 62, 65]]],
    },
    pad: { wave: 'sawtooth', open: 900, level: 0.03, glide: 1 },
    run: { wave: 'sawtooth', steps: 48, calm: 0.34, near: 0.85, length: 0.2, level: 0.022, pattern: [0, 2, 1, 3, 2, 1] },
  },
  {
    id: 'low-orbit', name: 'Low orbit', bar: 10, beats: 5, pulse: 0.7, level: 1.68,
    chords: {
      calm: [[30, [54, 61, 65, 68]], [32, [56, 60, 63, 70]], [27, [58, 61, 65, 70]], [35, [58, 61, 63, 66]]],
      near: [[30, [58, 61, 65, 68]], [27, [54, 58, 61, 65]], [35, [58, 63, 66, 70]], [32, [56, 60, 63, 66]]],
      dark: [[27, [54, 58, 61, 65]], [23, [54, 57, 59, 65]], [26, [53, 57, 62, 64]]],
    },
    pad: { wave: 'sawtooth', open: 700, level: 0.04, glide: 12 },
    run: { wave: 'triangle', steps: 40, calm: 0.06, near: 0.45, length: 0.7, level: 0.05, pattern: [0, 1, 3] },
  },
  {
    id: 'first-light', name: 'First light', bar: 6.4, beats: 4, pulse: 0.45, level: 1.05,
    chords: {
      calm: [[35, [59, 63, 66, 73]], [40, [59, 64, 68, 75]], [32, [59, 63, 68, 71]], [30, [58, 61, 66, 71]]],
      near: [[35, [59, 66, 70, 73]], [32, [59, 63, 66, 71]], [40, [59, 64, 68, 71]], [30, [58, 61, 66, 68]]],
      dark: [[32, [59, 62, 65, 68]], [28, [59, 63, 66, 67]], [30, [57, 61, 64, 67]]],
    },
    pad: { wave: 'triangle', open: 2200, level: 0.05, glide: 2 },
    run: { wave: 'triangle', steps: 64, calm: 0.62, near: 0.95, length: 0.28, level: 0.036, pattern: [0, 1, 2, 3, 2, 1, 3, 1] },
  },
  {
    id: 'solar-wind', name: 'Solar wind', bar: 14, beats: 7, pulse: 0.12, level: 0.85,
    chords: {
      calm: [[38, [57, 62, 66, 68]], [40, [56, 62, 66, 71]], [35, [57, 62, 66, 73]], [31, [57, 62, 66, 71]]],
      near: [[38, [57, 62, 64, 68]], [35, [54, 62, 66, 69]], [40, [56, 59, 62, 66]], [31, [55, 62, 66, 69]]],
      dark: [[26, [53, 57, 62, 63]], [29, [53, 56, 60, 63]], [25, [53, 56, 61, 62]]],
    },
    pad: { wave: 'triangle', open: 1800, level: 0.05, glide: 7 },
    run: { wave: 'sine', steps: 42, calm: 0.12, near: 0.4, length: 1.2, level: 0.045, pattern: [3, 2, 0, 1, 2] },
    air: { level: 0.05, low: 240, high: 1900 },
  },
  {
    id: 'switchyard', name: 'Switchyard', bar: 4.8, beats: 8, pulse: 0.75, level: 1.75,
    chords: {
      calm: [[37, [56, 61, 64, 68]], [37, [56, 61, 63, 68]], [33, [57, 61, 64, 68]], [35, [54, 59, 63, 66]]],
      near: [[37, [56, 61, 64, 71]], [33, [57, 61, 64, 68]], [40, [56, 59, 64, 68]], [35, [54, 59, 63, 68]]],
      dark: [[37, [55, 61, 64, 67]], [33, [57, 60, 63, 66]], [32, [56, 60, 63, 66]]],
    },
    pad: { wave: 'sawtooth', open: 1100, level: 0.024, glide: 1 },
    run: { wave: 'square', steps: 32, calm: 0.7, near: 1, length: 0.13, level: 0.014, pattern: [0, 0, 2, 1, 3, 0, 2, 3] },
    thump: { beats: [0, 2, 4, 6], level: 0.2 },
  },
  {
    id: 'pulsar', name: 'Pulsar', bar: 5.6, beats: 7, pulse: 0.8, level: 1.78,
    chords: {
      calm: [[31, [58, 62, 65, 69]], [34, [58, 62, 65, 72]], [27, [58, 62, 67, 70]], [29, [57, 60, 65, 67]]],
      near: [[31, [55, 62, 65, 70]], [27, [55, 58, 62, 67]], [34, [53, 58, 62, 65]], [29, [57, 60, 65, 72]]],
      dark: [[31, [55, 58, 61, 66]], [27, [54, 58, 61, 63]], [26, [54, 57, 60, 63]]],
    },
    pad: { wave: 'sawtooth', open: 1000, level: 0.028, glide: 5 },
    run: { wave: 'triangle', steps: 28, calm: 0.45, near: 0.9, length: 0.3, level: 0.04, pattern: [0, 2, 3, 1, 2, 3, 1] },
    thump: { beats: [0, 3, 5], level: 0.22 },
  },
  {
    id: 'letters-home', name: 'Letters home', bar: 7.2, beats: 3, pulse: 0.4, level: 1.15,
    chords: {
      calm: [[31, [59, 62, 66, 69]], [35, [57, 62, 66, 71]], [36, [59, 64, 67, 71]], [38, [57, 60, 66, 69]], [28, [59, 62, 67, 71]], [36, [60, 64, 67, 74]]],
      near: [[31, [59, 62, 67, 71]], [28, [59, 64, 67, 71]], [36, [59, 64, 67, 72]], [38, [57, 62, 66, 69]]],
      dark: [[31, [58, 62, 66, 67]], [27, [58, 63, 66, 70]], [36, [60, 63, 66, 69]]],
    },
    pad: { wave: 'triangle', open: 1700, level: 0.042, glide: 2 },
    run: { wave: 'sine', steps: 36, calm: 0.14, near: 0.42, length: 0.8, level: 0.04, pattern: [0, 2, 3] },
    lead: { wave: 'triangle', level: 0.05, lines: [[[0, 2], [0.34, 3], [0.67, 1]], [[0, 3]], [[0, 1], [0.5, 2]], [[0, 3], [0.67, 2]], [], [[0.34, 3], [0.67, 2]]] },
  },
  {
    id: 'deep-field', name: 'Deep field', bar: 16, beats: 4, pulse: 0.25, level: 1.58,
    chords: {
      calm: [[27, [58, 63, 67, 70]], [32, [58, 63, 67, 72]], [29, [56, 60, 63, 70]], [34, [56, 60, 65, 72]]],
      near: [[27, [55, 58, 65, 70]], [36, [55, 58, 63, 67]], [32, [56, 60, 63, 67]], [34, [56, 62, 65, 68]]],
      dark: [[27, [54, 58, 61, 65]], [23, [54, 59, 61, 65]], [32, [56, 59, 63, 65]]],
    },
    pad: { wave: 'sawtooth', open: 1250, level: 0.03, glide: 12 },
    run: { wave: 'sine', steps: 32, calm: 0.09, near: 0.34, length: 2.2, level: 0.045, pattern: [2, 0, 3, 1] },
    lead: { wave: 'sine', level: 0.055, lines: [[[0.25, 3]], [[0.1, 2], [0.55, 1]], [], [[0.3, 3], [0.7, 2]]] },
    air: { level: 0.028, low: 180, high: 900 },
  },
  {
    id: 'night-train', name: 'Night train', bar: 4.4, beats: 8, pulse: 0.6, level: 1.5,
    chords: {
      calm: [[28, [55, 59, 64, 66]], [28, [55, 59, 62, 66]], [36, [55, 59, 64, 67]], [33, [57, 60, 64, 66]]],
      near: [[28, [55, 59, 64, 71]], [36, [55, 60, 64, 67]], [31, [55, 59, 62, 69]], [38, [54, 57, 62, 66]]],
      dark: [[28, [55, 58, 61, 64]], [36, [54, 60, 63, 66]], [35, [54, 57, 60, 63]]],
    },
    pad: { wave: 'sawtooth', open: 800, level: 0.028, glide: 2 },
    run: { wave: 'sawtooth', steps: 32, calm: 0.38, near: 0.8, length: 0.16, level: 0.017, pattern: [0, 3, 1, 2] },
    thump: { beats: [0, 3, 4, 7], level: 0.17 },
    lead: { wave: 'triangle', level: 0.036, lines: [[[0, 3]], [], [[0.25, 2], [0.75, 3]], [], [[0, 1], [0.5, 2]], [], [], []] },
  },
]

/** What plays with a theme: its own pieces, or those of the house. */
export const piecesOf = (themeId: string): Piece[] => themeById(themeId).music ?? pieces

/** Writes the music ahead of time into any audio context, so it can also be rendered to a file. */
export class Score {
  mood: Mood = 'calm'
  /** Fades the whole piece, for the change to another one. */
  readonly out: GainNode
  private piece: Piece
  private ctx: BaseAudioContext
  private bus: GainNode
  private echo: DelayNode
  private bar = 0
  private next: number
  private space?: AudioBuffer

  constructor(ctx: BaseAudioContext, to: AudioNode, piece = pieces[0]) {
    this.piece = piece
    this.out = new GainNode(ctx, { gain: piece.level })
    this.out.connect(to)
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
    this.echo = new DelayNode(ctx, { delayTime: Math.min(0.9, (piece.bar / piece.run.steps) * 3), maxDelayTime: 1 })
    const again = new GainNode(ctx, { gain: 0.45 })
    this.echo.connect(again).connect(this.echo)
    this.echo.connect(this.bus)
    this.bus.connect(limit)
    this.bus.connect(hall).connect(wet).connect(limit)
    limit.connect(this.out)
    if (piece.air) this.space = this.noise()
  }

  /** Even noise, for the wind. */
  private noise() {
    const b = this.ctx.createBuffer(1, this.ctx.sampleRate * 3, this.ctx.sampleRate), d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    return b
  }

  /** Writes everything that starts before `time`. */
  advance(time: number) {
    while (this.next < time) { this.write(this.next); this.next += this.piece.bar; this.bar++ }
  }

  private tone(type: OscillatorType, at: number, end: number, pan: number, to: AudioNode) {
    const osc = new OscillatorNode(this.ctx, { type }), gain = new GainNode(this.ctx, { gain: 0 }), side = new StereoPannerNode(this.ctx, { pan })
    osc.connect(gain).connect(side).connect(to)
    osc.start(at); osc.stop(end)
    osc.onended = () => side.disconnect()
    return { osc, gain: gain.gain }
  }

  private write(at: number) {
    const { ctx, mood, bar, piece } = this, { pad, run, bar: length } = piece
    const list = piece.chords[mood], [bass, notes] = list[bar % list.length], end = at + length + 5

    // The ground: a low fifth that breathes with the beat.
    const beat = length / piece.beats
    for (const [n, level] of [[bass, 0.15], [bass + 12, 0.07], [bass + 19, 0.045]]) {
      const { osc, gain } = this.tone('sine', at, end, 0, this.bus)
      osc.frequency.value = hz(n)
      gain.setValueAtTime(0, at)
      for (let i = 0; i < piece.beats; i++) {
        gain.linearRampToValueAtTime(level * Math.min(1, 0.45 + i * 0.3), at + i * beat + beat * (piece.pulse > 0.6 ? 0.12 : 0.5))
        gain.linearRampToValueAtTime(level * (1 - piece.pulse), at + (i + 1) * beat)
      }
      gain.linearRampToValueAtTime(0, at + length + 1.2)
    }

    // The pad: each voice slides up into its note, one after the other.
    const filter = new BiquadFilterNode(ctx, { type: 'lowpass', Q: 1.2, frequency: 260 })
    filter.connect(this.bus)
    filter.frequency.setValueAtTime(260, at)
    filter.frequency.exponentialRampToValueAtTime(pad.open * (mood === 'dark' ? 0.43 : mood === 'near' ? 1.3 : 1), at + length * 0.6)
    filter.frequency.exponentialRampToValueAtTime(240, end)
    notes.forEach((n, i) => {
      const start = at + i * length * 0.07, arrive = start + length * 0.2 + i * 0.4
      for (const detune of [-7, 6]) {
        const { osc, gain } = this.tone(pad.wave, start, end, (i / 3 - 0.5) * 1.2 + detune * 0.02, filter)
        osc.detune.value = detune
        osc.frequency.setValueAtTime(hz(n - (pad.glide && i === bar % 4 ? 12 : pad.glide)), start)
        osc.frequency.exponentialRampToValueAtTime(hz(n), arrive)
        gain.setValueAtTime(0, start)
        gain.linearRampToValueAtTime(pad.level, Math.min(arrive + 0.6, at + length))
        gain.setValueAtTime(pad.level, at + length)
        gain.linearRampToValueAtTime(0, end)
      }
    })
    setTimeout(() => filter.disconnect(), Math.max(0, end + 1 - ctx.currentTime) * 1000)

    this.extras(at, notes)

    // Far away, something answers. Close to a machine it becomes a steady run of small notes.
    const busy = mood === 'dark' ? 0 : run[mood], step = length / run.steps
    for (let s = 0; s < run.steps; s++) {
      if (Math.random() > busy * (0.55 + 0.45 * Math.sin((s / run.steps) * Math.PI))) continue
      const t = at + s * step, n = notes[(run.pattern[s % run.pattern.length] + bar) % notes.length] + (s % 8 > 4 ? 12 : 0) + (mood === 'calm' ? 12 : 0)
      const { osc, gain } = this.tone(run.wave, t, t + run.length + 0.05, Math.sin(s * 1.7) * 0.7, this.echo)
      osc.frequency.value = hz(n)
      gain.setValueAtTime(0, t)
      gain.linearRampToValueAtTime(run.level, t + 0.008)
      gain.exponentialRampToValueAtTime(0.0004, t + run.length)
    }
  }

  private extras(at: number, notes: number[]) {
    const { ctx, bar, mood, piece: { lead, thump, air, keys, bar: length, beats } } = this
    if (keys) {
      const arp = keys.arp[bar % keys.arp.length], step = length / arp.length
      arp.forEach((n, s) => {
        // In the dark every other note is missing.
        if (n < 0 || (mood === 'dark' && s % 4)) return
        this.key(at + s * step, notes[n % notes.length] + 12 * Math.floor(n / notes.length), keys.level * (s % 4 ? 0.62 : 0.85), keys.length, Math.sin(s * 0.8) * 0.4)
      })
      if (mood !== 'dark') for (const [s, n] of keys.tune?.[bar % keys.tune.length] ?? []) this.key(at + s * step, n, keys.level, keys.length * 1.7, 0.1)
    }
    for (const [k, [share, note]] of (mood === 'dark' ? [] : lead?.lines[bar % lead.lines.length] ?? []).entries()) {
      const line = lead!.lines[bar % lead!.lines.length], t = at + share * length, until = at + (line[k + 1]?.[0] ?? 1) * length
      const { osc, gain } = this.tone(lead!.wave, t, until + 1.3, 0.15, this.echo), sway = new OscillatorNode(ctx, { frequency: 4.6 }), depth = new GainNode(ctx, { gain: 0 })
      osc.frequency.setValueAtTime(hz(notes[note] + 11), t)
      osc.frequency.exponentialRampToValueAtTime(hz(notes[note] + 12), t + 0.16)
      // It begins to sway once the note stands.
      sway.connect(depth).connect(osc.detune)
      depth.gain.setValueAtTime(0, t + 0.5); depth.gain.linearRampToValueAtTime(9, t + 1.6)
      sway.start(t); sway.stop(until + 1.3)
      gain.setValueAtTime(0, t)
      gain.linearRampToValueAtTime(lead!.level, t + 0.25)
      gain.setValueAtTime(lead!.level, Math.max(t + 0.26, until - 0.3))
      gain.linearRampToValueAtTime(0, until + 1.2)
    }
    for (const b of (thump?.near && mood !== 'near' ? [] : mood === 'dark' ? thump?.beats.slice(0, 1) : thump?.beats) ?? []) {
      const t = at + (b * length) / beats, { osc, gain } = this.tone('sine', t, t + 0.4, 0, this.bus)
      osc.frequency.setValueAtTime(108, t)
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.11)
      gain.setValueAtTime(0, t)
      gain.linearRampToValueAtTime(thump!.level * (b ? 0.75 : 1), t + 0.006)
      gain.exponentialRampToValueAtTime(0.0005, t + 0.36)
    }
    if (air) {
      const wind = new AudioBufferSourceNode(ctx, { buffer: this.space, loop: true }), band = new BiquadFilterNode(ctx, { type: 'bandpass', Q: 1.6, frequency: air.low })
      const gain = new GainNode(ctx, { gain: 0 }), side = new StereoPannerNode(ctx, { pan: -0.6 }), half = at + length * 0.55
      wind.connect(band).connect(gain).connect(side).connect(this.bus)
      band.frequency.setValueAtTime(air.low, at)
      band.frequency.exponentialRampToValueAtTime(air.high, half)
      band.frequency.exponentialRampToValueAtTime(air.low, at + length)
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(air.level, half)
      gain.gain.linearRampToValueAtTime(0, at + length)
      side.pan.setValueAtTime(-0.6, at); side.pan.linearRampToValueAtTime(0.6, at + length)
      wind.start(at); wind.stop(at + length)
      wind.onended = () => side.disconnect()
    }
  }

  /** One key of an electric piano: a sine that another one bends, brightly when struck and hardly at all as it fades. */
  private key(at: number, note: number, level: number, length: number, pan: number) {
    const { osc, gain } = this.tone('sine', at, at + length + 0.05, pan, this.echo), f = hz(note)
    const tine = new OscillatorNode(this.ctx, { frequency: f * 2 }), depth = new GainNode(this.ctx, { gain: 0 })
    osc.frequency.value = f
    tine.connect(depth).connect(osc.frequency)
    depth.gain.setValueAtTime(f * 1.5, at)
    depth.gain.exponentialRampToValueAtTime(f * 0.08, at + length * 0.6)
    tine.start(at); tine.stop(at + length + 0.05)
    gain.setValueAtTime(0, at)
    gain.linearRampToValueAtTime(level, at + 0.006)
    gain.exponentialRampToValueAtTime(0.0004, at + length)
  }

  /** Something rare passes in the sky: a few high notes of the chord, far away. */
  shimmer() {
    const list = this.piece.chords[this.mood], notes = list[Math.max(0, this.bar - 1) % list.length][1], t = this.ctx.currentTime + 0.05
    for (let i = 0; i < 7; i++) {
      const at = t + i * 0.17, { osc, gain } = this.tone('sine', at, at + 2.6, (i / 6 - 0.5) * 1.4, this.echo)
      osc.frequency.value = hz(notes[i % notes.length] + 24 + (i > 3 ? 12 : 0))
      gain.setValueAtTime(0, at)
      gain.linearRampToValueAtTime(0.03, at + 0.02)
      gain.exponentialRampToValueAtTime(0.0003, at + 2.5)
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

/** Most browsers allow sound only after the first touch or key. It is tried at once all the same: some allow it, and a screen on a wall may be set to. */
export function playMusic(): () => void {
  const list = () => piecesOf(useStore.getState().themeId)
  // Every visit begins with a piece at random, but not the one heard last. So does every theme with music of its own.
  const pick = () => {
    const others = list().filter((p) => p.id !== useStore.getState().track)
    useStore.getState().set({ track: (others[Math.floor(Math.random() * others.length)] ?? list()[0]).id })
  }
  pick()
  let ctx: AudioContext | undefined, master: GainNode | undefined, score: Score, timer: ReturnType<typeof setInterval> | undefined
  const moodOf = (s: ReturnType<typeof useStore.getState>): Mood => (s.impact ? 'dark' : s.focus.boardId ? 'near' : 'calm')
  /** The interface asks for a touch while this is so. */
  const heed = () => { const s = useStore.getState(), hushed = !!ctx && ctx.state !== 'running' && s.music && s.phase !== 'intro'; if (s.hushed !== hushed) useStore.setState({ hushed }) }
  const apply = () => {
    heed()
    const { music, volume, phase } = useStore.getState(), on = music && !document.hidden && phase !== 'intro' && !useRadio.getState().on
    if (!ctx) return
    if (on) void ctx.resume()
    master!.gain.cancelScheduledValues(ctx.currentTime)
    master!.gain.setTargetAtTime(on ? volume ** 2 * 1.6 : 0, ctx.currentTime, on ? 0.6 : 0.15)
    clearInterval(timer)
    // Silent also means idle: nothing is written or computed.
    timer = on ? setInterval(tick, 400) : undefined
    if (!on) setTimeout(() => { if (!talk.on && (!useStore.getState().music || document.hidden)) void ctx?.suspend() }, 900)
  }
  let since = 0
  /** Lets the piece that plays fade while the chosen one begins. */
  const change = (seconds: number) => {
    const now = ctx!.currentTime, { track } = useStore.getState(), old = score as Score | undefined
    score = new Score(ctx!, master!, list().find((p) => p.id === track) ?? list()[0])
    since = now
    if (!old) return
    old.out.gain.setTargetAtTime(0, now, seconds / 4)
    setTimeout(() => old.out.disconnect(), seconds * 1500)
  }
  const tick = () => {
    // Every few minutes the next piece takes over.
    if (ctx!.currentTime - since > 210) { const all = list(), i = all.findIndex((p) => p.id === useStore.getState().track); useStore.getState().set({ track: all[(i + 1) % all.length].id }) }
    score.mood = moodOf(useStore.getState())
    score.advance(ctx!.currentTime + 1.5)
  }
  const begin = () => {
    // The old computer has sounds of its own.
    if (!useStore.getState().music || useStore.getState().phase === 'intro') return
    if (!ctx) {
      ctx = audio()
      ctx.addEventListener('statechange', heed)
      master = new GainNode(ctx, { gain: 0 })
      master.connect(bed())
      change(0)
      tick()
      apply()
    } else if (ctx.state !== 'running' && !document.hidden) void ctx.resume()
  }
  const off = useStore.subscribe((now, before) => {
    if (now.themeId !== before.themeId && !list().some((p) => p.id === now.track)) return pick()
    if (now.phase !== before.phase) { begin(); apply() }
    if (now.music !== before.music || now.volume !== before.volume) { begin(); apply() }
    if (ctx && now.track !== before.track) { change(ctx.currentTime - since > 200 ? 10 : 2.5); if (now.music) tick() }
    if (ctx && now.music && now.impact && now.impact.source.id !== before.impact?.source.id) score.fall()
  })
  const other = useRadio.subscribe((now, before) => { if (now.on !== before.on) apply() })
  const heard = useSky.subscribe((now, before) => { if (ctx && now.event && now.event.id !== before.event?.id && useStore.getState().music) score.shimmer() })
  // On a touch screen Safari counts only the end of a tap. It also stops the sound when the phone is locked or rings.
  addEventListener('pointerdown', begin)
  // A finger that slides makes no click.
  addEventListener('pointerup', begin, true)
  addEventListener('click', begin, true)
  addEventListener('keydown', begin)
  document.addEventListener('visibilitychange', apply)
  begin()
  return () => {
    off(); heard(); other(); clearInterval(timer)
    removeEventListener('pointerdown', begin); removeEventListener('pointerup', begin, true); ctx?.removeEventListener('statechange', heed); removeEventListener('click', begin, true); removeEventListener('keydown', begin); document.removeEventListener('visibilitychange', apply)
    master?.disconnect()
  }
}
