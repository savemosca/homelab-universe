import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Desk } from '../../shared/theme.ts'
import type { Body, Universe } from '../../shared/universe.ts'
import { busy, machineInFocus, useAsk, type Exchange } from '../core/ask.ts'
import { needsAttention, plural } from '../../shared/rules/format.ts'
import { finder, mentions, type Finder } from '../../shared/rules/names.ts'
import { canRecord, heard, hush, listen, readOut, soundsLike, useSpeech } from '../core/speech.ts'
import { useHeadset } from '../core/headset.ts'
import { useStore } from '../core/store.ts'
import { todosOf } from '../../shared/rules/todo.ts'
import { themeById } from '../themes/index.ts'
import { Said } from './Said.tsx'
import './ask.css'

/** For a theme that names nobody. */
const plain: Desk = { name: 'Assistant', greeting: 'I can see the whole homelab. What do you want to know?', from: 'From', aim: 'About', asking: 'Asking', reading: 'Reading', thinking: 'Thinking' }
export const useDesk = () => themeById(useStore((s) => s.themeId)).desk ?? plain

/** The instrument of whoever answers. It hurries while an answer is on its way. */
export function Beacon({ working }: { working?: boolean }) {
  const { Badge } = themeById(useStore((s) => s.themeId))
  return <svg className="beacon" data-working={working} viewBox="0 0 32 32" aria-hidden="true">{Badge ? <Badge /> : <circle cx="16" cy="16" r="9" fill="currentColor" />}</svg>
}

/** Opens the talk from where the reader is. With a question, it is asked at once. */
export function AskHere({ question, bodyId, children }: { question?: string; bodyId?: string; children: string }) {
  const on = useStore((s) => !!s.universe?.assistant && !s.past)
  if (!on) return null
  return <button className={question ? 'link' : 'button ghost'} onClick={() => { const { show, ask } = useAsk.getState(); show(true); if (question) void ask(question, false, bodyId) }}>{children}</button>
}

/** Questions worth asking right now, about what is on screen. */
function ideas(universe: Universe, body?: Body, simulated?: Body): string[] {
  if (simulated) return [`What do I lose while ${simulated.name} is off?`, `How do I stop ${simulated.name} without harm?`, `How would I make a stop of ${simulated.name} hurt less?`]
  if (body) return [
    needsAttention(body) ? `Why is ${body.name} ${body.status}, and what do I do?` : `How is ${body.name} doing?`,
    `What happens if ${body.name} stops?`,
    body.kind === 'node' ? `What runs on ${body.name}?` : body.risk?.critical || body.risk?.exploited ? `How dangerous are the holes in ${body.name}?` : body.volumes.length ? `Is the data of ${body.name} safe?` : `What does ${body.name} need to work?`,
  ]
  const todos = todosOf(universe), has = (id: string) => todos.some((t) => t.id.startsWith(id))
  return ['What should I do first today, and why?', has('disk') || has('store') ? 'Which disk fills up first?' : 'Where is memory being wasted?', has('attacked') || has('critical') ? 'What weak spot can be reached from the internet?' : 'What is open to the internet?', has('backups') || has('volumes') ? 'What would I lose if a disk broke?' : 'Which machine matters most?'].slice(0, 4)
}

