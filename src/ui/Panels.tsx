import { useMemo, useState } from 'react'
import type { Board } from '../../shared/rules/arrange.ts'
import { faultsOf } from '../../shared/rules/cause.ts'
import { ago, aside, bytes, cores, daysLeft, expiring, fullness, headline, needsAttention, percent, plural, statusLabel } from '../../shared/rules/format.ts'
import { sharesOn } from '../../shared/rules/gpu.ts'
import { lenses } from '../../shared/rules/lens.ts'
import { spareReserve } from '../../shared/rules/todo.ts'
import type { Body } from '../../shared/universe.ts'
import { useAsk } from '../core/ask.ts'
import { bySize, restartedToday, useStore, type Filter } from '../core/store.ts'
import { AskHere, Beacon, useDesk } from './Ask.tsx'
import { Reveal, useGlide } from './Reveal.tsx'
import { about } from '../core/about.ts'
import { openSettings } from './Settings.tsx'
import { asScreen, leave } from './Door.tsx'
import { SinceVisit, TodoList } from './Todo.tsx'
import { Timeline } from './TopBar.tsx'
import { Arrow, Facts, Icon, Meter, Path, Place, StatusDot } from './bits.tsx'

export function Overview() {
  const desk = useDesk(), { title, power, streakDays, assistant: asks } = useStore((s) => s.universe)!
  const { boards, host, groups } = useStore((s) => s.view), lens = useStore((s) => s.lens)
  const bodies = useStore((s) => s.bodies)
  const filter = useStore((s) => s.filter)
  // The last text stays while it closes.
  const [said, setSaid] = useState(lens), rows = useGlide<HTMLDivElement>(lens)
  if (lens !== 'purpose' && said !== lens) setSaid(lens)
  const { set, simulate, colourBy } = useStore.getState()
  const all = [...bodies.values()]
  const nodes = boards.filter((b) => b.capacity && !b.machine?.tainted)
  const free = nodes.reduce((n, b) => n + Math.max(0, b.capacity! - (b.used ?? 0)), 0)
  // Kubernetes gives out memory by what apps reserve, so this is what a new one would find.
  const promised = nodes.every((b) => b.machine?.reservedBytes !== undefined) ? nodes.reduce((n, b) => n + Math.max(0, b.capacity! - b.machine!.reservedBytes!), 0) : undefined
  const total = nodes.reduce((n, b) => n + b.capacity!, 0)
  const running = all.filter((b) => b.kind === 'app' && !b.perNode && b.moons.length > 0).length
  const restarted = all.filter(restartedToday).length
  const later = all.filter((b) => b.update).length, scan = useStore((s) => s.universe?.scan), unseen = all.filter((b) => b.unscanned === 'new').length
  const same = (f: Filter) => JSON.stringify(f) === JSON.stringify(filter)
  const chip = (f: Filter, children: React.ReactNode) => <button aria-pressed={same(f)} onClick={() => set({ filter: same(f) ? undefined : f })}>{children}</button>
  return (
    <>
      <h1>{title}</h1>
      <dl className="stats">
        <div><dd>{running}</dd><dt>apps running{host && ` on ${host.name}`}</dt></div>
        {total > 0 && <div><dd>{bytes(free)}</dd><dt>free of {bytes(total)} {nodes.every((b) => b.machine?.kind === 'node') ? 'on ordinary workers' : 'on the machines'}{promised !== undefined && promised < free && `, ${bytes(promised)} not reserved`}</dt></div>}
      </dl>
      {power?.battery && <p><span data-warn>The mains are out.</span> Running on battery{power.charge !== undefined && `, ${percent(power.charge)} left`}.</p>}
      {asks && <button className="ask-here" onClick={() => useAsk.getState().show(true)}><Beacon />{desk.greeting.split('. ').at(-1)}</button>}
      {/* A phone has no room for these two at the top. */}
      <div className="quick"><button className="button ghost" onClick={() => set({ panel: 'tour' })}><Path d="M4 2.500l9 5.500-9 5.500z" />Tour</button><Timeline className="button ghost" /></div>
      <SinceVisit />
      <TodoList />
      <div className="lenses" role="radiogroup" aria-label="Colour by">{lenses.map((l) => <button key={l.id} role="radio" aria-checked={l.id === lens} title={l.text} onClick={() => colourBy(l.id)}>{l.name}</button>)}</div>
      <Reveal open={lens !== 'purpose'}><p className="fine">{lenses.find((l) => l.id === said)!.text}</p></Reveal>
      <div ref={rows} className="purposes" role="group" aria-label="Highlight a group">
        {groups.map((p) => <span key={`${lens} ${p.id}`} className="row">{chip({ group: p.id }, <><i className="paint" style={{ background: p.color }} /><span className="grow">{p.name}</span><small>{p.bytes > 0 && bytes(p.bytes)}</small><small className="n">{p.count}</small></>)}</span>)}
        {later > 0 && chip('updates', <><i className="paint hollow" /><span className="grow">Updates waiting</span><small className="n">{later}</small></>)}
        {restarted > 0 && chip('restarted', <><i className="paint hollow" /><span className="grow">Restarted in the last 24 hours</span><small className="n">{restarted}</small></>)}
      </div>
      <div className="actions">{host && <button className="button" onClick={() => simulate(host.id)}>What if {host.name} stops?</button>}</div>
      {scan && <p className="fine">{plural(scan.images, 'image')} looked at for security holes {ago(scan.at)}{scan.failed > 0 && `, ${scan.failed} could not be read`}{unseen > 0 && `. ${plural(unseen, 'app')} changed since, not looked at yet`}.</p>}
      {!!streakDays && <p className="fine">{plural(streakDays, 'whole day')} without a break in the readings{streakDays >= 100 && ', or more'}.</p>}
      <button className="version" onClick={() => openSettings('about')}>Version {about.version}</button>
      {asScreen() && <p className="fine">This browser is the screen {asScreen()}. <button className="link" onClick={() => void leave()}>Log in as yourself</button></p>}
    </>
  )
}

