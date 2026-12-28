import type { LegendGroup } from '../../shared/theme.ts'
import { reducedMotion } from '../core/store.ts'
import { useHeadset } from '../core/headset.ts'
import { Sheet } from './bits.tsx'

export const moves = matchMedia('(hover: none)').matches ? [
  ['Tap', 'Opens a machine, then an app on it.'],
  ['Tap on empty space', 'One step out: from the app to its machine, from the machine to everything.'],
  ['Drag', 'Moves the view, or turns the planet you chose. In the aquarium one finger looks round and two move.'],
  ['Two fingers', 'Closer or further away.'],
  ['The bar on top of the panel', 'On a phone held upright, folds the panel and brings it back.'],
] : [
  ['Click', 'Opens a machine, then an app on it.'],
  ['Click on empty space, or Esc', 'One step out: from the app to its machine, from the machine to everything.'],
  ['← and →', 'The next app on the same machine, or the next machine.'],
  ['Drag', 'Moves the view, or turns the planet you chose; with the right button it turns the view. In the aquarium it is the other way about.'],
  ['H', 'During a tour, hides everything but the scene.'],
  ['/', 'Finds anything by name, address or status.'],
  ['A', 'Asks a question, where a language model is connected.'],
  ['T, then Space', 'Starts a tour; pauses it.'],
  ['F and M', 'Full screen; music.'],
  [',', 'Settings.'],
  ['To do', 'In the overview. Opens why and how, and lights up on the map what it is about.'],
  ['Look back', 'In the overview. Goes back over the last day, week or month; marks on the line are changes, red when something went down.'],
]

/** For whoever wears a headset. */
const worn = [
  ['Trigger, or a pinch', 'Opens what the ray is on: a machine, then an app on it.'],
  ['Back', 'In the bar over the map. One step out.'],
  ['Recentre', 'Puts the map in front of you again, as it was.'],
  ['Grip, or pinch and move', 'Takes the map along.'],
  ['Both hands', 'Stretch and turn it.'],
  ['Stick, or the pad pressed', 'Up and down for size, left and right to turn. On a panel it rolls the list.'],
  ['Speak', 'Asks by voice, where speech models are connected.'],
]

const marks = [['worker', 'Does the work in the background'], ['api', 'Answers other programs'], ['schedule', 'Starts work at set times'], ['webhook', 'Is called when something happens'], ['metrics', 'Measures'], ['alert', 'Warns'], ['setup', 'Prepares the rest'], ['control', 'Steers the rest'], ['agent', 'Runs on every machine'], ['server', 'The server behind it'], ['auth', 'Checks who comes in'], ['search', 'Indexes and finds'], ['sync', 'Passes data on'], ['clean', 'Tidies up'], ['sandbox', 'Closed off, to try things']]

const at = (title: string) => `legend-${title.toLowerCase().replaceAll(' ', '-')}`
/** Scrolls a part to right below the bar, which takes one line or more. */
function show(button: HTMLElement, id: string) {
  const bar = button.parentElement!, body = bar.parentElement!, part = document.getElementById(id)
  if (part) body.scrollBy({ top: part.getBoundingClientRect().top - body.getBoundingClientRect().top - parseFloat(getComputedStyle(body).paddingTop) - parseFloat(getComputedStyle(bar).top) - bar.offsetHeight, behavior: reducedMotion() ? 'auto' : 'smooth' })
}
/** What is on the map comes first: that is what one opens it for. */
export function Legend({ groups }: { groups: LegendGroup[] }) {
  const on = useHeadset((s) => !!s.on)
  return (
    <Sheet title="Legend" wide>
      <nav className="jump tracks" aria-label="Parts of the legend">{[...groups.map((g) => g.title), 'Marks on icons', 'Getting around'].map((t) => <button key={t} onClick={(e) => show(e.currentTarget, at(t))}>{t}</button>)}</nav>
      {groups.map((g) => (
        <section className="signs" id={at(g.title)} key={g.title}>
          <h3>{g.title}</h3>
          <dl>{g.signs.map((s) => (
            <div key={s.name}>
              <svg viewBox="0 0 40 24" aria-hidden="true">{s.art.map(([d, color, line], i) => <path key={i} d={d} {...(line ? { fill: 'none', stroke: color, strokeWidth: line, strokeLinecap: 'round' } : { fill: color })} />)}</svg>
              <dt>{s.name}</dt><dd>{s.text}</dd>
            </div>
          ))}</dl>
        </section>
      ))}
      <section className="signs" id={at('Marks on icons')}><h3>Marks on icons</h3><p className="fine">A part has the icon of its product and a mark for what it does. A database is marked with its own logo.</p><ul className="marks">{marks.map(([m, text]) => <li key={m}><img src={`/icons/parts/${m}.svg`} alt="" />{text}</li>)}</ul></section>
      <section className="signs" id={at('Getting around')}><h3>Getting around</h3><dl className="controls-list">{(on ? worn : moves).map(([key, text]) => <div key={key}><dt>{key}</dt><dd>{text}</dd></div>)}</dl></section>
    </Sheet>
  )
}
