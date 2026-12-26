import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import desk from './desk.json'
import { attention, plural } from '../../core/format.ts'
import { reducedMotion, useStore } from '../../core/store.ts'
import './intro.css'

const COMMAND = 'universe --scan homelab'

/** Desk, then the terminal reads the real homelab, then a fall into the screen. */
export default function Intro({ onDone }: { onDone: () => void }) {
  const universe = useStore((s) => s.universe)
  const connection = useStore((s) => s.connection)
  const [stage, setStage] = useState<'desk' | 'type' | 'scan' | 'tunnel'>('desk')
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
      ['placing planets', plural(universe.systems.length, 'system')],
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
    const t = setTimeout(() => (shown <= lines.length ? setShown(shown + 1) : setStage('tunnel')), shown <= lines.length ? 230 : 700)
    return () => clearTimeout(t)
  }, [stage, shown, lines])
  useEffect(() => {
    const skip = (e: KeyboardEvent) => { if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); onDone() } }
    addEventListener('keydown', skip)
    return () => removeEventListener('keydown', skip)
  }, [onDone])

  const { x, y, w, h } = desk.screen
  const ratio = desk.width / desk.height
  // Zoom until the glass fills the view, without cutting its edges on a phone.
  const zoom = Math.min(2.35, (innerWidth * 0.94) / (Math.max(innerWidth, innerHeight * ratio) * w))
  const done = lines.length ? Math.min(1, shown / lines.length) : 0
  return (
    <div className="intro" data-stage={stage}>
      <div
        className="intro-desk"
        style={{ transformOrigin: `${(x + w / 2) * 100}% ${(y + h / 2) * 100}%`, aspectRatio: ratio, '--ratio': ratio, '--zoom': zoom, '--dx': `${(0.5 - x - w / 2) * 100}%`, // At a low zoom, centring the glass would uncover the wall above the picture.
          '--dy': zoom < 1.5 ? '0%' : `${(0.5 - y - h / 2) * 100}%` } as React.CSSProperties}
      >
        <img src="/art/desk.webp" alt="" />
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
                  <p className="bar"><span>compiling your universe</span><span className="track"><i style={{ width: `${done * 100}%` }} /></span><span>{Math.round(done * 100)}%</span></p>
                  <ul>{lines.slice(0, shown).map(([a, b]) => <li key={a}><b>✓</b> {a}<span>{b}</span></li>)}</ul>
                  {shown > lines.length && <p>starting <b>{universe.title}</b>…</p>}
                </>
              )}
            </>
          )}
        </div>
      </div>
      {stage === 'tunnel' && <Tunnel onDone={onDone} />}
      <button className="button ghost intro-skip" onClick={onDone}>Skip</button>
    </div>
  )
}

/** A wireframe wormhole; its far end opens on the scene already drawn behind. */
function Tunnel({ onDone }: { onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const finish = useCallback(onDone, [onDone])
  useEffect(() => {
    const el = canvas.current!, c = el.getContext('2d')!
    const start = performance.now(), DURATION = 2300
    let frame = 0
    const draw = (now: number) => {
      const p = (now - start) / DURATION
      if (p >= 1) return finish()
      const k = Math.min(devicePixelRatio, 2), W = (el.width = innerWidth * k), H = (el.height = innerHeight * k)
      const cx = W / 2, cy = H / 2, reach = Math.hypot(cx, cy)
      const ease = p * p
      c.fillStyle = '#010203'; c.fillRect(0, 0, W, H)
      c.lineWidth = k
      const ring = (z: number) => (reach * 0.075) / z
      const point = (z: number, a: number) => {
        const r = ring(z), twist = a + 0.9 / (z + 0.35) + p * 1.6
        const sway = Math.sin(p * 5 + z * 2) * reach * 0.05 * z
        return [cx + Math.cos(twist) * r + sway, cy + Math.sin(twist) * r] as const
      }
      for (let i = 0; i < 24; i++) {
        const z = (((i / 24 - ease * 3.4) % 1) + 1) % 1 + 0.05
        c.strokeStyle = `rgba(120,215,225,${Math.min(0.75, (1.05 - z) * 0.8)})`
        c.beginPath()
        for (let j = 0; j <= 48; j++) { const [x, y] = point(z, (j / 48) * Math.PI * 2); if (j) c.lineTo(x, y); else c.moveTo(x, y) }
        c.stroke()
      }
      c.strokeStyle = 'rgba(105,170,215,.5)'
      for (let j = 0; j < 14; j++) {
        c.beginPath()
        for (let i = 0; i <= 26; i++) { const [x, y] = point(0.05 + (i / 26) ** 1.6, (j / 14) * Math.PI * 2); if (i) c.lineTo(x, y); else c.moveTo(x, y) }
        c.stroke()
      }
      const hole = p < 0.55 ? 0 : ((p - 0.55) / 0.45) ** 2.4 * reach * 1.25
      if (hole) {
        c.globalCompositeOperation = 'destination-out'
        const g = c.createRadialGradient(cx, cy, hole * 0.55, cx, cy, hole)
        g.addColorStop(0, '#000'); g.addColorStop(1, 'transparent')
        c.fillStyle = g; c.fillRect(0, 0, W, H)
        c.globalCompositeOperation = 'source-over'
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [finish])
  return <canvas ref={canvas} className="tunnel" />
}
