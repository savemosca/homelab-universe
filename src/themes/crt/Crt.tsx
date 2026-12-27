import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { BULGE, sideOf } from './signal.ts'
import './crt.css'

/** Outline of the picture on curved glass, the same curve that the tube shader bends by. */
function outline(side: number) {
  const x = 1 - BULGE * side, y = 1 - BULGE, u = 1 + BULGE * side, v = 1 + BULGE
  return `M-2-2H2V2H-2ZM${-x} ${-y}Q0 ${-v} ${x} ${-y}Q${u} 0 ${x} ${y}Q0 ${v} ${-x} ${y}Q${-u} 0 ${-x} ${-y}Z`
}

/**
 * Curved glass: black outside the picture, with a soft inner edge. A picture behind the lines, and no element with a filter
 * of its own: Safari on an iPad did not draw such a one down to the lower edge.
 */
export const frame = (side: number) => {
  const d = outline(side), soft = Array.from({ length: 12 }, (_, i) => 2 + i * 1.6).map((w) => `<path d='${d}' fill='none' stroke='#000' stroke-opacity='.09' stroke-width='${w}' vector-effect='non-scaling-stroke'/>`).join('')
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='-1 -1 2 2' preserveAspectRatio='none'><path d='${d}' fill-rule='evenodd'/>${soft}</svg>`)}")`
}

/** The glass of the old monitor, over the scene and the interface alike. */
export function Crt() {
  const [side, setSide] = useState(() => sideOf(innerWidth, innerHeight)), glass = useMemo(() => frame(side), [side])
  useEffect(() => {
    const resize = () => setSide(sideOf(innerWidth, innerHeight))
    addEventListener('resize', resize)
    return () => removeEventListener('resize', resize)
  }, [])
  return (
    <div className="crt-screen" aria-hidden="true" style={{ '--glass': glass } as CSSProperties}>
      <i />
    </div>
  )
}
