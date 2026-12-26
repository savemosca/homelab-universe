import { create } from 'zustand'
import type { Universe } from '../../shared/universe.ts'
import { plural } from './format.ts'

/**
 * Rare things in the sky, and visitors of a planet: `ward` is attacks turned away, `cargo` a new version.
 * Most say something about the homelab;
 * a probe, a flare and shooting stars are only there for those who stay a while.
 */
export type SkyKind = 'comet' | 'nova' | 'alignment' | 'probe' | 'shower' | 'note' | 'ward' | 'cargo'
export interface SkyEvent { kind: SkyKind; text: string; /** The app it is about. */ bodyId?: string; /** Planets that line up. */ ids?: string[]; /** How many attacks. */ count?: number; /** Colour of a nova. */ color?: string }

/** How long each is seen, in seconds. */
export const lasts: Record<SkyKind, number> = { comet: 20, nova: 16, alignment: 9, probe: 46, shower: 14, note: 8, ward: 9, cargo: 13 }

interface Sky { event?: SkyEvent & { id: number }; queue: SkyEvent[]; add(e: SkyEvent): void; /** A word, now, beside whatever passes. */ say(text: string): void; end(id: number): void }
let count = 0
/** One at a time: two wonders at once are a mess. */
export const useSky = create<Sky>((set, get) => ({
  queue: [],
  add: (e) => { const { event, queue } = get(); if (!event) set({ event: { ...e, id: ++count } }); else if (queue.length < 3) set({ queue: [...queue, e] }) },
  say: (text) => { const { event, add } = get(); if (event) set({ event: { ...event, text, bodyId: undefined } }); else add({ kind: 'note', text }) },
  end: (id) => { const { event, queue: [next, ...queue] } = get(); if (event?.id === id) set({ event: next && { ...next, id: ++count }, queue }) },
}))

/** Runs once a day or less. Jobs of every hour would fill the sky with comets. */
export const isRare = (cron: string) => { const [minute, hour] = cron.trim().split(/\s+/); return /^(@daily|@midnight|@weekly|@monthly|@yearly|@annually)$/.test(minute) || (/^\d+$/.test(minute) && /^\d+$/.test(hour ?? '')) }

/** What two readings in a row have to tell. */
export function news(before: Universe, now: Universe): SkyEvent[] {
  const old = new Map(before.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const))), out: SkyEvent[] = []
  // A source that comes back brings many bodies at once: those are not new.
  const attacks = (now.shield?.alerts ?? 0) - (before.shield?.alerts ?? Infinity)
  // The count starts again from nothing when the guard restarts.
  if (attacks > 0 && now.shield?.bodyId) out.push({ kind: 'ward', bodyId: now.shield.bodyId, count: attacks, text: `${plural(attacks, 'attack')} turned away` })
  if (before.power && now.power && before.power.battery !== now.power.battery) out.push({ kind: 'note', text: now.power.battery ? 'The mains are out: running on battery' : 'The mains are back' })
  let landed = 0
  const arrived = now.systems.flatMap((s) => s.bodies).filter((b) => !old.has(b.id))
  for (const b of now.systems.flatMap((s) => s.bodies)) {
    const was = old.get(b.id)
    if (!was) { if (b.kind === 'app' && b.moons.length && arrived.length <= 3) out.push({ kind: 'nova', color: '#9fd0ff', bodyId: b.id, text: `New star: ${b.name}` }); continue }
    // A big update renews many apps at once: three freighters tell enough.
    if (b.kind === 'app' && was.version && b.version && was.version !== b.version && landed++ < 3) out.push({ kind: 'cargo', bodyId: b.id, text: `${b.name}: ${was.version} to ${b.version}` })
    if (was.status === 'down' && b.status === 'healthy') out.push({ kind: 'nova', color: '#ffd9a0', bodyId: b.id, text: `Nova: ${b.name} shines again` })
    for (const s of b.schedules) {
      const last = was.schedules.find((x) => x.name === s.name)?.lastSuccess
      if (last && s.lastSuccess && Date.parse(s.lastSuccess) > Date.parse(last) && isRare(s.cron)) out.push({ kind: 'comet', bodyId: b.id, text: `Comet: ${s.name} has finished` })
    }
  }
  return out
}

/** Apps that are a whole number of years old on this day. */
export const birthdays = (u: Universe, today: Date) => u.systems.flatMap((s) => s.bodies).flatMap((b) => {
  if (b.kind !== 'app' || !b.createdAt) return []
  const born = new Date(b.createdAt), years = today.getFullYear() - born.getFullYear()
  return years > 0 && born.getMonth() === today.getMonth() && born.getDate() === today.getDate() ? [{ body: b, years }] : []
})

/** Peaks of the main meteor showers, as month and day, and the nights around them. */
const showers: [name: string, month: number, day: number, around: number][] = [
  ['Quadrantids', 1, 3, 1], ['Lyrids', 4, 22, 1], ['Eta Aquariids', 5, 6, 2], ['Perseids', 8, 12, 2], ['Orionids', 10, 21, 2], ['Leonids', 11, 17, 1], ['Geminids', 12, 14, 2], ['Ursids', 12, 22, 1],
]
export function showerOn(date: Date): string | undefined {
  const day = Date.UTC(2001, date.getMonth(), date.getDate())
  return showers.find(([, m, d, around]) => Math.abs(day - Date.UTC(2001, m - 1, d)) <= around * 864e5)?.[0]
}

/** Planets of three different orbits in one direction from the star, within `within` radians. */
export function aligned(planets: { id: string; ring: number; angle: number }[], within = 0.05): string[] | undefined {
  const TAU = Math.PI * 2
  for (const p of planets) {
    const near = planets.filter((q) => { const d = (((q.angle - p.angle) % TAU) + TAU) % TAU; return d <= within })
    const best = [...new Map(near.map((q) => [q.ring, q])).values()].sort((a, b) => a.ring - b.ring)
    if (best.length >= 3) return best.map((q) => q.id)
  }
}
