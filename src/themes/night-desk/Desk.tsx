import type { Way } from '../types.ts'
import './desk.css'

/** The instrument of whoever answers, in a box of 32 by 32. */
export const Badge = () => <>
    <g className="lamp"><path d="M16 9L33 3v12zM16 9L-1 3v12z" fill="currentColor" fillOpacity=".35" /></g>
    <path d="M13 13h6l2 16H11zM12.500 6.500h7V12h-7zM16 2l4.500 4h-9z" fill="currentColor" />
</>

/** What is seen while there is no word yet. */
export const Wait = ({ way }: { way: Way }) => (
  <svg className="wait island" data-way={way} viewBox="0 0 340 74" aria-hidden="true">
    <g className="sweep"><path d="M40 23L372 -14V74z" /></g>
    <path className="land" d="M0 62q20-9 62-8 40-6 92-3 60-7 110 0 44-2 76 6V74H0z" />
    {/* A window lights up when the beam has found its house. */}
    {[92, 124, 158, 190, 228, 262, 300].map((x, i) => <g key={x}><path className="house" d={`M${x - 9} 56v-${9 + (i % 3) * 5}l9-7 9 7v${9 + (i % 3) * 5}z`} /><rect className="window" x={x - 2.5} y={48 - (i % 3) * 3} width="5" height="5" style={{ animationDelay: `${i * 0.24}s` }} /></g>)}
    <path className="tower" d="M35 27h10l4 32H31zM34 19h12v7H34zM40 11l8 7H32z" /><circle className="lens" cx="40" cy="22.5" r="3" />
  </svg>
)
