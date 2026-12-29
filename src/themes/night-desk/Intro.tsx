import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import desks from './desk.json'
import { about } from '../../core/about.ts'
import { Boot } from '../../core/boot.ts'
import { attention, plural } from '../../../shared/rules/format.ts'
import { reducedMotion, useStore } from '../../core/store.ts'
import './intro.css'

/** The glass bulges: its lines and reflections end where it does, not at the corners of a box. */
const GLASS = `polygon(${Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * Math.PI * 2, at = (v: number) => (50 + 49.3 * Math.sign(v) * Math.abs(v) ** (2 / 6.5)).toFixed(1); return `${at(Math.cos(a))}% ${at(Math.sin(a))}%` }).join()})`
const COMMAND = 'homelab --map'

/** A dark computer on a desk that somebody has to switch on, as browsers allow no sound before that. Then the terminal reads the real homelab and waits for a press of its button, then the glass becomes the window, or the start of a way in. */
export function DeskIntro({ onDone, Way, call = Way ? 'Enter the universe' : 'Enter the homelab', logo }: { onDone: () => void; Way?: ComponentType<{ onDone: () => void }>; /** What its button says. */ call?: string; /** What it shows while it starts, in a box of 32 by 32. */ logo?: ReactNode }) {
  const universe = useStore((s) => s.universe)
  const connection = useStore((s) => s.connection)
  const [stage, setStage] = useState<'off' | 'desk' | 'type' | 'scan' | 'ready' | 'enter'>('off')
  const [typed, setTyped] = useState(0)
  const [shown, setShown] = useState(0)

  const lines = useMemo(() => {
    if (!universe) return []
    const bodies = universe.systems.flatMap((s) => s.bodies)
    const count = (test: (b: (typeof bodies)[number]) => boolean) => bodies.filter(test).length
    const trouble = count((b) => b.status === 'down' || b.status === 'degraded')
    return [
      ['reading nodes', plural(count((b) => b.kind === 'node'), 'node')],
      ['mapping workloads', plural(count((b) => b.kind === 'app'), 'app')],
      ['counting replicas', plural(bodies.reduce((n, b) => n + b.moons.length, 0), 'pod')],
      ['finding machines', plural(count((b) => b.kind === 'vm'), 'virtual machine')],
      ['tracing networks', plural(count((b) => b.kind === 'network' || b.kind === 'device'), 'network and device', 'networks and devices')],
      ['checking health', trouble ? attention(trouble) : 'all clear'],
      ['placing machines', 'ready'],
    ]
  }, [universe])

  useEffect(() => {
    if (reducedMotion()) return onDone()
    if (stage !== 'desk') return
    const t = setTimeout(() => setStage('type'), 3600)
    return () => clearTimeout(t)
  }, [onDone, stage])
  const boot = useRef<Boot>(undefined), leaving = useRef(false)
  const start = useCallback(() => { boot.current ??= new Boot(); boot.current.power(); setStage('desk') }, [])
  const enter = useCallback(() => { boot.current?.press(); boot.current?.warp(); leaving.current = true; useStore.getState().set({ through: true }); setStage('enter') }, [])
  useEffect(() => () => { boot.current?.end(!leaving.current); boot.current = undefined }, [])
  useEffect(() => { if (stage === 'type' && typed) boot.current?.key() }, [stage, typed])
  useEffect(() => { if (stage === 'scan' && shown && shown <= lines.length) boot.current?.line() }, [stage, shown]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (stage === 'ready') boot.current?.title() }, [stage])
  useEffect(() => {
    if (stage !== 'type') return
    const t = setTimeout(() => (typed < COMMAND.length ? setTyped(typed + 1) : setStage('scan')), typed ? 38 : 1100)
    return () => clearTimeout(t)
  }, [stage, typed])
  useEffect(() => {
    if (stage !== 'scan' || !lines.length) return
    const t = setTimeout(() => (shown <= lines.length ? setShown(shown + 1) : setStage('ready')), shown <= lines.length ? 230 : 250)
    return () => clearTimeout(t)
  }, [stage, shown, lines])
  useEffect(() => {
    if (stage !== 'enter' || Way) return
    const t = setTimeout(onDone, 650)
    return () => clearTimeout(t)
  }, [stage, onDone, Way])
  useEffect(() => {
    const skip = (e: KeyboardEvent) => { if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); if (e.key === 'Escape') onDone(); else if (stage === 'off') start(); else if (stage === 'ready') enter(); else if (stage !== 'enter') onDone() } }
    addEventListener('keydown', skip)
    return () => removeEventListener('keydown', skip)
  }, [onDone, stage, start, enter])

  // An upright window has a picture of its own: the other would leave bands, or lose the computer's sides.
  const [view, setView] = useState({ width: innerWidth, height: innerHeight })
  const root = useRef<HTMLDivElement>(null)
  // The intro itself, not the window: on an iPhone the window may say that it is lower than what it shows.
  useLayoutEffect(() => {
    const el = root.current!, measure = () => setView({ width: el.clientWidth, height: el.clientHeight }), watch = new ResizeObserver(measure)
    measure()
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const tall = view.width < view.height, desk = tall ? desks.tall : desks.wide
  const { x, y, w, h } = desk.screen
  const ratio = desk.width / desk.height
  // As --desk in intro.css. Zoom until the glass fills the view, without cutting its edges on a phone.
  const wide = Math.max(view.width, view.height * ratio)
  const zoom = Math.min(3.25, (view.width * 0.94) / (wide * w), (view.height * 0.94) / ((wide / ratio) * h))
  // A very wide window cuts the picture above and below: it moves down until the top of the glass is in view.
  const cut = (wide / ratio - view.height) / 2, rise = Math.max(0, Math.min(cut, view.height * 0.1 + cut - y * (wide / ratio)))
  const done = lines.length ? Math.min(1, shown / lines.length) : 0
  return (
    <div ref={root} className="intro" data-stage={stage} data-tall={tall} style={{ '--ratio': ratio, '--glass-width': w } as React.CSSProperties}>
      <div
        className="intro-desk"
        style={{ transformOrigin: `${(x + w / 2) * 100}% ${(y + h / 2) * 100}%`, aspectRatio: ratio, '--rise': `${rise}px`, '--zoom': zoom, '--dx': `${(0.5 - x - w / 2) * 100}%`, // At a low zoom, centring the glass would uncover the wall above the picture.
          '--dy': zoom < 1.5 ? '0%' : `${(0.5 - y - h / 2) * 100}%` } as React.CSSProperties}
      >
        <img key={desk.src} src={desk.src} alt="" />
        {/* The picture has these lights dark. Each goes at a pace of its own, so that they never blink together. */}
        {desk.lights.map((l, i) => <i key={`${desk.src}${i}`} className="led" data-kind={l.kind} data-color={l.color} data-shape={l.w * desk.width > 1.3 * l.h * desk.height ? 'flat' : 'round'} aria-hidden="true" style={{ left: `${l.x * 100}%`, top: `${l.y * 100}%`, width: `${l.w * 100}%`, height: `${l.h * 100}%`, '--pace': 1 + ((i * 7) % 5) * 0.17, '--from': `${-i * 1.37}s` } as React.CSSProperties} />)}
        <div className="crt" style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%`, '--glass': GLASS } as React.CSSProperties} role="status">
          <small className="crt-version">v{about.version}</small>
          {stage === 'off' ? <span className="crt-hint">Press to start<i className="caret" /></span> : stage === 'desk' ? (<>
            <svg className="crt-logo" viewBox="0 0 32 32" aria-hidden="true">{logo ?? <><circle cx="16" cy="16" r="6" /><ellipse cx="16" cy="16" rx="13" ry="5" transform="rotate(-24 16 16)" /></>}</svg>
            <span className="crt-load" aria-hidden="true"><i /></span>
          </>) : (
            <>
              <p><b>root@homelab</b> ~ % {COMMAND.slice(0, typed)}{stage === 'type' && <i className="caret" />}</p>
              {stage !== 'type' && !universe && (
                <p>{connection === 'lost' ? 'No answer from the server. Trying again…' : 'Waiting for the first reading…'}<i className="caret" /></p>
              )}
              {stage !== 'type' && universe && (
                <>
                  <p className="bar"><span>mapping your homelab</span><span className="track"><i style={{ width: `${done * 100}%` }} /></span><span>{Math.round(done * 100)}%</span></p>
                  <ul>{lines.slice(0, shown).map(([a, b]) => <li key={a}><b>✓</b> {a}<span>{b}</span></li>)}</ul>
                  {(stage === 'ready' || stage === 'enter') && <button className="crt-enter" onClick={enter}>{call}<i className="caret" /></button>}
                </>
              )}
            </>
          )}
        </div>
      </div>
      {stage === 'off' && <button className="intro-on" aria-label="Switch the computer on" onClick={start} autoFocus />}
      {stage === 'enter' && Way && <Way onDone={onDone} />}
      {stage !== 'ready' && stage !== 'enter' && <button className="button ghost intro-skip" onClick={onDone}>Skip</button>}
    </div>
  )
}

export default function Intro({ onDone }: { onDone: () => void }) {
  return <DeskIntro onDone={onDone} />
}
