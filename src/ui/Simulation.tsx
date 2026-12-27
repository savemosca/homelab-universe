import { plural } from '../../shared/rules/format.ts'
import type { Effect, Impact } from '../../shared/rules/impact.ts'
import { planFor } from '../../shared/rules/plan.ts'
import type { Body } from '../../shared/universe.ts'
import { useStore } from '../core/store.ts'
import { AskHere } from './Ask.tsx'
import { StatusDot } from './bits.tsx'

const effects: [Exclude<Effect, 'cut'>, string, string][] = [
  ['stops', 'Would stop', 'stop'], ['restarts', 'Would restart on another node', 'restart on another node'], ['fewer', 'Would lose a copy and go on', 'go on with fewer copies'],
  ['address', 'Would go on, but nobody could open them', 'lose their address'], ['misses', 'Would miss something they call', 'miss something they call'],
]

export function Simulation({ impact, compact }: { impact: Impact; compact: boolean }) {
  const { simulate, visit } = useStore.getState()
  const bodies = useStore((s) => s.bodies), universe = useStore((s) => s.universe)!
  const { source, apps, machines, isolated, moves, notes, hits } = impact
  if (compact) return <section className="simulation compact" role="status"><span>Simulation: {source.name} stopped</span><button className="place" onClick={() => simulate()}>End</button></section>
  // An app whose share disappears keeps running, without its files.
  const files = apps.stops.length > 0 && apps.stops.every((b) => hits.get(b.id)!.reason.startsWith('Its data'))
  const plan = planFor(universe, impact)
  const goes = new Map(moves.map((m) => [m.bodyId, m.to]))
  const list = (title: string, some: Body[]) => some.length > 0 && (
    <details key={title} open={some.length <= 40}><summary>{title} ({some.length})</summary><div className="related">{some.map((b) => <button key={b.id} className="place" title={hits.get(b.id)?.reason} onClick={() => visit(b.id)}><StatusDot status={bodies.get(b.id)?.status ?? 'down'} />{b.name}{goes.get(b.id) && <small>{bodies.get(goes.get(b.id)!)?.name.split(' ').at(-1)}</small>}</button>)}</div></details>
  )
  const told = effects.filter(([e]) => apps[e].length).map(([e, , verb], i) => `${i ? apps[e].length : plural(apps[e].length, 'app')} would ${e === 'stops' && files ? 'lose access to files' : verb}`)
  if (machines.length) told.push(`${plural(machines.length, 'machine or device', 'machines and devices')} would be off`)
  if (isolated.length) told.push(`${plural(isolated.length, 'machine or device', 'machines and devices')} would be cut off`)
  return (
    <section className="simulation" role="status">
      <h1>If {source.name} stopped</h1>
      <h2>{told[0] ?? 'Nothing else would stop'}</h2>
      {told.length > 1 && <p>{told.slice(1).join('; ')}.</p>}
      {notes.map((n) => <p key={n}>{n}</p>)}
      {moves.length > 0 && <p className="fine">An estimate, placing the largest first, on memory and the rules of each app. Another order would leave out others.</p>}
      <div className="actions"><button className="button" onClick={() => simulate()}>End simulation</button><AskHere>Ask about it</AskHere></div>
      <details className="plan"><summary>How to switch it off with the least trouble</summary><ol>{plan.map((s) => <li key={s.text}>{s.text}{s.command && <code>{s.command}</code>}</li>)}</ol></details>
      {effects.map(([e, title]) => list(e === 'stops' && files ? 'Without files' : title, apps[e]))}
      {list('Machines and devices off', machines)}
      {list('Machines and devices cut off', isolated)}
    </section>
  )
}
