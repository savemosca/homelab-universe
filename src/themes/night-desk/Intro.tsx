import { useEffect, useMemo, useState, type ComponentType } from 'react'
import desk from './desk.json'
import { attention, plural } from '../../core/format.ts'
import { reducedMotion, useStore } from '../../core/store.ts'
import './intro.css'

const COMMAND = 'homelab --map'

/** Desk, then the terminal reads the real homelab and waits for a press of its button, then the glass becomes the window, or the start of a way in. */
export function DeskIntro({ onDone, Way }: { onDone: () => void; Way?: ComponentType<{ onDone: () => void }> }) {
  const universe = useStore((s) => s.universe)
  const connection = useStore((s) => s.connection)
  const [stage, setStage] = useState<'desk' | 'type' | 'scan' | 'ready' | 'enter'>('desk')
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
    const t = setTimeout(() => setStage('type'), 1300)
    return () => clearTimeout(t)
  }, [onDone])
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
    const skip = (e: KeyboardEvent) => { if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); if (stage === 'ready' && e.key !== 'Escape') setStage('enter'); else onDone() } }
    addEventListener('keydown', skip)
    return () => removeEventListener('keydown', skip)
  }, [onDone, stage])

  const { x, y, w, h } = desk.screen
  const ratio = desk.width / desk.height
  // As --desk in intro.css. Zoom until the glass fills the view, without cutting its edges on a phone.
  const wide = Math.min(Math.max(innerWidth, innerHeight * ratio), innerWidth * 2), covered = wide / ratio >= innerHeight - 1
  const zoom = Math.min(3.25, (innerWidth * 0.94) / (wide * w), (innerHeight * 0.94) / ((wide / ratio) * h))
  const done = lines.length ? Math.min(1, shown / lines.length) : 0
  return (
    <div className="intro" data-stage={stage} style={{ '--ratio': ratio } as React.CSSProperties}>
      <div
        className="intro-desk"
        style={{ transformOrigin: `${(x + w / 2) * 100}% ${(y + h / 2) * 100}%`, aspectRatio: ratio, '--zoom': zoom, '--dx': `${(0.5 - x - w / 2) * 100}%`, // At a low zoom, centring the glass would uncover the wall above the picture.
          '--dy': covered && zoom < 1.5 ? '0%' : `${(0.5 - y - h / 2) * 100}%` } as React.CSSProperties}
      >
        <img src="/art/macintosh.webp" alt="" />
        <div className="crt" style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }} role="status">
          {stage === 'desk' ? (
            <svg className="crt-logo" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="6" /><ellipse cx="16" cy="16" rx="13" ry="5" transform="rotate(-24 16 16)" /></svg>
          ) : (
            <>
              <p><b>root@homelab</b> ~ % {COMMAND.slice(0, typed)}{stage === 'type' && <i className="caret" />}</p>
              {stage !== 'type' && !universe && (
                <p>{connection === 'lost' ? 'No answer from the server. Trying again…' : 'Waiting for the first reading…'}<i className="caret" /></p>
              )}
              {stage !== 'type' && universe && (
                <>
                  <p className="bar"><span>mapping your homelab</span><span className="track"><i style={{ width: `${done * 100}%` }} /></span><span>{Math.round(done * 100)}%</span></p>
                  <ul>{lines.slice(0, shown).map(([a, b]) => <li key={a}><b>✓</b> {a}<span>{b}</span></li>)}</ul>
                  {(stage === 'ready' || stage === 'enter') && <button className="crt-enter" onClick={() => setStage('enter')}>{Way ? 'Enter the universe' : 'Enter the homelab'}<i className="caret" /></button>}
                </>
              )}
            </>
          )}
        </div>
      </div>
      {stage === 'enter' && Way && <Way onDone={onDone} />}
      {stage !== 'ready' && <button className="button ghost intro-skip" onClick={onDone}>Skip</button>}
    </div>
  )
}

export default function Intro({ onDone }: { onDone: () => void }) {
  return <DeskIntro onDone={onDone} />
}
