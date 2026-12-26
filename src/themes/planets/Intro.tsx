import { useCallback, useEffect, useRef } from 'react'
import { DeskIntro } from '../night-desk/Intro.tsx'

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

/** The same old computer, then a fall through its screen into space. */
export default function Intro({ onDone }: { onDone: () => void }) {
  return <DeskIntro onDone={onDone} Way={Tunnel} />
}
