import type { Way } from '../types.ts'
import './desk.css'

const several = (n: number) => Array.from({ length: n }, (_, i) => i)

/** The instrument of whoever answers, in a box of 32 by 32: the screen of a sonar, with two echoes. */
export const Badge = () => <>
  <circle cx="16" cy="16" r="13.500" fill="none" stroke="currentColor" strokeWidth="1.800" /><path d="M16 9.500a6.500 6.500 0 1 0 .01 0M16 3v26M3 16h26" fill="none" stroke="currentColor" strokeOpacity=".32" />
  <g className="aq-sweep"><path d="M16 16V3a13 13 0 0 1 9.200 3.800z" fill="currentColor" opacity=".55" /></g><circle className="aq-echo" cx="21.500" cy="11" r="1.900" fill="currentColor" /><circle className="aq-echo late" cx="10.500" cy="20.500" r="1.500" fill="currentColor" />
</>

/** What is seen while there is no word yet: a ship above, a boat below it, and a ping that goes down with the question and comes up with the facts. */
export const Wait = ({ way }: { way: Way }) => (
  <svg className="wait aq-wait" data-way={way} viewBox="0 0 340 74" aria-hidden="true">
    <path className="line" d="M20 17q13-5 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0" />
    <path className="ship" d="M52 10h48l-6 9H60zM66 10V4h16v6M86 10V1" /><path className="sand" d="M20 74l0-7 46-4 52 5 60-6 58 6 50-5 34 4v7z" />
    {several(4).map((i) => <path key={i} className="ping" d="M-9-3q9 9 18 0" style={{ animationDelay: `${i * -0.6}s` }} />)}
    <g className="boat"><path d="M-20 0q0-9 14-9h12q14 0 14 9t-14 9H-6q-14 0-14-9zM-4-9v-6h9v6M1-15v-4h5M-20 0l-7-6v12z" /><circle cx="-6" cy="0" r="2.600" /><circle cx="3" cy="0" r="2.600" /><circle cx="12" cy="0" r="2.600" /></g>
    {several(4).map((i) => <circle key={i} className="bubble" cx={226 - (i % 2) * 7} cy="48" r={i % 2 ? 1.6 : 2.4} style={{ animationDelay: `${i * -0.7}s` }} />)}
  </svg>
)
