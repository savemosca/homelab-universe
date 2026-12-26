import { BULGE } from './signal.ts'
import './crt.css'

const k = 1 - BULGE, b = 1 + BULGE
/** Outline of the picture on curved glass, the same curve that the tube shader bends by. */
const outline = `M-2-2H2V2H-2ZM${-k} ${-k}Q0 ${-b} ${k} ${-k}Q${b} 0 ${k} ${k}Q0 ${b} ${-k} ${k}Q${-b} 0 ${-k} ${-k}Z`

/** The glass of the old monitor, over the scene and the interface alike. */
export const Crt = () => (
  <div className="crt-screen" aria-hidden="true">
    <i />
    <svg viewBox="-1 -1 2 2" preserveAspectRatio="none"><path d={outline} fillRule="evenodd" /></svg>
  </div>
)