/** Machines and storage carry others; for the rest the question has no answer here. */
function WhatIf({ body }: { body: Body }) {
  const carries = useStore((s) => s.universe!.links.some((l) => l.to === body.id && l.kind !== 'shares-storage') || s.universe!.systems.some((x) => x.bodies.some((b) => b.via === body.id)))
  const current = useStore((s) => s.impact?.source.id === body.id)
  if (!carries || body.kind === 'network' || current) return null
  return <button className="button" onClick={() => useStore.getState().simulate(body.id)}>What if it stops?</button>
}

/** What runs on the physical machine, in words. */
export const carried = (inside: Board[]) => {
  const carry = inside.filter((b) => b.kind === 'node'), nodes = carry.filter((b) => b.machine?.kind === 'node').length, busy = carry.length - nodes, vms = inside.find((b) => b.kind === 'host')?.tiles.length
  return [nodes && plural(nodes, 'Kubernetes node'), busy && plural(busy, 'machine with apps', 'machines with apps'), vms && plural(vms, 'other virtual machine')].filter(Boolean).join(' and ')
}

/** The physical machine: what is on it, and what depends on it. */
export function HostPanel({ host }: { host: Body }) {
  const power = useStore((s) => s.universe?.power), stores = useStore((s) => s.universe?.stores)
  const boards = useStore((s) => s.view.boards).filter((b) => b.inside), { travel } = useStore.getState()
  return (
    <>
      <h1>{host.icon && <Icon body={host} />}{host.name}</h1>
      <p>{host.status === 'down' ? host.statusReason : `One physical machine. It carries ${carried(boards)}, and they stop when it stops.`}</p>
      {host.memoryCapacityBytes && host.memoryBytes !== undefined && host.status !== 'down' && <Meter label="Memory" ratio={host.memoryBytes / host.memoryCapacityBytes} note={`${bytes(Math.max(0, host.memoryCapacityBytes - host.memoryBytes))} free`} />}
      {host.cpuRatio !== undefined && host.status !== 'down' && <Meter label="CPU" ratio={host.cpuRatio} />}
      {power && <Facts rows={[['Power', <span key="p" data-warn={power.battery || undefined}>{power.battery ? `on battery${power.minutes ? `, about ${plural(power.minutes, 'minute')} left` : ''}` : 'from the mains'}</span>], ...(power.charge !== undefined ? [['Battery', percent(power.charge)] as [string, string]] : []), ...(power.load !== undefined ? [['UPS load', percent(power.load)] as [string, string]] : [])]} />}
      {stores && <section><h3>Disks</h3><ul className="rows">{stores.map((d) => { const used = 1 - d.freeBytes / d.capacityBytes; return <li key={d.name}><span className="grow">{d.name}<small>{bytes(d.freeBytes)} free</small></span><small data-warn={used > 0.85 || undefined}>{percent(used)} of {bytes(d.capacityBytes)}</small></li> })}</ul></section>}
      <div className="actions"><WhatIf body={host} /><AskHere>Ask about it</AskHere>{host.url && <a className="button ghost" href={host.url} target="_blank" rel="noreferrer">Open <Arrow /></a>}</div>
      <ul className="list">
        {boards.map((b) => (
          <li key={b.id}><button onClick={() => travel({ boardId: b.id })}>
            <StatusDot status={b.machine?.status ?? 'unknown'} /><span className="grow">{b.name}</span><small>{b.capacity ? `${percent((b.used ?? 0) / b.capacity)} of ${bytes(b.capacity)}` : b.tiles.length}</small>
          </button></li>
        ))}
      </ul>
      {host.facts.length > 0 && <Facts rows={host.facts.map((f) => [f.label, f.value])} />}
    </>
  )
}

