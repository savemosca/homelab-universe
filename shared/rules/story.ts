import type { Mark } from '../changes.ts'

export type MomentKind = 'start' | 'new' | 'moved' | 'back' | 'gone' | 'version' | 'power' | 'end'
/** One scene of the story: a reading that was kept, and who it is about. */
export interface Moment { at: number; kind: MomentKind; /** As it was called then. Without one it is about the whole. */ name?: string; text: string }

const tellings: [RegExp, (m: string[]) => { kind: MomentKind; name?: string; text: string; worth: number }][] = [
  [/^The mains (went out|came back)$/, ([, what]) => ({ kind: 'power', text: `The mains ${what}`, worth: what === 'went out' ? 4.5 : 2 })],
  [/^(.+) is new$/, ([, name]) => ({ kind: 'new', name, text: 'Joined the homelab', worth: 5 })],
  [/^(.+) moved to (.+)$/, ([, name, to]) => ({ kind: 'moved', name, text: `Moved to ${to}`, worth: 4 })],
  [/^(.+) came back$/, ([, name]) => ({ kind: 'back', name, text: 'Back on its feet', worth: 3.5 })],
  [/^(.+) is gone$/, ([, name]) => ({ kind: 'gone', name, text: 'Seen here for the last time', worth: 3 })],
  [/^(.+): (\S+) to (\S+)$/, ([, name, from, to]) => ({ kind: 'version', name, text: `Updated from ${from} to ${to}`, worth: from.replace(/^\D*/, '').split('.')[0] === to.replace(/^\D*/, '').split('.')[0] ? 1.5 : 3 })],
]

/**
 * The best moments of what was kept, in order, between how it was and how it is. Each app comes once, and one kind of
 * news makes room for the others: a month of updates is no story. Nothing when too little has happened.
 */
export function storyOf(marks: Mark[], most = 12): Moment[] {
  const best = new Map<string, Moment & { worth: number }>()
  marks.forEach((m, i) => {
    for (const text of m.changes ?? []) for (const [form, tell] of tellings) {
      const found = form.exec(text)
      if (!found) continue
      const { worth, ...told } = tell(found), id = told.name ?? told.text, old = best.get(id)
      // Somebody who has gone is seen in the reading before.
      if (!old || worth >= old.worth) best.set(id, { ...told, at: told.kind === 'gone' ? marks[Math.max(0, i - 1)].at : m.at, worth })
      break
    }
  })
  const left = [...best.values()].sort((a, b) => b.at - a.at), chosen: Moment[] = [], times = new Map<MomentKind, number>()
  while (left.length && chosen.length < most) {
    const value = (m: Moment & { worth: number }) => m.worth - (times.get(m.kind) ?? 0) * 0.8
    const next = left.reduce((a, b) => (value(b) > value(a) ? b : a)), { worth: _, ...moment } = next
    left.splice(left.indexOf(next), 1)
    times.set(next.kind, (times.get(next.kind) ?? 0) + 1)
    chosen.push(moment)
  }
  if (chosen.length < 2) return []
  return [{ at: marks[0].at, kind: 'start', text: 'How it began' }, ...chosen.sort((a, b) => a.at - b.at), { at: marks.at(-1)!.at, kind: 'end', text: 'And here we are' }]
}

/** The changes of a stretch of time in as many bars as there is room for: how many, and whether something went down. */
export function barsOf(marks: Mark[], from: number, to: number, count: number): { n: number; bad: boolean }[] {
  const bars = Array.from({ length: count }, () => ({ n: 0, bad: false })), span = Math.max(1, to - from)
  for (const m of marks) {
    if (!m.changes || m.at < from || m.at > to) continue
    const bar = bars[Math.min(count - 1, Math.floor(((m.at - from) / span) * count))]
    bar.n += m.changes.length
    bar.bad ||= !!m.bad
  }
  return bars
}
