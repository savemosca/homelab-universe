import { create } from 'zustand'
import type { SkyEvent, SkyKind } from '../../shared/rules/news.ts'

/**
 * Rare things in the sky, and visitors of a planet: `ward` is attacks turned away, `cargo` a new version.
 * Most say something about the homelab;
 * a probe, a flare and shooting stars are only there for those who stay a while.
 */
export * from '../../shared/rules/news.ts'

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

/** Planets of three different orbits in one direction from the star, within `within` radians. */
export function aligned(planets: { id: string; ring: number; angle: number }[], within = 0.05): string[] | undefined {
  const TAU = Math.PI * 2
  for (const p of planets) {
    const near = planets.filter((q) => { const d = (((q.angle - p.angle) % TAU) + TAU) % TAU; return d <= within })
    const best = [...new Map(near.map((q) => [q.ring, q])).values()].sort((a, b) => a.ring - b.ring)
    if (best.length >= 3) return best.map((q) => q.id)
  }
}
