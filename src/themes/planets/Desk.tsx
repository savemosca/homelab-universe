import type { Way } from '../types.ts'
import './desk.css'

const several = (n: number) => Array.from({ length: n }, (_, i) => i)

/** The instrument of whoever answers, in a box of 32 by 32. */
export const Badge = () => <>
    <circle cx="16" cy="16" r="6.500" fill="currentColor" /><circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeOpacity=".35" />
    <g className="orbiter"><circle cx="29" cy="16" r="2.400" fill="currentColor" /></g>
</>

/** What is seen while there is no word yet. */
export const Wait = ({ way }: { way: Way }) => (
  <svg className="wait space" data-way={way} viewBox="0 0 340 74" aria-hidden="true">
    {[[70, 12], [118, 60], [150, 20], [196, 63], [226, 9], [96, 34], [262, 66]].map(([x, y], i) => <circle key={x} className="star" cx={x} cy={y} r={i % 3 ? 0.8 : 1.2} style={{ animationDelay: `${i * -0.7}s` }} />)}
    <path className="path" d="M39.6 34.4C60 10 200 -4 279 33" />
    {/* The receiver is on the axis of the dish, and the signal leaves along it. Waves at whichever end is sending. */}
    {several(3).map((i) => <circle key={i} className="wave" cx={way === 'out' ? 39.6 : 296} cy={way === 'out' ? 34.4 : 38} r="26" style={{ animationDelay: `${i * 0.6}s` }} />)}
    <g className="dish"><path d="M10 66h32l-4-5H14z" /><path d="M24 62l4-14" /><path className="bowl" d="M18 36A17 17 0 0 0 42 56z" /><path className="strut" d="M18 36l21.600 -1.600L42 56" /><circle cx="39.600" cy="34.400" r="2.400" /></g>
    {several(6).map((i) => <circle key={i} className="packet" r={i % 2 ? 1.7 : 2.5} style={{ animationDelay: `${i * -0.32}s` }} />)}
    <g className="moonlet back"><circle r="3" /></g>
    <circle className="globe" cx="296" cy="38" r="17" />
    <clipPath id="wait-globe"><circle cx="296" cy="38" r="17" /></clipPath>
    <g clipPath="url(#wait-globe)"><g className="lands">{[0, 68].map((x) => <path key={x} d={`M${x + 282} 24l9-3 8 5-2 9-9 2-7-5zM${x + 303} 41l10-4 7 6-3 10-9 2-6-7zM${x + 270} 45l9-1 5 7-7 6-8-4zM${x + 322} 27l9 1 2 8-9 2-5-6z`} />)}</g><path className="shade" d="M296 21a17 17 0 0 1 0 34 24 24 0 0 0 0-34z" /></g>
    <g className="moonlet front"><circle r="3" /></g>
  </svg>
)
