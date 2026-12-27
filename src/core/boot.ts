import { useStore } from './store.ts'

let shared: AudioContext | undefined, door: GainNode | undefined
/** One for the whole page: a browser lets it sound once somebody has pressed something, and only the one started then. */
export const audio = () => {
  // An iPhone takes the sounds of a page for effects, and mutes them with its ring switch. This is music.
  const session = (navigator as { audioSession?: { type: string } }).audioSession
  if (session && !shared) session.type = 'playback'
  return (shared ??= new AudioContext())
}
/** Everything that sounds goes out through here. */
export function speaker(): GainNode {
  if (door) return door
  const ctx = audio(), out = (door = new GainNode(ctx))
  out.connect(ctx.destination)
  // A page that goes away cuts the sound in the middle of a wave, which is heard as a pop. It fades first: the sound is
  // made on a thread of its own, so the page only has to stay for as long as the fade takes to reach the speakers.
  addEventListener('pagehide', () => {
    if (ctx.state !== 'running') return
    const now = ctx.currentTime, wait = 40 + Math.min(80, 1000 * ((ctx.baseLatency || 0) + (ctx.outputLatency || 0)))
    out.gain.cancelScheduledValues(now)
    out.gain.setValueAtTime(out.gain.value, now)
    out.gain.linearRampToValueAtTime(0, now + 0.025)
    for (const end = performance.now() + wait; performance.now() < end;);
  })
  // Kept by the browser, and shown again with the back button.
  addEventListener('pageshow', (e) => { if (e.persisted) { out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(1, ctx.currentTime, 0.1) } })
  return out
}

/** Somebody speaks or listens: the sound must not be switched off with the music. */
export const talk = { on: false }
let under: GainNode | undefined
/** The music goes through here, so that it can make room for a voice. */
export function bed(): GainNode {
  if (!under) { under = new GainNode(audio()); under.connect(speaker()) }
  return under
}

/**
 * The sounds of the old computer, all made here: the hum of its screen, the chime and the disk when it wakes,
 * a beep for each line, the fanfare of the title, and the fall into the tunnel.
 */
export class Boot {
  private ctx = audio()
  private out = new GainNode(this.ctx, { gain: 0 })
  private hum: OscillatorNode[] = []
  private noise: AudioBuffer
  private off: () => void

  constructor() {
    void this.ctx.resume()
    this.out.connect(speaker())
    const level = () => { const { music, volume } = useStore.getState(); this.out.gain.setTargetAtTime(music ? volume ** 2 * 2.4 : 0, this.ctx.currentTime, 0.05) }
    level()
    this.off = useStore.subscribe((now, was) => { if (now.music !== was.music || now.volume !== was.volume) level() })
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }

