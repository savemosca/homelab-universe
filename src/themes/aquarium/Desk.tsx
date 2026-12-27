import type { Way } from '../types.ts'
import './desk.css'

const several = (n: number) => Array.from({ length: n }, (_, i) => i)

/** The instrument of whoever answers, in a box of 32 by 32: a round bowl with a fish that never stops. */
export const Badge = () => <>
  <path d="M9 6h14M10 6a12 12 0 1 0 12 0" fill="none" stroke="currentColor" strokeOpacity=".5" strokeWidth="1.600" />
  <g className="aq-round"><path d="M10 18q5-5 10 0q-5 5-10 0zM11 18l-4-3v6z" fill="currentColor" /></g>
</>

/** What is seen while there is no word yet: bubbles go up with the question, and come down with the facts. */
export const Wait = ({ way }: { way: Way }) => (
  <svg className="wait aq-wait" data-way={way} viewBox="0 0 340 74" aria-hidden="true">
    <path className="glass" d="M60 6v62h220V6" /><path className="line" d="M60 16l28-4 26 5 30-5 27 5 28-5 27 5 28-5 26 4" />
    <path className="sand" d="M61 67l24-7 40 4 36-6 44 6 40-5 34 8z" />
    {several(7).map((i) => <circle key={i} className="bubble" cx={92 + i * 26} cy="58" r={i % 2 ? 2 : 3.2} style={{ animationDelay: `${i * -0.43}s` }} />)}
    <g className="swimmer"><path d="M-11 0q10-11 21 0q-11 11-21 0zM-9 0l-9-7v14z" /></g>
  </svg>
)