function Seconds({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  return Math.max(0, Math.round((now - since) / 1000))
}

/** What is going on while there is no word yet: a small computer takes its time, and silence looks like a fault. */
function Progress({ e }: { e: Exchange }) {
  const [late, setLate] = useState(false), desk = useDesk(), { Wait } = themeById(useStore((s) => s.themeId))
  useEffect(() => { const t = setTimeout(() => setLate(true), Math.max(0, e.since + 25000 - Date.now())); return () => clearTimeout(t) }, [e.since])
  return (
    <div className="progress">
      <span>{e.ahead ? `${plural(e.ahead, 'question')} before yours` : e.state === 'thinking' ? desk.thinking : e.about.length || e.read.length ? desk.reading : desk.asking}, <Seconds since={e.since} /> s</span>
      {Wait && <Wait way={e.state === 'thinking' ? 'round' : e.about.length || e.read.length ? 'in' : 'out'} />}
      {late && <small>{e.deep ? 'Thinking takes a minute or two.' : 'The model may be busy with something else. It answers one question at a time.'}</small>}
    </div>
  )
}

function Reply({ e, find, last, deep, locked }: { e: Exchange; find: Finder; last: boolean; deep: boolean; locked: boolean }) {
  const [copied, setCopied] = useState(false), { again, stop } = useAsk.getState(), desk = useDesk(), going = busy(e)
  const speaks = useStore((s) => !!s.universe?.assistant?.speak), reading = useSpeech((s) => s.reading === e.id)
  const copy = () => void navigator.clipboard.writeText(e.answer).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }, () => {})
  return (
    <article className="exchange" data-state={e.state}>
      <h3>{e.question}</h3>
      {e.read.length > 0 && <p className="looked">{desk.from} {e.read.join(' · ')}</p>}
      {/* Read out once, when it is whole: not word by word. */}
      <div className="answer" aria-busy={going} aria-live={last && !reading ? 'polite' : 'off'}><Said text={e.answer} find={find} />{e.state === 'writing' && <i className="pen" aria-hidden="true" />}</div>
      {(e.state === 'waiting' || e.state === 'thinking') && <Progress e={e} />}
      {e.state === 'failed' && <p className="trouble" role="alert">{e.trouble}</p>}
      {e.state === 'stopped' && <p className="looked">Stopped.</p>}
      {e.state === 'done' && e.unsure && <p className="looked">{e.unsure.some(Boolean) ? `Not a number of the map, so better checked: ${e.unsure.join(', ')}` : 'The map has nothing to check this against.'}</p>}
      {e.cut && <p className="looked">The answer was longer than there is room for.</p>}
      <div className="after">
        {going ? <button className="link" onClick={stop}>Stop</button> : <>
          {(e.state === 'failed' || e.state === 'stopped') && <button className="link" disabled={locked} onClick={() => again(e.id, e.deep)}>Try again</button>}
          {deep && !e.deep && e.state === 'done' && last && <button className="link" disabled={locked} onClick={() => again(e.id, true)} title="Slower: the model thinks first">Think it over</button>}
          {reading ? <button className="link" onClick={hush}>Stop reading</button> : speaks && e.answer && <button className="link" disabled={locked} onClick={() => readOut(e.id, e.answer)}>Read aloud</button>}
          {e.answer && navigator.clipboard && <button className="link" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>}
        </>}
      </div>
    </article>
  )
}

