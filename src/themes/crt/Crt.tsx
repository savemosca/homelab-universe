import { useEffect, useState } from 'react'
import { BULGE, sideOf } from './signal.ts'
import './crt.css'

/** Outline of the picture on curved glass, the same curve that the tube shader bends by. */
function outline(side: number) {
  const x = 1 - BULGE * side, y = 1 - BULGE, u = 1 + BULGE * side, v = 1 + BULGE
  return `M-2-2H2V2H-2ZM${-x} ${-y}Q0 ${-v} ${x} ${-y}Q${u} 0 ${x} ${y}Q0 ${v} ${-x} ${y}Q${-u} 0 ${-x} ${-y}Z`
}

/** The glass of the old monitor, over the scene and the interface alike. */
export function Crt() {
  const [side, setSide] = useState(() => sideOf(innerWidth, innerHeight))
  useEffect(() => {
    const resize = () => setSide(sideOf(innerWidth, innerHeight))
    addEventListener('resize', resize)
    return () => removeEventListener('resize', resize)
  }, [])
  return (
    <div className="crt-screen" aria-hidden="true">
      <i />
      <svg viewBox="-1 -1 2 2" preserveAspectRatio="none"><path d={outline(side)} fillRule="evenodd" /></svg>
    </div>
  )
}