export function BoardPanel({ board }: { board: Board }) {
  const { travel } = useStore.getState()
  // Virtual machines belong to the host, which has a page of its own.
  const machine = board.kind === 'host' && board.inside ? undefined : board.machine
  const list = bySize(board), bodies = useStore((s) => s.bodies), holders = machine?.gpu ? sharesOn(bodies.values(), machine.id) : []
  const biggest = Math.max(1, ...list.map((t) => t.bytes))
  const free = board.capacity ? Math.max(0, board.capacity - (board.used ?? 0) - (board.incoming ?? 0)) : undefined
  return (
    <>
      <h1>{machine?.icon && <Icon body={machine} />}{machine?.name ?? board.name}</h1>
      <p>{machine?.status === 'down' ? machine.statusReason : board.tagline}</p>
      {free !== undefined && machine?.status !== 'down' && <Meter label="Memory" ratio={1 - free / board.capacity!} note={`${bytes(free)} free`} />}
      {machine?.reservedBytes !== undefined && !!machine.memoryCapacityBytes && machine.status !== 'down' && <Meter label="Reserved" ratio={machine.reservedBytes / machine.memoryCapacityBytes!} note={`${bytes(Math.max(0, machine.memoryCapacityBytes! - machine.reservedBytes))} left to give`} quiet />}
      {free === undefined && !!machine?.memoryCapacityBytes && machine.status !== 'down' && list.length > 0 && <p className="fine">Has {bytes(machine.memoryCapacityBytes)} of memory. How much is in use is not reported.</p>}
      {machine?.cpuRatio !== undefined && machine.status !== 'down' && <Meter label="CPU" ratio={machine.cpuRatio} />}
      {machine?.gpuRatio !== undefined && machine.status !== 'down' && <Meter label="GPU" ratio={machine.gpuRatio} quiet />}
      {machine?.gpu && holders.length > 0 && <Facts rows={[['On the GPU', <>{holders.map(({ body }) => <Place key={body.id} body={body} />)}<span>{plural(Math.max(0, machine.gpu.cards * machine.gpu.shares - holders.reduce((n, x) => n + x.shares, 0)), 'share')} free</span></>]]} />}
      {machine?.cordoned && <p><span data-warn>Closed to new apps</span> by order of somebody (cordoned).</p>}
      {machine && <div className="actions"><WhatIf body={machine} /><AskHere>Ask about it</AskHere>{machine.url && <a className="button ghost" href={machine.url} target="_blank" rel="noreferrer">Open <Arrow /></a>}</div>}
      <ul className="list">
        {list.map(({ key, body, bytes: used, color }) => (
          <li key={key}><button onClick={() => travel({ boardId: board.id, bodyId: body.id })}>
            <Icon body={body} /><span className="grow">{body.name}{used > 0 && <i className="bar"><u style={{ width: percent(used / biggest), background: color }} /></i>}</span>
            {needsAttention(body) && <StatusDot status={body.status} />}<small>{used > 0 ? bytes(used) : aside(body) ?? statusLabel[body.status]}</small>
          </button></li>
        ))}
      </ul>
      {board.agents.length > 0 && <details><summary>{plural(board.agents.length, 'node agent')}, one copy on every node</summary><div className="related">{board.agents.map((b) => <Place key={b.id} body={b} />)}</div></details>}
      {machine && machine.facts.length > 0 && <Facts rows={machine.facts.map((f) => [f.label, f.value])} />}
    </>
  )
}

