import { create } from 'zustand'
import type { Part } from '../../shared/ask.ts'
import { perform } from './act.ts'
import { deaf, hush, reader } from './speech.ts'
import { reducedMotion, useStore } from './store.ts'

/** One question and what came of it. */
export interface Exchange {
  id: number
  question: string
  /** What was on screen when it was asked. */
  bodyId?: string
  answer: string
  state: 'waiting' | 'thinking' | 'writing' | 'done' | 'stopped' | 'failed'
  deep: boolean
  ahead?: number
  about: string[]
  read: string[]
  /** It moved the map: what it is about is in view, and nothing need light up. */
  acted?: boolean
  /** When it was asked, and when the first word came. */
  since: number
  trouble?: string
  cut?: boolean
  /** Numbers that are in none of the facts. */
  unsure?: string[]
}
interface Asking {
  open: boolean
  list: Exchange[]
  draft: string
  show(open: boolean): void
  /** `aloud`: the answer is also read out. */
  ask(question: string, deep?: boolean, bodyId?: string, aloud?: boolean): Promise<void>
  /** The same question once more, in the place of its answer. */
  again(id: number, deep: boolean): void
  stop(): void
  clear(): void
}
const KEPT = 12
/** What was said lasts as long as the tab. An answer that was on its way is not. */
function remembered(): Exchange[] {
  try { return (JSON.parse(sessionStorage.getItem('asked') ?? '[]') as Exchange[]).map((e) => (busy(e) ? { ...e, state: e.answer ? 'stopped' : 'failed', trouble: 'The page was closed before the answer came.' } : e)) } catch { return [] }
}
export const busy = (e?: Exchange) => !!e && (e.state === 'waiting' || e.state === 'thinking' || e.state === 'writing')

let line: AbortController | undefined
let count = Date.now()
export const useAsk = create<Asking>((set, get) => ({
  open: false, list: remembered(), draft: '',
  show(open) {
    if (open) { const s = useStore.getState(); if (s.tour) s.endTour(); if (s.past) s.toPresent(); s.set({ panel: undefined, folded: false }) }
    // An answer that starts a tour or goes back in time closes the panel by itself, and has yet to say so.
    if (!open) { const { tour, past } = useStore.getState(); if ((tour || past) && get().list.at(-1)?.acted) deaf(); else hush() }
    set({ open })
  },
  async ask(question, deep = false, bodyId = useStore.getState().focus.bodyId ?? useStore.getState().impact?.source.id ?? machineInFocus(), aloud = false) {
    question = question.trim().slice(0, 600)
    if (!question || busy(get().list.at(-1))) return
    const id = ++count, mine = new AbortController()
    line = mine
    hush()
    const voice = aloud && useStore.getState().universe?.assistant?.speak ? reader(id) : undefined
    const turns = get().list.filter((e) => e.answer && (e.state === 'done' || e.state === 'stopped')).slice(-3).map((e) => ({ question: e.question, answer: e.answer.slice(0, 4000) }))
    set({ draft: '', list: [...get().list, { id, question, bodyId, deep, answer: '', state: 'waiting' as const, about: [], read: [], since: Date.now() }].slice(-KEPT) })
    const change = (part: Partial<Exchange>) => set({ list: get().list.map((e) => (e.id === id ? { ...e, ...part } : e)) })
    // Sentences come whole, when they have been checked. They are written out letter by letter.
    let words = '', shown = 0, drawing = 0, last: Partial<Exchange> | undefined
    const finish = () => { cancelAnimationFrame(drawing); drawing = 0; change({ answer: words, ...last }) }
    const draw = () => {
      drawing = 0
      shown = reducedMotion() ? words.length : Math.min(words.length, shown + Math.max(2, Math.ceil((words.length - shown) / 40)))
      if (last && shown === words.length) return finish()
      if (shown) change({ answer: words.slice(0, shown), state: 'writing' })
      if (shown < words.length) drawing = requestAnimationFrame(draw)
    }
    const write = () => { if (document.hidden && last) finish(); else drawing ||= requestAnimationFrame(draw) }
    try {
      const reply = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: mine.signal, body: JSON.stringify({ question, deep, ...voice && { spoken: true }, bodyId, lens: useStore.getState().lens, simulated: useStore.getState().impact?.source.id, voice: useStore.getState().themeId, turns }) })
      if (!reply.ok || !reply.body) throw new Error()
      const reader = reply.body.pipeThrough(new TextDecoderStream()).getReader()
      let rest = '', ended = false
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        const lines = (rest + value).split('\n')
        rest = lines.pop()!
        for (const l of lines) {
          const p = JSON.parse(l) as Part
          if (p.ahead !== undefined) change({ ahead: p.ahead })
          if (p.about) change({ about: p.about, read: p.read ?? [], ahead: undefined })
          if (p.act) { change({ acted: true }); perform(p.act) }
          if (p.thinking) change({ state: 'thinking' })
          if (p.text) { words += p.text; voice?.add(p.text); write() }
          if (p.cut) change({ cut: true })
          if (p.unsure) change({ unsure: p.unsure })
          if (p.trouble) { ended = true; last = { state: 'failed', trouble: p.trouble }; voice?.stop(); finish() }
          if (p.done) { ended = true; last = { state: 'done' }; voice?.end(); write() }
        }
      }
      if (!ended) throw new Error()
    } catch {
      voice?.stop()
      last = mine.signal.aborted ? { state: 'stopped' } : { state: 'failed', trouble: 'The connection to the map was lost. Try again.' }
      if (mine.signal.aborted) words = words.slice(0, shown)
      finish()
    }
  },
  again(id, deep) {
    const e = get().list.find((x) => x.id === id)
    if (!e || busy(get().list.at(-1))) return
    set({ list: get().list.filter((x) => x.id !== id) })
    void get().ask(e.question, deep, e.bodyId)
  },
  stop: () => line?.abort(),
  clear() { line?.abort(); hush(); set({ list: [] }) },
}))
/** A board without an app in focus stands for its machine. */
export function machineInFocus() {
  const { view, focus } = useStore.getState()
  return focus.boardId === view.host?.id ? view.host?.id : view.boards.find((b) => b.id === focus.boardId)?.machine?.id
}
useAsk.subscribe(({ list }) => { if (!busy(list.at(-1))) try { sessionStorage.setItem('asked', JSON.stringify(list)) } catch { /* Full, or not allowed: then it is not kept. */ } })
