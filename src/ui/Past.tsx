import { useCallback, useEffect, useMemo, useState, type PointerEvent as Pointer } from 'react'
import { plural } from '../../shared/rules/format.ts'
import { barsOf } from '../../shared/rules/story.ts'
import { useStore } from '../core/store.ts'
import { Path } from './bits.tsx'

const DAY = 864e5, HOUR = 36e5
/** Made once: a browser takes far longer to make one than to use it. */
const clockFace = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const hour = (at: number) => clockFace.format(at)
const date = (at: number, form: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(at).toLocaleDateString('en-GB', form)
export const day = (at: number) => {
  const that = new Date(at).toDateString()
  return that === new Date().toDateString() ? 'Today' : that === new Date(Date.now() - DAY).toDateString() ? 'Yesterday' : date(at)
}
const RANGES = [[1, '24 h'], [7, '7 days'], [30, '30 days']] as const
/** While playing, quiet stretches go by a quarter of an hour at a time. */
const STRIDE = 14 * 60000
const BARS = 72
/** However much has happened, it plays in about a minute: beyond this many changes only the fullest of each stretch are shown. */
const SCENES = 28

/** Round moments along the line, at most five: hours for a day, days for more. */
function ticksOf(first: number, last: number, days: number) {
  const step = days === 1 ? 6 * HOUR : days === 7 ? DAY : 7 * DAY, start = new Date(first)
  start.setHours(days === 1 ? Math.ceil((start.getHours() + 1) / 6) * 6 : 24, 0, 0, 0)
  const out: { at: number; text: string }[] = []
  for (let at = start.getTime(); at < last; at += step) out.push({ at, text: days === 1 ? hour(at) : date(at, days === 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' }) })
  return out
}

/** The past under one finger. */
export function PastBar() {
  const { marks: kept, index: chosen, busy, failed } = useStore((s) => s.past)!, { lookAt: show, toPresent, startTour } = useStore.getState()
  const last = kept.at(-1)!.at, wide = (days: number) => kept.findIndex((m) => last - m.at <= days * DAY)
  // Opened on a moment further back, it shows enough to hold it.
  const [days, setDays] = useState<number>(() => RANGES.find(([d]) => last - kept[chosen].at <= d * DAY)?.[0] ?? 30)
  const skip = wide(days), marks = useMemo(() => kept.slice(skip), [kept, skip]), index = Math.max(0, chosen - skip), lookAt = useCallback((i: number) => show(i + skip), [show, skip])
  const ranges = RANGES.filter(([d], i) => !i || last - kept[0].at > RANGES[i - 1][0] * DAY * 1.05 || d === days)
  const [playing, setPlaying] = useState(false), here = marks[index], first = marks[0].at, span = Math.max(1, last - first), part = (at: number) => ((at - first) / span) * 100
  const bars = useMemo(() => barsOf(marks, first, last, BARS), [marks, first, last]), most = Math.max(1, ...bars.map((b) => b.n)), ticks = useMemo(() => ticksOf(first, last, days), [first, last, days])
  const later = marks.findIndex((m, i) => i > index && m.changes), earlier = marks.findLastIndex((m, i) => i < index && !!m.changes)
  const [over, setOver] = useState<number>()
  const nearest = (at: number) => marks.reduce((best, m, i) => (Math.abs(m.at - at) < Math.abs(marks[best].at - at) ? i : best), 0)
  useEffect(() => {
    if (!playing || busy) return
    if (index >= marks.length - 1) return setPlaying(false)
    const crowd = marks.filter((m) => m.changes).length > SCENES
    let next = marks.findIndex((m, i) => i > index && (m.changes || m.at - here.at >= STRIDE * days))
    if (crowd) {
      const until = here.at + span / SCENES
      next = marks.findIndex((m, i) => i > index && m.at >= until)
      for (let i = index + 1; i < marks.length && marks[i].at < until; i++) if (marks[i].changes && (next < 0 || !marks[next].changes || Number(!!marks[i].bad) * 9 + marks[i].changes!.length > Number(!!marks[next].bad) * 9 + marks[next].changes!.length)) next = i
    }
    const t = setTimeout(() => lookAt(next < 0 ? marks.length - 1 : next), here.changes ? (crowd ? 1900 : 2600) : 900)
    return () => clearTimeout(t)
  }, [playing, busy, index, marks, here, lookAt, days, span])
  const at = (e: { clientX: number }, box: DOMRect) => first + span * Math.min(1, Math.max(0, (e.clientX - box.left) / box.width))
  const grab = (e: Pointer<HTMLInputElement>) => {
    // The keys go from one reading to the next. The pointer goes by time, as readings are not evenly spaced.
    const el = e.currentTarget, box = el.getBoundingClientRect(), to = (x: { clientX: number }) => lookAt(nearest(at(x, box)))
    e.preventDefault(); el.focus()
    // The ray of a headset has nothing to capture, see scene/mirror.ts.
    if (e.isTrusted) el.setPointerCapture(e.pointerId)
    setPlaying(false); to(e)
    const end = () => { el.removeEventListener('pointermove', to); el.removeEventListener('lostpointercapture', end) }
    el.addEventListener('pointermove', to); el.addEventListener('lostpointercapture', end)
  }
  const pointed = over === undefined ? undefined : marks[nearest(over)]
  const go = (i: number) => { setPlaying(false); lookAt(i) }
  return (
    <section className="past" aria-label="Timeline">
      <div className="when"><b>{day(here.at)}, {hour(here.at)}</b><p role="status" data-bad={here.bad}>{failed ? 'This reading could not be loaded.' : here.changes?.join(', ') ?? (here.down ? `${plural(here.down, 'thing')} down` : 'Nothing changed')}</p></div>
      <div className="choices">
        {ranges.length > 1 && <span role="radiogroup" aria-label="How far back">{ranges.map(([d, name]) => <button key={d} role="radio" aria-checked={d === days} onClick={() => { const from = wide(d); setDays(d); if (chosen < from) show(from) }}>{name}</button>)}</span>}
        <button className="tell" title="The best moments of the last month, as a tour" onClick={() => startTour('story')}>Tell the story</button>
        <button className="now" onClick={toPresent} title="Esc">Back to now</button>
      </div>
      <div className="leap">
        <button aria-label="Previous change" title="Previous change" disabled={earlier < 0} onClick={() => go(earlier)}><Path d="M12 3.500L6 8l6 4.500zM3.500 3.500v9" /></button>
        <button className="play" aria-label={playing ? 'Pause' : 'Play'} onClick={() => { if (!playing && index >= marks.length - 1) lookAt(0); setPlaying(!playing) }}><Path d={playing ? 'M5.500 3v10M10.500 3v10' : 'M5 3l7 5-7 5z'} /></button>
        <button aria-label="Next change" title="Next change" disabled={later < 0} onClick={() => go(later)}><Path d="M4 3.500L10 8l-6 4.500zM12.500 3.500v9" /></button>
      </div>
      <div className="line">
        <div className="track" style={{ ['--at' as string]: `${part(here.at)}%` }}>
          <div className="bars" aria-hidden="true">{bars.map((b, i) => <i key={i} data-bad={b.bad} data-gone={(i + 0.5) / BARS * 100 > part(here.at)} style={{ height: b.n ? `${30 + 70 * Math.sqrt(b.n / most)}%` : undefined }} />)}</div>
          <input type="range" data-drawn min={0} max={marks.length - 1} value={index} aria-label="Time" aria-valuetext={`${hour(here.at)} ${day(here.at)}`}
            onChange={(e) => go(Number(e.target.value))} onPointerDown={grab}
            onPointerMove={(e) => { if (e.pointerType === 'mouse') setOver(at(e, e.currentTarget.getBoundingClientRect())) }} onPointerLeave={() => setOver(undefined)} />
          {pointed && <output style={{ left: `${Math.min(88, Math.max(12, part(pointed.at)))}%` }}>{day(pointed.at)}, {hour(pointed.at)}{pointed.changes && <small>{pointed.changes.slice(0, 2).join(', ')}{pointed.changes.length > 2 && ` and ${pointed.changes.length - 2} more`}</small>}</output>}
        </div>
        <div className="ticks" aria-hidden="true">{ticks.map((t) => part(t.at) < 93 && <small key={t.at} data-late={part(t.at) > 80 || undefined} style={{ left: `${part(t.at)}%` }}>{t.text}</small>)}<small className="last">Now</small></div>
      </div>
    </section>
  )
}