  private tone(type: OscillatorType, hz: number, at: number, length: number, level: number, { attack = 0.004, low = 20000 } = {}) {
    const t = this.ctx.currentTime + at, osc = new OscillatorNode(this.ctx, { type, frequency: hz }), gain = new GainNode(this.ctx, { gain: 0 })
    osc.connect(gain).connect(new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: low })).connect(this.out)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(level, t + attack)
    gain.gain.setTargetAtTime(0, t + attack, length / 3)
    osc.start(t); osc.stop(t + attack + length * 2)
    return osc
  }

  private hiss(at: number, length: number, level: number, type: BiquadFilterType, from: number, to = from, q = 0.8) {
    const t = this.ctx.currentTime + at, src = new AudioBufferSourceNode(this.ctx, { buffer: this.noise, loop: true }), band = new BiquadFilterNode(this.ctx, { type, frequency: from, Q: q }), gain = new GainNode(this.ctx, { gain: 0 })
    src.connect(band).connect(gain).connect(this.out)
    band.frequency.setValueAtTime(from, t)
    band.frequency.exponentialRampToValueAtTime(to, t + length)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(level, t + Math.min(0.4, length * 0.3))
    gain.gain.linearRampToValueAtTime(0, t + length)
    src.start(t, Math.random()); src.stop(t + length + 0.05)
  }

  /** The switch, the tube, a chime that opens over it, and a disk that finds its place. */
  power() {
    this.hiss(0, 0.05, 0.5, 'bandpass', 2400)
    this.tone('sine', 62, 0, 0.35, 0.5)
    for (const [hz, level] of [[120, 0.014], [240, 0.003], [72, 0.006]]) {
      const osc = new OscillatorNode(this.ctx, { frequency: hz }), gain = new GainNode(this.ctx, { gain: 0 })
      osc.connect(gain).connect(this.out)
      gain.gain.setTargetAtTime(level, this.ctx.currentTime + 0.1, 0.5)
      osc.start()
      this.hum.push(osc)
    }
    this.hiss(0.1, 4.6, 0.05, 'lowpass', 500, 2600)
    // F, then B flat, C, and home.
    const pad = (at: number, length: number, notes: number[]) => { for (const hz of notes) for (const off of [-1.5, 1.5]) this.tone('sawtooth', hz + off, at, length, 0.022, { attack: 0.25, low: 1500 }) }
    pad(0.1, 1.3, [175, 262]); pad(0.95, 1.4, [117, 175, 233, 294, 349]); pad(1.9, 1.3, [131, 262, 330, 392, 523]); pad(2.6, 2.6, [87, 175, 262, 349, 440, 523])
    ;[523, 698, 880, 1047].forEach((hz, i) => { this.tone('triangle', hz, 0.5 + i * 0.24, 0.9, 0.09); this.tone('sine', hz * 2, 0.5 + i * 0.24, 0.5, 0.02) })
    for (const at of [1.15, 1.33, 1.42, 2.7, 2.78, 2.98, 3.06, 3.14, 3.8]) { this.hiss(at, 0.035, 0.22, 'bandpass', 1500 + Math.random() * 1500, undefined, 4); this.tone('square', 90 + Math.random() * 60, at, 0.03, 0.05, { low: 700 }) }
  }
  key() { this.hiss(0, 0.028, 0.3, 'bandpass', 2200 + Math.random() * 1600, undefined, 1.5); this.tone('square', 130 + Math.random() * 50, 0, 0.02, 0.05, { low: 900 }) }
  line() { this.tone('square', 1170, 0, 0.045, 0.045, { low: 5000 }) }
  title() {
    ;[554, 740, 880, 1109].forEach((hz, i) => this.tone('square', hz, i * 0.07, 0.06, 0.05, { low: 5000 }))
    for (const hz of [277, 554, 740]) this.tone('square', hz, 0.36, 0.62, 0.05, { low: 4200 })
    const low = this.tone('sine', 130, 0.36, 0.7, 0.5)
    low.frequency.exponentialRampToValueAtTime(55, this.ctx.currentTime + 0.9)
  }
  press() { this.tone('square', 740, 0, 0.05, 0.06, { low: 5000 }); this.hiss(0, 0.03, 0.3, 'bandpass', 2600) }
  /** Everything rises, and is left behind. */
  warp() {
    const t = this.ctx.currentTime + 0.12
    this.hiss(0.05, 1.25, 0.13, 'bandpass', 260, 6000, 0.7)
    for (const [k, level] of [[1, 0.12], [2, 0.07], [3, 0.045], [5, 0.025]]) {
      const osc = this.tone('sawtooth', 135 * k, 0.12, 0.6, level, { attack: 0.45, low: 5000 })
      osc.frequency.setValueAtTime(135 * k, t)
      osc.frequency.exponentialRampToValueAtTime(900 * k, t + 1.7)
    }
    for (const hz of [73.4, 110, 146.8]) this.tone('triangle', hz, 0.1, 3.4, 0.1, { attack: 0.7 })
    this.quiet(1.2)
  }
  private quiet(after: number) { const t = this.ctx.currentTime + after; for (const o of this.hum.splice(0)) o.stop(t) }
  /** The last notes may ring out. */
  end(cut: boolean) {
    this.quiet(0)
    this.off()
    if (cut) this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06)
    setTimeout(() => this.out.disconnect(), cut ? 500 : 6000)
  }
}