export function Ask() {
  const universe = useStore((s) => s.universe)!, bodies = useStore((s) => s.bodies), focus = useStore((s) => s.focus), simulated = useStore((s) => s.impact?.source)
  const { list, draft } = useAsk(), { ask, show, clear } = useAsk.getState()
  const input = useRef<HTMLTextAreaElement>(null), talk = useRef<HTMLDivElement>(null), follow = useRef(true)
  const last = list.at(-1), going = busy(last), desk = useDesk(), theme = useStore((s) => s.themeId)
  const about = bodies.get(focus.bodyId ?? simulated?.id ?? machineInFocus() ?? '')
  // The reading is new every few seconds, the names are not.
  const names = useMemo(() => [...bodies.values()].map((b) => b.name).join('\n'), [bodies])
  const find = useMemo(() => finder(useStore.getState().bodies.values()), [names]) // eslint-disable-line react-hooks/exhaustive-deps
  const tips = useMemo(() => ideas(universe, about, about?.id === simulated?.id ? simulated : undefined), [universe, about, simulated])

  // On a touch screen the keyboard would cover the ideas.
  useEffect(() => { if (matchMedia('(hover: hover)').matches && !useHeadset.getState().on) input.current?.focus() }, [])
  // The keyboard of a phone lies over the page: the panel stands on top of it.
  useEffect(() => {
    const v = visualViewport, root = document.documentElement
    if (!v) return
    const fit = () => { root.style.setProperty('--keys', `${Math.max(0, Math.round(innerHeight - v.height - v.offsetTop))}px`); root.style.setProperty('--seen', `${Math.round(v.height)}px`) }
    fit()
    v.addEventListener('resize', fit); v.addEventListener('scroll', fit)
    return () => { v.removeEventListener('resize', fit); v.removeEventListener('scroll', fit); root.style.removeProperty('--keys'); root.style.removeProperty('--seen') }
  }, [])
  useLayoutEffect(() => { const el = input.current; if (el) { el.style.height = '0'; el.style.height = `${Math.min(140, el.scrollHeight)}px` } }, [draft])
  // Follows the answer, but not so far that its question leaves: then it is up to the reader.
  useLayoutEffect(() => {
    const el = talk.current, newest = el?.querySelector<HTMLElement>('.exchange:last-of-type')
    if (el && follow.current) el.scrollTop = newest ? newest.offsetTop - el.offsetTop : 0
  }, [list])

  // While it works, what is being looked up lights up on the map; then what the answer speaks of, until something else is asked, chosen or closed.
  const lit = !last || last.acted ? '' : last.state === 'done' ? mentions(last.answer, find).join('\n') : going ? last.about.join('\n') : ''
  useEffect(() => {
    const { set, filter: before } = useStore.getState()
    if (!lit || before) return
    const filter = { ids: lit.split('\n') }
    set({ filter })
    return () => { if (useStore.getState().filter === filter) set({ filter: undefined }) }
  }, [lit, last?.id])

  const send = (text: string) => { follow.current = true; void ask(text) }
  useEffect(() => soundsLike(themeById(theme).sound), [theme])
  const { ear, trouble } = useSpeech(), mic = !!universe.assistant?.listen && canRecord()
  const speak = () => { if (ear === 'on') heard(); else if (ear === 'off') void listen((words) => { follow.current = true; void ask(words, false, undefined, true) }) }
  return (
    <section className="ask" data-desk={theme} aria-label="Ask about the homelab">
      <header>
        <Beacon working={going} /><h2>{desk.name}</h2>
        {list.length > 0 && <button className="link" onClick={() => { clear(); input.current?.focus() }} title="Forget this conversation">Clear</button>}
        <button className="close" onClick={() => show(false)} aria-label="Close"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg></button>
      </header>
      <div className="talk" ref={talk} onWheel={() => { follow.current = false }} onTouchMove={() => { follow.current = false }}>
        {!list.length && <p className="greeting">{desk.greeting}</p>}
        {list.map((e) => <Reply key={e.id} e={e} find={find} last={e === last} deep={!!universe.assistant?.deep} locked={going} />)}
        {!going && <div className="ideas">{tips.filter((t) => !list.some((e) => e.question === t)).slice(0, list.length ? 2 : 4).map((t) => <button key={t} onClick={() => send(t)}>{t}</button>)}</div>}
      </div>
      {trouble && <p className="trouble" role="alert">{trouble}</p>}
      <form onSubmit={(e) => { e.preventDefault(); send(draft) }}>
        {about && <small className="aim">{desk.aim} {about.name}</small>}
        <textarea
          ref={input} rows={1} value={draft} maxLength={600} enterKeyHint="send" aria-label="Your question" placeholder={ear === 'on' ? 'Listening' : ear === 'reading' ? 'Writing down what you said' : about ? 'About this, or anything else' : 'Ask in any language'}
          onChange={(e) => useAsk.setState({ draft: e.target.value })}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!going) send(draft) } }}
        />
        {mic && <button type="button" className="button mic" data-ear={ear} disabled={going || ear === 'opening' || ear === 'reading'} onClick={speak} aria-pressed={ear === 'on'} aria-label={ear === 'on' ? 'Done speaking' : 'Ask by voice'} title={ear === 'on' ? 'Done speaking' : 'Ask by voice'}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">{ear === 'on' ? <rect x="4" y="4" width="8" height="8" rx="1" fill="currentColor" /> : <path d="M8 1.500a2 2 0 0 1 2 2v4a2 2 0 0 1-4 0v-4a2 2 0 0 1 2-2zM3.500 7.500a4.500 4.500 0 0 0 9 0M8 12v2.500" fill="none" stroke="currentColor" strokeWidth="1.6" />}</svg></button>}
        <button className="button" disabled={going || !draft.trim()} aria-label="Send"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13.500V3M3.500 7.500L8 3l4.500 4.500" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg></button>
      </form>
      <p className="fine">It can be wrong. It moves the map, and changes nothing in the homelab.</p>
    </section>
  )
}