export function BodyPanel({ body }: { body: Body }) {
  const guard = useStore((s) => s.universe?.shield)
  const links = useStore((s) => s.universe!.links)
  const bodies = useStore((s) => s.bodies)
  const to = (id: string, kind: 'runs-on' | 'depends-on') => links.filter((l) => l.from === id && l.kind === kind)
  const get = (id: string) => bodies.get(id) ?? []
  const machines = to(body.id, 'runs-on').flatMap((l) => get(l.to))
  const under = [...new Set(machines.flatMap((m) => to(m.id, 'runs-on').flatMap((l) => get(l.to))))]
  const needs = to(body.id, 'depends-on')
  const storage = needs.filter((l) => l.label === 'Storage').flatMap((l) => get(l.to))
  const networks = needs.flatMap((l) => get(l.to)).filter((b) => b.kind === 'network')
  const calls = needs.filter((l) => l.found).flatMap((l) => get(l.to)), uplink = needs.filter((l) => l.label === 'Uplink').flatMap((l) => get(l.to))
  const others = needs.filter((l) => l.label !== 'Storage' && l.label !== 'Uplink' && !l.found).flatMap((l) => get(l.to)).filter((b) => b.kind !== 'network')
  const users = [...new Set(links.filter((l) => l.to === body.id && l.kind !== 'shares-storage').flatMap((l) => get(l.from)))]
  const sharing = [...new Set(links.filter((l) => l.kind === 'shares-storage' && (l.to === body.id || l.from === body.id)).flatMap((l) => get(l.from === body.id ? l.to : l.from)))]
  const universe = useStore((s) => s.universe)!, fault = useMemo(() => faultsOf(universe).find((f) => f.root.id === body.id || f.because.some((b) => b.id === body.id)), [universe, body.id])
  const reserved = body.moons.reduce((n, m) => n + (m.requestBytes ?? 0), 0), spare = spareReserve(body)
  const disk = body.volumes.some((v) => !v.source?.startsWith('//'))
  const row = (label: string, content: React.ReactNode, show: unknown) => show ? <div><dt>{label}</dt><dd>{content}</dd></div> : null
  return (
    <>
      <h1><Icon body={body} />{body.name}</h1>
      <h2>{headline(body)}{body.cpuCores !== undefined && body.moons.length > 0 && `, ${cores(body.cpuCores)}`}</h2>
      <p>
        {body.status !== 'healthy' && body.status !== 'dormant' && <span className="state"><StatusDot status={body.status} />{statusLabel[body.status]}. </span>}
        {body.statusReason ?? body.description ?? (body.namespace && `Part of the ${body.namespace} namespace.`)}
      </p>
      <div className="actions">
        {body.url && <a className="button" href={body.url} target="_blank" rel="noreferrer">Open <Arrow /></a>}
        <WhatIf body={body} /><AskHere>Ask about it</AskHere>
      </div>
      <dl className="facts where">
        {row('Runs on', <>{body.perNode && machines.length > 3 ? `all ${machines.length} nodes` : machines.map((m) => <Place key={m.id} body={m} />)}{under.map((m) => <span key={m.id}>inside <Place body={m} /></span>)}</>, machines.length)}
        {row('Data on', <>{storage.map((m) => <Place key={m.id} body={m} />)}{disk && <span>{storage.length > 0 && 'and '}its own disk{under[0] && ` on ${under[0].name}`}</span>}</>, storage.length || body.volumes.length)}
        {row('Same data as', sharing.map((m) => <Place key={m.id} body={m} />), sharing.length)}
        {row('Needs', others.map((m) => <Place key={m.id} body={m} />), others.length)}
        {row('Calls', calls.map((m) => <Place key={m.id} body={m} />), calls.length)}
        {row('Uplink', uplink.map((m) => <Place key={m.id} body={m} />), uplink.length)}
        {row('Used by', users.slice(0, 30).map((m) => <Place key={m.id} body={m} />), users.length)}
        {row('Keeps out', guard && `${guard.banned} by its own judgement, ${guard.known.toLocaleString('en')} known attackers`, guard?.bodyId === body.id)}
        {row('Network', networks.map((m) => <Place key={m.id} body={m} />), networks.length)}
        {row('Address', body.url && `${new URL(body.url).host}${body.reach === 'internet' ? ', open to the internet' : ''}`, body.url)}
        {row('Reached through', body.via && [get(body.via)].flat().map((m) => <Place key={m.id} body={m} />), body.via)}
        {row('Certificate', <span data-warn={expiring(body) || undefined}>{(daysLeft(body) ?? 0) < 0 ? 'has run out' : `valid for ${plural(daysLeft(body) ?? 0, 'day')} more`}</span>, body.certificateUntil)}
        {row('Backup', body.backup && <span data-warn={!body.backup.good || undefined}>{body.backup.at ? `latest copy ${ago(body.backup.at)}` : 'no copy yet'}{body.backup.failed && ', the latest run failed'}</span>, body.backup)}
        {row('Because of', fault && <><Place body={fault.root} /><span>, most likely</span></>, fault && fault.root.id !== body.id)}
        {row('Behind it', fault?.because.slice(0, 6).map((b) => <Place key={b.id} body={b} />), fault?.root.id === body.id && fault.because.length > 0)}
        {row('Reserves', <>{bytes(reserved)}<span>, {bytes(reserved - spare)} would do</span></>, spare > 64 * 2 ** 20)}
        {row('Version', `${body.version ?? 'not known'}${body.update ? `, ${body.update} is waiting` : ''}`, body.version || body.update)}
        {row('Security', <>{body.unscanned === 'new' ? 'new image, not looked at for holes yet' : 'an image could not be read for holes'}{universe.scan && <span>, last scan {ago(universe.scan.at)}</span>}</>, body.unscanned)}
        {row('Sends', `${bytes(body.sendingBytes)}/s`, (body.sendingBytes ?? 0) > 1e5)}
        {row('Replicas', `${body.replicas?.ready} of ${body.replicas?.desired} ready`, body.moons.length)}
        {row('Namespace', body.namespace, body.namespace)}
        {row('Created', ago(body.createdAt), body.createdAt)}
        {body.facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}
      </dl>
      {body.risk && <section><h3>{body.risk.exploited ? 'Security holes that attackers use' : 'Critical security holes'}</h3><ul className="rows holes">{body.risk.holes.map((h) => (
        <li key={h.id + h.pkg}><span><a href={`https://nvd.nist.gov/vuln/detail/${encodeURIComponent(h.id)}`} target="_blank" rel="noreferrer">{h.id}</a><small>{h.title ? `${h.title}. ` : ''}{h.pkg} {h.installed}, <span data-warn={h.exploited}>{h.fixed ? `fixed in ${h.fixed.split(',')[0]}` : 'no fix yet'}</span></small></span></li>
      ))}</ul></section>}
      {body.moons.length > 0 && <section><h3>{body.moons.some((m) => bodies.get(m.nodeId ?? '')?.kind === 'node') ? plural(body.moons.length, 'pod') : plural(body.moons.length, 'copy', 'copies')}</h3><ul className="rows">{body.moons.map((m) => (
        <li key={m.id}><StatusDot status={m.status} /><span className="grow">{m.name}<small>on {bodies.get(m.nodeId ?? '')?.name ?? 'no known machine'}{m.restarts > 0 && `, ${plural(m.restarts, 'restart')}${m.lastRestart ? `, last ${ago(m.lastRestart)}` : ''}`}</small></span><small>{m.memoryBytes !== undefined && bytes(m.memoryBytes)}</small></li>
      ))}</ul></section>}
      {body.volumes.length > 0 && <section><h3>Storage</h3><ul className="rows">{body.volumes.map((v) => <li key={v.name}><span className="grow">{v.name}<small>{v.source?.startsWith('//') ? v.source : v.source && `disk, class ${v.source}`}{v.shared && ', shared'}{v.unsaved && ', no copy elsewhere'}{v.snapshot && `, snapshot ${ago(v.snapshot)}`}{v.fullInDays !== undefined && v.fullInDays < 90 && `, full in about ${plural(v.fullInDays, 'day')}`}</small></span><small data-warn={fullness(v) > 0.9 || undefined}>{v.usedBytes !== undefined && `${percent(fullness(v))} of `}{bytes(v.capacityBytes)}</small></li>)}</ul></section>}
      {body.schedules.length > 0 && <section><h3>Scheduled jobs</h3><ul className="rows">{body.schedules.map((s) => <li key={s.name}><span className="grow">{s.name}<small>{s.cron}</small></span><small>{s.suspended ? 'suspended' : `worked ${ago(s.lastSuccess)}`}</small></li>)}</ul></section>}
    </>
  )
}
