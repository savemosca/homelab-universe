import { useEffect, useMemo, useState } from 'react'
import type { Mark } from '../../shared/changes.ts'
import { ago, plural } from '../../shared/rules/format.ts'
import { useStore } from '../core/store.ts'
import { todosOf } from '../../shared/rules/todo.ts'
import { AskHere } from './Ask.tsx'
import { Reveal } from './Reveal.tsx'

const FIRST = 3
/** Everything that asks for something, in one list. An open item shows on the map what it is about. */
export function TodoList() {
  const universe = useStore((s) => s.universe)!, bodies = useStore((s) => s.bodies), { set, visit } = useStore.getState()
  const todos = useMemo(() => todosOf(universe), [universe]), [open, setOpen] = useState<string>(), [all, setAll] = useState(false)
  const chosen = todos.find((t) => t.id === open), ids = chosen?.ids.join('\n')
  useEffect(() => {
    if (ids === undefined) return
    const filter = ids ? { ids: ids.split('\n') } : undefined
    set({ filter })
    return () => { if (useStore.getState().filter === filter) set({ filter: undefined }) }
  }, [ids, set])
  if (!todos.length) return <p>Nothing to do: everything monitored is healthy.</p>
  return (
    <section className="todos" aria-label="To do">
      <header><h2>To do <small>{todos.length}</small></h2>{todos.length > FIRST && <button className="link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : 'Show all'}</button>}</header>
      <ul>{todos.map((t, i) => (
        <li key={t.id} data-grade={t.grade}><Reveal open={all || i < FIRST || t.id === open}>
          <button aria-expanded={t.id === open} onClick={() => setOpen(t.id === open ? undefined : t.id)}><i aria-hidden="true" /><span className="grow">{t.title}</span><small>{{ now: 'now', soon: 'soon', later: 'when you can' }[t.grade]}</small></button>
          <Reveal open={t.id === open}><div className="detail">
            <p>{t.why}</p><p><b>{t.how}</b></p>
            <AskHere question={`${t.title}: what does it mean, and how do I fix it?`}>Ask how</AskHere>
            {t.ids.length > 0 && <div className="related">{t.ids.slice(0, 8).map((id) => bodies.get(id) && <button key={id} className="place" onClick={() => visit(id)}><i className="dot" data-status={bodies.get(id)!.status} />{bodies.get(id)!.name}</button>)}{t.ids.length > 8 && <small className="more">and {t.ids.length - 8} more, lit on the map</small>}</div>}
          </div></Reveal>
        </Reveal></li>
      ))}</ul>
    </section>
  )
}

/** When this browser was last here. Read once, before this visit counts. */
const before = Number(localStorage.getItem('seen') ?? 0)
const seen = () => { if (!document.hidden && useStore.getState().phase === 'explore') localStorage.setItem('seen', String(Date.now())) }
let closed = false
/** What happened while nobody watched. After an hour away, and only if something did. */
export function SinceVisit() {
  const [marks, setMarks] = useState<Mark[]>([]), [gone, setGone] = useState(closed), past = useStore((s) => !!s.past)
  useEffect(() => {
    seen()
    const each = setInterval(seen, 30000)
    if (!closed && before && Date.now() - before > 36e5) void fetch('/api/history', { cache: 'no-store' }).then((r) => (r.ok ? r.json() as Promise<Mark[]> : []), () => []).then((all) => setMarks(all.filter((m) => m.at > before && m.changes)))
    return () => clearInterval(each)
  }, [])
  if (gone || past || !marks.length) return null
  // What went down first, then the latest.
  const lines = marks.flatMap((m) => m.changes!.map((text) => ({ text, at: m.at, bad: / went (down|out)$/.test(text) }))).sort((a, b) => Number(b.bad) - Number(a.bad) || b.at - a.at)
  return (
    <section className="since" aria-label="Since your last visit">
      <h2>{plural(lines.length, 'change')} since your last visit</h2>
      <ul>{lines.slice(0, 4).map((l, i) => <li key={i} data-bad={l.bad}><span>{l.text}</span><small>{ago(new Date(l.at).toISOString())}</small></li>)}</ul>
      <div><button className="link" onClick={() => void useStore.getState().lookBack(marks[0].at)}>See it happen</button><button className="link" onClick={() => { closed = true; setGone(true) }}>Dismiss</button></div>
    </section>
  )
}
