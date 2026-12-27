import type { Way } from '../types.ts'
import './desk.css'

/** The instrument of whoever answers, in a box of 32 by 32. */
export const Badge = () => <>
    <circle cx="16" cy="17" r="12" fill="none" stroke="currentColor" strokeOpacity=".3" strokeDasharray="2 2.500" />
    <g className="orbiter"><path d="M16 17V5" stroke="currentColor" strokeWidth="1.600" /><circle cx="16" cy="5" r="2" fill="currentColor" /></g><path d="M16 12v10M11 17h10" stroke="currentColor" strokeWidth="1.600" />
</>

/** What is seen while there is no word yet. */
export const Wait = ({ way }: { way: Way }) => (
  <svg className="wait sheet-wait" data-way={way} viewBox="0 0 340 74" aria-hidden="true">
    <path className="grid" d="M0 14.500h340M0 37.500h340M0 60.500h340M42.500 0v74M106.500 0v74M170.500 0v74M234.500 0v74M298.500 0v74" />
    <path className="drawn" pathLength="100" d="M60 58V22h64v36zM124 58V34h54v24M178 58V12h46v46M224 40h58v18H60M74 22v14h20V22M190 12v14h22V12M240 40v10h16V40" />
    <path className="measure" pathLength="100" d="M60 68h222M60 64v8M282 64v8" />
    <circle className="nib" r="3.200" />
  </svg>
)
