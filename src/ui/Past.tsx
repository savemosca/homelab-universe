import { useCallback, useEffect, useMemo, useState } from 'react'
import { plural } from '../../shared/rules/format.ts'
import { useStore } from '../core/store.ts'

const hour = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
const DAY = 864e5
const day = (at: number) => {
  const that = new Date(at).toDateString()
  return that === new Date().toDateString() ? 'today' : that === new Date(Date.now() - DAY).toDateString() ? 'yesterday' : new Date(at).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
}
const RANGES = [[1, '24 h'], [7, '7 days'], [30, '30 days']] as const
/** While playing, quiet stretches go by a quarter of an hour at a time. */
const STRIDE = 14 * 60000

/** The past under one finger. */
export function PastBar() {
  const { marks: kept, index: chosen, busy, failed } = useStore((s) => s.past)!, { lookAt: show, toPresent } = useStore.getState()
  const last = kept.at(-1)!.at, wide = (days: number) => kept.findIndex((m) => last - m.at <= days * DAY)
  // Opened on a moment further back, it shows enough to hold it.
  const [days, setDays] = useState<number>(() => RANGES.find(([d]) => last - kept[chosen].at <= d * DAY)?.[0] ?? 30)
  const skip = wide(days), marks = useMemo(() => kept.slice(skip), [kept, skip]), index = Math.max(0, chosen - skip), lookAt = useCallback((i: number) => show(i + skip), [show, skip])
  const ranges = RANGES.filter(([d], i) => !i || last - kept[0].at > RANGES[i - 1][0] * DAY * 1.05 || d === days)
  const [playing, setPlaying] = useState(false), here = marks[index], first = marks[0].at, span = Math.max(1, last - first)
  useEffect(() => {
    if (!playing || busy) return
    if (index >= marks.length - 1) return setPlaying(false)
    const next = marks.findIndex((m, i) => i > index && (m.changes || m.at - here.at >= STRIDE * days))
    const t = setTimeout(() => lookAt(next < 0 ? marks.length - 1 : next), here.changes ? 2600 : 900)
    return () => clearTimeout(t)
  }, [playing, busy, index, marks, here, lookAt, days])
  return (
    <section className="past" aria-label="The past">
      <button className="play" aria-label={playing ? 'Pause' : 'Play'} onClick={() => { if (!playing && index >= marks.length - 1) lookAt(0); setPlaying(!playing) }}>
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d={playing ? 'M5.500 3v10M10.500 3v10' : 'M5 3l7 5-7 5z'} fill="none" stroke="currentColor" strokeWidth="1.7" /></svg>
      </button>
      <div className="when"><b>{hour(here.at)}</b><small>{day(here.at)}</small></div>
      <div className="line">
        <p role="status" data-bad={here.bad}>{failed ? 'This reading could not be loaded.' : here.changes?.join(', ') ?? (here.down ? `${plural(here.down, 'thing')} down` : 'Nothing changed')}</p>
        <div className="track" style={{ ['--at' as string]: `${((here.at - first) / span) * 100}%` }}>
          {marks.map((m) => m.changes && <i key={m.at} data-bad={m.bad} style={{ left: `${((m.at - first) / span) * 100}%` }} />)}
          <input type="range" data-drawn min={0} max={marks.length - 1} value={index} aria-label="Time" aria-valuetext={`${hour(here.at)} ${day(here.at)}`}
            onChange={(e) => { setPlaying(false); lookAt(Number(e.target.value)) }}
            onPointerDown={(e) => {
              // The keys go from one reading to the next. The pointer goes by time, as readings are not evenly spaced.
              const box = e.currentTarget.getBoundingClientRect(), el = e.currentTarget
              const to = (x: number) => { const at = first + span * Math.min(1, Math.max(0, (x - box.left) / box.width)); lookAt(marks.reduce((best, m, i) => (Math.abs(m.at - at) < Math.abs(marks[best].at - at) ? i : best), 0)) }
              e.preventDefault(); el.focus(); /* The ray of a headset has nothing to capture, see scene/mirror.ts. */ if (e.isTrusted) el.setPointerCapture(e.pointerId); setPlaying(false); to(e.clientX)
              const move = (m: PointerEvent) => to(m.clientX), end = () => { el.removeEventListener('pointermove', move); el.removeEventListener('lostpointercapture', end) }
              el.addEventListener('pointermove', move); el.addEventListener('lostpointercapture', end)
            }} />
        </div>
        <div className="ends"><small>{hour(first)} {day(first)}</small>{ranges.length > 1 && <span role="radiogroup" aria-label="How far back">{ranges.map(([d, name]) => <button key={d} role="radio" aria-checked={d === days} onClick={() => { const from = wide(d); setDays(d); if (chosen < from) show(from) }}>{name}</button>)}</span>}<small>now</small></div>
      </div>
      <button className="now" onClick={toPresent} title="Esc">Back to now</button>
    </section>
  )
}
