import { time } from './clock.ts'
import type { Body, Universe } from '../../shared/universe.ts'

/** Work that was seen to happen between two readings: a scheduled job that finished, or a sudden burst of CPU. */
export type Pulse = 'job' | 'burst'
export interface Beat { bodyId: string; kind: Pulse }

export const coresOf = (b: Body) => b.cpuCores ?? b.moons.reduce((n, m) => n + (m.cpuCores ?? 0), 0)

/** Traffic from 0 to 1. Each step is ten times the one before: networks go from bytes to gigabytes. */
export const flowing = (b: Body | undefined) => Math.min(1, Math.log10(1 + (b?.traffic?.bytesPerSecond ?? 0) / 1000) / 5)

export function beats(before: Universe, now: Universe): Beat[] {
  const old = new Map(before.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const))), out: Beat[] = []
  for (const b of now.systems.flatMap((s) => s.bodies)) {
    const was = old.get(b.id)
    if (!was || b.kind !== 'app') continue
    if (b.schedules.some((s) => { const last = was.schedules.find((x) => x.name === s.name)?.lastSuccess; return last && s.lastSuccess && Date.parse(s.lastSuccess) > Date.parse(last) })) out.push({ bodyId: b.id, kind: 'job' })
    const from = coresOf(was), to = coresOf(b)
    // An eighth of a core, and well above where it was: below that all readings waver.
    if (from > 0 && to > 0.125 && to > from * 2.5) out.push({ bodyId: b.id, kind: 'burst' })
  }
  return out
}

/** The latest of each app, for the scene to pick up. Times are those of `performance.now()`. */
export const recent = new Map<string, { kind: Pulse; at: number }>()
/** Jobs often finish at the same minute; one after another they can be followed. */
export function note(list: Beat[], now = performance.now()) {
  for (const [id, { at }] of recent) if (now - at > 10000) recent.delete(id)
  list.forEach(({ bodyId, kind }, i) => recent.set(bodyId, { kind, at: now + i * 1200 }))
}

/** A job is at work, or was in the last ten minutes. */
export const working = (b: Body, now = time()) => b.schedules.some((s) => !s.suspended && [s.lastRun, s.lastSuccess].some((t) => t && now - Date.parse(t) < 6e5))
