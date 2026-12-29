import { useEffect, useState } from 'react'
import type { Board } from '../../shared/rules/arrange.ts'
import { ago } from '../../shared/rules/format.ts'
import type { Body } from '../../shared/universe.ts'
import { useAsk } from '../core/ask.ts'
import { putOn, takeOff, useHeadset, type Wear } from '../core/headset.ts'
import { useStore } from '../core/store.ts'
import { Beacon } from './Ask.tsx'
import { asScreen } from './Door.tsx'
import { day } from './Past.tsx'
import { Path } from './bits.tsx'

/** Opened from the home screen of a tablet there are no bars to get rid of. */
export const alone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true

/** The way to the past: beside the tour, and on a phone at the top of the panel. A screen on a wall sees only the present. */
export function Timeline({ className }: { className: string }) {
  const past = useStore((s) => !!s.past), [empty, setEmpty] = useState(false), { lookBack, toPresent } = useStore.getState()
  useEffect(() => { if (!empty) return; const t = setTimeout(() => setEmpty(false), 4000); return () => clearTimeout(t) }, [empty])
  if (asScreen()) return null
  return <button className={className} aria-label="Timeline" aria-pressed={past} title="Timeline (P)" onClick={() => { if (past) toPresent(); else void lookBack().then((ok) => setEmpty(!ok)) }}><Path d="M8 4.500V8l2.500 1.500M2.500 8a5.500 5.500 0 1 0 1.700-4M2 2v3h3" /><span className="wide">{empty ? 'Nothing kept yet' : 'Timeline'}</span></button>
}

export const toggleFull = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})

/** Not on iPhones, which allow it for films only. */
function FullScreen() {
  const [on, setOn] = useState(!!document.fullscreenElement)
  useEffect(() => {
    const look = () => setOn(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', look)
    return () => document.removeEventListener('fullscreenchange', look)
  }, [])
  if (!document.fullscreenEnabled || alone) return null
  return <button className="chip" onClick={toggleFull} aria-label="Full screen" aria-pressed={on} title="Full screen (F)"><svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d={on ? 'M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4' : 'M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4'} fill="none" stroke="currentColor" strokeWidth="1.7" /></svg></button>
}

/** Only where a headset, or a phone that can, is there to answer. */
function Headsets() {
  const { able, on } = useHeadset(), [failed, setFailed] = useState(false)
  const chip = (wear: Wear, name: string, title: string) => able[wear] && (!on || on === wear) && (
    <button className="chip" aria-pressed={on === wear} title={failed ? 'The headset did not start' : title} onClick={() => { if (on) takeOff(); else void putOn(wear).then((ok) => setFailed(!ok)) }}>{on ? `Leave ${name}` : name}</button>
  )
  return <>{chip('vr', 'VR', 'In a headset')}{chip('ar', 'AR', 'In your own room, with a headset or a phone')}</>
}

export function TopBar({ board, body }: { board?: Board; body?: Body }) {
  const { title, mode, sources, generatedAt, assistant: asks } = useStore((s) => s.universe)!, asking = useAsk((s) => s.open)
  const host = useStore((s) => s.view.host)
  const connection = useStore((s) => s.connection)
  const past = useStore((s) => s.past)
  const music = useStore((s) => s.music)
  const { travel, set, toPresent } = useStore.getState()
  const broken = sources.filter((s) => !s.ok)
  const atHost = useStore((s) => !!host && s.focus.boardId === host.id)
  return (
    <header className="top">
      <nav className="path" aria-label="Where you are">
        <button onClick={() => (past && !board && !atHost ? toPresent() : travel({}))} aria-current={!board && !atHost}><b>{title}</b>{mode === 'demo' && <em>demo</em>}</button>
        {past && <span className="then">{day(past.marks[past.index].at)}</span>}
        {/* On a phone this is the arrow back, and goes where the one in the panel goes. */}
        {host && (atHost || board?.inside) && <button onClick={() => travel(matchMedia('(max-width: 759px) and (orientation: portrait)').matches ? {} : { boardId: host.id })} aria-current={atHost}>{host.name}</button>}
        {board && <button onClick={() => travel({ boardId: board.id })} aria-current={!body}>{board.name}</button>}
        {body && <span aria-current="true">{body.name}</span>}
      </nav>
      <div className="tools">
        {(connection === 'lost' || broken.length > 0) && (
          <span className="chip warn" title={broken.map((s) => `${s.name}: ${s.message ?? 'not available'}`).join('\n')}>
            {connection === 'lost' ? `Offline, data from ${ago(generatedAt)}` : broken[0].id === 'vsphere' ? `vSphere ${broken[0].message}` : `${broken[0].name} not answering`}
          </span>
        )}
        <button className="chip" onClick={() => set({ music: !music })} aria-label="Music" aria-pressed={music}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d={music ? 'M2 6h3l4-3.500v11L5 10H2zM11 5.500a3.500 3.500 0 0 1 0 5M12.800 3.500a6.300 6.300 0 0 1 0 9' : 'M2 6h3l4-3.500v11L5 10H2zM11.500 6l4 4M15.500 6l-4 4'} fill="none" stroke="currentColor" strokeWidth="1.5" /></svg></button>
        {asks && <button className="chip" onClick={() => useAsk.getState().show(!asking)} aria-label="Ask" aria-pressed={asking} title="Ask (A)"><Beacon /><span className="wide">Ask</span></button>}
        <button className="chip" onClick={() => set({ panel: 'search' })} aria-label="Search"><svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M11 11l4 4M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10z" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg><span className="wide">Search</span></button>
        <button className="chip roomy" onClick={() => set({ panel: 'tour' })} aria-label="Tour" title="Tour (T)"><Path d="M4 2.500l9 5.500-9 5.500z" /><span className="wide">Tour</span></button>
        <Timeline className="chip roomy" />
        <button className="chip" onClick={() => set({ panel: 'legend' })} aria-label="Legend"><svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M1.500 3.500h2M1.500 8h2M1.500 12.500h2M6.500 3.500h8M6.500 8h8M6.500 12.500h8" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg><span className="wide">Legend</span></button>
        <button className="chip" onClick={() => set({ panel: 'settings' })} aria-label="Settings" title="Settings (,)"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M1.500 4.500h6M11.500 4.500h3M1.500 11.500h3M8.500 11.500h6M9.500 2.500a2 2 0 1 0 .01 0zM6.500 9.500a2 2 0 1 0 .01 0z" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg><span className="wide">Settings</span></button>
        <Headsets />
        <FullScreen />
      </div>
    </header>
  )
}
