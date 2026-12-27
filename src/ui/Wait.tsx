import { useStore } from '../core/store.ts'

const several = (n: number) => Array.from({ length: n }, (_, i) => i)
/**
 * What happens while there is no word yet: the question goes `out`, the facts come `in`, and a longer thought goes `round`.
 * Each theme tells it in its own way. Everything moves by `transform`, `opacity`, `offset-distance` or `stroke-dashoffset`.
 */
export function Wait({ way }: { way: 'out' | 'in' | 'round' }) {
  const theme = useStore((s) => s.themeId)
  if (theme === 'night-desk') return (
    <svg className="wait island" data-way={way} viewBox="0 0 340 74" aria-hidden="true">
      <g className="sweep"><path d="M40 23L372 -14V74z" /></g>
      <path className="land" d="M0 62q20-9 62-8 40-6 92-3 60-7 110 0 44-2 76 6V74H0z" />
      {/* A window lights up when the beam has found its house. */}
      {[92, 124, 158, 190, 228, 262, 300].map((x, i) => <g key={x}><path className="house" d={`M${x - 9} 56v-${9 + (i % 3) * 5}l9-7 9 7v${9 + (i % 3) * 5}z`} /><rect className="window" x={x - 2.5} y={48 - (i % 3) * 3} width="5" height="5" style={{ animationDelay: `${i * 0.24}s` }} /></g>)}
      <path className="tower" d="M35 27h10l4 32H31zM34 19h12v7H34zM40 11l8 7H32z" /><circle className="lens" cx="40" cy="22.5" r="3" />
    </svg>
  )
  if (theme === 'blueprint') return (
    <svg className="wait sheet-wait" data-way={way} viewBox="0 0 340 74" aria-hidden="true">
      <path className="grid" d="M0 14.500h340M0 37.500h340M0 60.500h340M42.500 0v74M106.500 0v74M170.500 0v74M234.500 0v74M298.500 0v74" />
      <path className="drawn" pathLength="100" d="M60 58V22h64v36zM124 58V34h54v24M178 58V12h46v46M224 40h58v18H60M74 22v14h20V22M190 12v14h22V12M240 40v10h16V40" />
      <path className="measure" pathLength="100" d="M60 68h222M60 64v8M282 64v8" />
      <circle className="nib" r="3.200" />
    </svg>
  )
  return (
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
}
