import { useEffect, useMemo, useRef, useState } from 'react'
import type { Body } from '../../shared/universe.ts'
import type { Group } from '../core/arrange.ts'
import { ago, attention, bytes, cores, headline, needsAttention, percent, plural, statusLabel, systemSummary } from '../core/format.ts'
import type { Impact } from '../core/impact.ts'
import { tourOrder, useStore } from '../core/store.ts'
import { themes } from '../themes/index.ts'
import type { Theme } from '../themes/types.ts'

const Arrow = () => <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>

function Icon({ body }: { body: Body }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [body.icon])
  return body.icon && !failed
    ? <img className="icon" src={body.icon} alt="" onError={() => setFailed(true)} />
    : <span className="icon letter" aria-hidden="true">{body.name[0]}</span>
}

const StatusDot = ({ status }: { status: Body['status'] }) => <i className="dot" data-status={status} />

export function Interface({ theme }: { theme: Theme }) {
  const universe = useStore((s) => s.universe)
  const connection = useStore((s) => s.connection)
  const focus = useStore((s) => s.focus)
  const body = useStore((s) => (s.focus.bodyId ? s.bodies.get(s.focus.bodyId) : undefined))
  const groups = useStore((s) => s.view.groups)
  const lens = useStore((s) => s.lens)
  const impact = useStore((s) => s.impact)
  const panel = useStore((s) => s.panel)
  const details = useStore((s) => s.details)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useStore.getState()
      const typing = e.target instanceof HTMLInputElement
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault(); s.set({ panel: 'search', searchQuery: '' })
      } else if (e.key === 'Escape') s.up()
      else if (typing || s.panel || e.metaKey || e.ctrlKey || e.altKey) return
      else if (e.key === 'ArrowRight') s.step(1)
      else if (e.key === 'ArrowLeft') s.step(-1)
      else if (e.key === 'v') s.look(s.lens === 'where' ? 'purpose' : 'where')
      else if (e.key === '?') s.set({ panel: 'legend' })
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  if (!universe) {
    return <main className="waiting"><h1>{connection === 'lost' ? 'The server is not answering' : 'Reading the homelab'}</h1><p>{connection === 'lost' ? 'Trying again on its own.' : 'The first reading takes a few seconds.'}</p></main>
  }
  const system = groups.find((g) => g.id === focus.systemId)
  const subject = body ?? system?.star
  return (
    <div className="ui" data-details={details && !!subject}>
      <TopBar system={system} />
      <main key={`${lens}/${focus.bodyId ?? focus.systemId ?? 'all'}`} className="caption">
        {body ? <BodyCaption body={body} /> : system ? <SystemCaption system={system} /> : <UniverseCaption />}
      </main>
      {impact && <Simulation impact={impact} />}
      {subject && details && <Details body={subject} />}
      <Notices />
      {panel === 'search' && <Search />}
      {panel === 'legend' && <Sheet title="Reading the sky"><dl className="legend">{theme.legend.map((l) => <div key={l.sign}><dt>{l.sign}</dt><dd>{l.meaning}</dd></div>)}</dl><p className="keys"><kbd>←</kbd> <kbd>→</kbd> travel, <kbd>Esc</kbd> go back, <kbd>/</kbd> search, <kbd>V</kbd> change view, drag to look around, scroll to zoom</p></Sheet>}
      {panel === 'themes' && <Themes current={theme.id} />}
    </div>
  )
}

function TopBar({ system }: { system?: Group }) {
  const { title, systems, mode, sources, generatedAt } = useStore((s) => s.universe)!
  const groups = useStore((s) => s.view.groups)
  const lens = useStore((s) => s.lens)
  const simulating = useStore((s) => !!s.impact)
  const connection = useStore((s) => s.connection)
  const { travel, set, look } = useStore.getState()
  const trouble = systems.reduce((n, s) => n + s.bodies.filter(needsAttention).length, 0)
  const broken = sources.filter((s) => !s.ok)
  return (
    <header className="top">
      <button className="chip" onClick={() => travel({})}>
        <svg viewBox="0 0 32 32" width="18" height="18" aria-hidden="true"><circle cx="16" cy="16" r="6" fill="var(--accent)" /><ellipse cx="16" cy="16" rx="13" ry="5" fill="none" stroke="var(--accent)" strokeWidth="2" transform="rotate(-24 16 16)" /></svg>
        <span className="chip-title">{title}</span>
        {mode === 'demo' && <em>demo</em>}
      </button>
      <div className="middle">
        <div className="lens" role="group" aria-label="View">
          <button aria-pressed={lens === 'where'} onClick={() => look('where')}>Where it runs</button>
          <button aria-pressed={lens === 'purpose'} onClick={() => look('purpose')}>What it does</button>
        </div>
        <nav className="dots" aria-label="Systems">
          {groups.map((s) => (
            <button key={s.id} aria-current={s.id === system?.id} aria-label={s.name} title={s.name} data-alert={s.bodies.some(needsAttention)} onClick={() => travel({ systemId: s.id })}><i /></button>
          ))}
        </nav>
      </div>
      <div className="tools">
        {(connection === 'lost' || broken.length > 0) && (
          <span className="chip warn" title={broken.map((s) => `${s.name}: ${s.message ?? 'not available'}`).join('\n')}>
            {connection === 'lost' ? `Offline, data from ${ago(generatedAt)}` : `${broken[0].name} not answering`}
          </span>
        )}
        {trouble > 0 && !simulating && <button className="chip alert" onClick={() => set({ panel: 'search', searchQuery: 'needs attention' })}><StatusDot status="degraded" />{trouble}<span className="wide"> {attention(trouble).slice(String(trouble).length + 1)}</span></button>}
        <button className="chip" onClick={() => set({ panel: 'search', searchQuery: '' })} aria-label="Search"><svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M11 11l4 4M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10z" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg><span className="wide">Search</span></button>
        <button className="chip" onClick={() => set({ panel: 'themes' })}><span className="wide">Theme</span><i className="swatch" aria-hidden="true" /></button>
        <button className="chip" onClick={() => set({ panel: 'legend' })} aria-label="Reading the sky">?</button>
      </div>
    </header>
  )
}

function UniverseCaption() {
  const { title, systems, sources } = useStore((s) => s.universe)!
  const { groups, host } = useStore((s) => s.view)
  const lens = useStore((s) => s.lens)
  const simulating = useStore((s) => !!s.impact)
  const blind = useStore((s) => s.connection === 'lost') || sources.some((s) => !s.ok)
  const { step, simulate } = useStore.getState()
  const bodies = systems.flatMap((s) => s.bodies)
  const trouble = bodies.filter(needsAttention).length
  const health = trouble ? `${attention(trouble)}.` : blind ? 'Some sources are not answering, so this may be out of date.' : 'Everything monitored is healthy.'
  const nodes = groups.filter((g) => g.star?.memoryRatio !== undefined)
  const fullest = [...nodes].sort((a, b) => b.star!.memoryRatio! - a.star!.memoryRatio!)[0]
  return (
    <>
      <h1>{title}</h1>
      {lens === 'where' && nodes.length > 0
        ? <p>{plural(bodies.filter((b) => b.kind === 'app' && !b.perNode && b.moons.length > 0).length, 'running app')} on {plural(nodes.length, 'node')}{host && `, all inside one physical machine, ${host.name}`}. {fullest && `${fullest.name} is the fullest, at ${percent(fullest.star!.memoryRatio)} of its memory. `}{health}</p>
        : <p>{plural(groups.length, 'system')} and {plural(bodies.length, 'world')}. {health}</p>}
      <div className="actions">
        <button className="button" onClick={() => step(1)}>Start the tour <Arrow /></button>
        {host && !simulating && <button className="button ghost" onClick={() => simulate(host.id)}>What if {host.name} stops?</button>}
      </div>
    </>
  )
}

/** A body as a small button that takes you to it. */
function Place({ body }: { body: Body }) {
  return <button className="place" onClick={() => useStore.getState().visit(body.id)}><StatusDot status={body.status} />{body.name}</button>
}

/** Machine under machine, then the storage: the answer to "where is it?". */
function Whereabouts({ body }: { body: Body }) {
  const links = useStore((s) => s.universe!.links)
  const bodies = useStore((s) => s.bodies)
  const from = (id: string, kind: 'runs-on' | 'depends-on', label?: string) =>
    links.filter((l) => l.from === id && l.kind === kind && (!label || l.label === label)).flatMap((l) => bodies.get(l.to) ?? [])
  const machines = from(body.id, 'runs-on')
  const under = [...new Set(machines.flatMap((m) => from(m.id, 'runs-on')))]
  const storage = from(body.id, 'depends-on', 'Storage')
  const local = body.volumes.some((v) => !v.source?.startsWith('//'))
  const networks = from(body.id, 'depends-on').filter((b) => b.kind === 'network')
  if (!machines.length && !storage.length && !networks.length) return null
  return (
    <dl className="whereabouts">
      {machines.length > 0 && <div><dt>Runs on</dt><dd>{body.perNode && machines.length > 3 ? <span>all {machines.length} nodes</span> : machines.map((m) => <Place key={m.id} body={m} />)}{under.map((m) => <span key={m.id} className="inside">inside <Place body={m} /></span>)}</dd></div>}
      {(storage.length > 0 || body.volumes.length > 0) && <div><dt>Data on</dt><dd>{storage.map((m) => <Place key={m.id} body={m} />)}{local && <span>{storage.length ? 'and ' : ''}its own disk{under[0] && ` on ${under[0].name}`}</span>}</dd></div>}
      {networks.length > 0 && <div><dt>Network</dt><dd>{networks.map((m) => <Place key={m.id} body={m} />)}</dd></div>}
      {body.url && <div><dt>Address</dt><dd><span>{new URL(body.url).host}</span></dd></div>}
    </dl>
  )
}

/** Machines and storage carry others; for an app the question is only interesting when something leans on it. */
function WhatIf({ body, primary }: { body: Body; primary?: boolean }) {
  const carries = useStore((s) => s.universe!.links.some((l) => l.to === body.id && l.kind !== 'shares-storage'))
  const current = useStore((s) => s.impact?.source.id === body.id)
  const { simulate } = useStore.getState()
  if (!carries || body.kind === 'network') return null
  return <button className={primary ? 'button' : 'button ghost'} onClick={() => simulate(current ? undefined : body.id)}>{current ? 'End simulation' : 'What if it stops?'}</button>
}

function SystemCaption({ system }: { system: Group }) {
  const { travel, step, set } = useStore.getState()
  const details = useStore((s) => s.details)
  const simulating = useStore((s) => !!s.impact)
  const first = tourOrder(system)[0]
  const trouble = system.bodies.filter(needsAttention)
  const memory = system.bodies.reduce((n, b) => n + (b.kind === 'app' ? b.memoryBytes ?? 0 : 0), 0)
  const { star } = system
  return (
    <>
      <h1>{star?.icon && <Icon body={star} />}{system.name}</h1>
      <h2>{star?.memoryRatio !== undefined ? headline(star) : `${systemSummary(system)}${memory > 0 ? `, ${bytes(memory)}` : ''}`}</h2>
      <p>{trouble.length && !simulating ? `Needs attention: ${trouble.slice(0, 3).map((b) => b.name).join(', ')}${trouble.length > 3 ? ` and ${trouble.length - 3} more` : ''}.` : system.tagline}</p>
      {star && <Whereabouts body={star} />}
      <div className="actions">
        {(trouble[0] ?? first) && <button className="button" onClick={() => travel({ systemId: system.id, bodyId: (trouble[0] ?? first).id })}>{trouble.length && !simulating ? 'Go to the problem' : 'Visit the worlds'} <Arrow /></button>}
        {star && <WhatIf body={star} />}
        {star && <button className="button ghost" aria-expanded={details} onClick={() => set({ details: !details })}>{details ? 'Hide details' : 'Details'}</button>}
        <button className="button ghost" onClick={() => step(1)}>Next</button>
      </div>
    </>
  )
}

function BodyCaption({ body }: { body: Body }) {
  const { step, set } = useStore.getState()
  const details = useStore((s) => s.details)
  return (
    <>
      <h1><Icon body={body} />{body.name}</h1>
      <h2>{headline(body)}</h2>
      <p>
        {body.status !== 'healthy' && body.status !== 'dormant' && <span className="state"><StatusDot status={body.status} />{statusLabel[body.status]}. </span>}
        {body.statusReason ?? body.description ?? (body.namespace && `Part of the ${body.namespace} namespace.`)}
      </p>
      <Whereabouts body={body} />
      <div className="actions">
        {body.url && <a className="button" href={body.url} target="_blank" rel="noreferrer">Open <Arrow /></a>}
        <WhatIf body={body} />
        <button className={body.url ? 'button ghost' : 'button'} onClick={() => step(1)}>Next</button>
        <button className="button ghost" aria-expanded={details} onClick={() => set({ details: !details })}>{details ? 'Hide details' : 'Details'}</button>
      </div>
    </>
  )
}

function Simulation({ impact }: { impact: Impact }) {
  const { set, simulate } = useStore.getState()
  const { source, stopped, reduced, notes } = impact
  // An app whose share disappears keeps running, without its files.
  const files = stopped.length > 0 && stopped.every((b) => impact.hits.get(b.id)!.reason.startsWith('Its data'))
  return (
    <aside className="simulation" role="status">
      <h2>If {source.name} stopped</h2>
      <p><strong>{plural(stopped.length, 'app')} would {files ? 'lose access to files' : 'stop'}</strong>{reduced.length > 0 && `, ${reduced.length} would lose a copy`}.</p>
      {notes.map((n) => <p key={n}>{n}</p>)}
      <div className="actions">
        <button className="button" onClick={() => simulate()}>End simulation</button>
        {stopped.length + reduced.length > 0 && <button className="button ghost" onClick={() => set({ panel: 'search', searchQuery: 'needs attention' })}>See the list</button>}
      </div>
    </aside>
  )
}

function Meter({ label, ratio }: { label: string; ratio: number }) {
  return <div className="meter"><span>{label}</span><span>{percent(ratio)}</span><i style={{ width: percent(Math.min(1, ratio)) }} data-high={ratio > 0.85} /></div>
}

function Details({ body }: { body: Body }) {
  const links = useStore((s) => s.universe!.links)
  const bodies = useStore((s) => s.bodies)
  const { visit, set } = useStore.getState()
  const related = useMemo(() => {
    const text = { 'runs-on': ['Runs on', 'Hosts'], 'shares-storage': ['Shares storage with', 'Shares storage with'], 'depends-on': ['Depends on', 'Used by'] }
    const groups = new Map<string, Body[]>()
    for (const l of links) {
      const out = l.from === body.id
      const other = bodies.get(out ? l.to : l.from)
      if ((!out && l.to !== body.id) || !other) continue
      const key = text[l.kind][out ? 0 : 1]
      const list = groups.get(key) ?? groups.set(key, []).get(key)!
      if (!list.includes(other)) list.push(other)
    }
    return [...groups]
  }, [links, bodies, body.id])
  const facts: [string, string][] = [
    ['Status', statusLabel[body.status]],
    ...(body.replicas ? [['Replicas', `${body.replicas.ready} of ${body.replicas.desired} ready`] as [string, string]] : []),
    ...(body.cpuCores !== undefined ? [['CPU', cores(body.cpuCores)] as [string, string]] : []),
    ...(body.memoryBytes !== undefined ? [['Memory', bytes(body.memoryBytes)] as [string, string]] : []),
    ...(body.moons.length ? [['Restarts', String(body.restarts)] as [string, string]] : []),
    ...(body.namespace ? [['Namespace', body.namespace] as [string, string]] : []),
    ...(body.createdAt ? [['Created', ago(body.createdAt)] as [string, string]] : []),
    ...body.facts.map((f) => [f.label, f.value] as [string, string]),
  ]
  return (
    <aside className="details" aria-label={`Details of ${body.name}`}>
      <button className="close" onClick={() => set({ details: false })} aria-label="Close details">×</button>
      {body.cpuRatio !== undefined && <Meter label="CPU" ratio={body.cpuRatio} />}
      {body.memoryRatio !== undefined && <Meter label="Memory" ratio={body.memoryRatio} />}
      <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {body.moons.length > 0 && <section><h3>{plural(body.moons.length, 'pod')}</h3><ul>{body.moons.map((m) => (
        <li key={m.id}><StatusDot status={m.status} /><span className="grow">{m.name}{m.nodeId && <small className="on">on {bodies.get(m.nodeId)?.name ?? m.nodeId}</small>}</span><small>{m.memoryBytes !== undefined && bytes(m.memoryBytes)}{m.restarts > 0 && `, ${plural(m.restarts, 'restart')}`}</small></li>
      ))}</ul></section>}
      {body.volumes.length > 0 && <section><h3>Storage</h3><ul>{body.volumes.map((v) => <li key={v.name}><span className="grow">{v.name}{v.source && <small className="on">{v.source.startsWith('//') ? v.source : `disk, class ${v.source}`}</small>}</span><small>{bytes(v.capacityBytes)}{v.shared && ', shared'}</small></li>)}</ul></section>}
      {body.schedules.length > 0 && <section><h3>Scheduled jobs</h3><ul>{body.schedules.map((s) => <li key={s.name}><span className="grow">{s.name}<br /><code>{s.cron}</code></span><small>{s.suspended ? 'suspended' : `last success ${ago(s.lastSuccess)}`}</small></li>)}</ul></section>}
      {related.map(([label, list]) => (
        <section key={label}><h3>{label}</h3><div className="related">{list.map((b) => <button key={b.id} onClick={() => visit(b.id)}><StatusDot status={b.status} />{b.name}</button>)}</div></section>
      ))}
    </aside>
  )
}

function Sheet({ title, children }: { title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const set = useStore((s) => s.set)
  useEffect(() => { ref.current?.showModal(); ref.current?.querySelector('input')?.focus() }, [])
  return (
    <dialog ref={ref} className="sheet" onClose={() => set({ panel: undefined })} onKeyDown={(e) => { if (e.key === 'Escape') e.stopPropagation() }} onClick={(e) => { if (e.target === ref.current) ref.current?.close() }}>
      <div className="sheet-body"><header><h2>{title}</h2><button className="close" aria-label="Close" onClick={() => ref.current?.close()}>×</button></header>{children}</div>
    </dialog>
  )
}

function Themes({ current }: { current: string }) {
  const set = useStore((s) => s.set)
  const crt = useStore((s) => s.crt)
  return (
    <Sheet title="Theme">
      <div className="themes">{themes.map((t) => (
        <button key={t.id} aria-pressed={t.id === current} onClick={() => set({ themeId: t.id })}>
          <svg viewBox="0 0 160 90" aria-hidden="true"><rect width="160" height="90" fill={t.swatch[0]} /><ellipse cx="80" cy="45" rx="56" ry="20" fill="none" stroke={t.swatch[1]} opacity=".5" /><circle cx="80" cy="45" r="17" fill={t.swatch[1]} /><circle cx="128" cy="55" r="6" fill={t.swatch[2]} /></svg>
          <strong>{t.name}</strong><span>{t.blurb}</span>
        </button>
      ))}</div>
      {themes.find((t) => t.id === current)?.Screen && <label className="check"><input type="checkbox" checked={crt} onChange={(e) => set({ crt: e.target.checked })} />CRT screen: scan lines, glow and curved glass</label>}
      <div className="actions"><button className="button ghost" onClick={() => set({ panel: undefined, phase: 'intro' })}>Replay the intro</button></div>
    </Sheet>
  )
}

function Search() {
  const universe = useStore((s) => s.universe)!
  const query = useStore((s) => s.searchQuery)
  const bodies = useStore((s) => s.bodies)
  const { set, visit } = useStore.getState()
  const [index, setIndex] = useState(0)
  const results = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return universe.systems.flatMap((s) => s.bodies.map((real) => {
      const b = bodies.get(real.id) ?? real
      const places = [...new Set(b.moons.flatMap((m) => bodies.get(m.nodeId ?? '')?.name ?? []))]
      const text = `${b.name} ${b.namespace ?? ''} ${b.kind} ${b.description ?? ''} ${b.url ?? ''} ${s.name} ${places.join(' ')} ${statusLabel[b.status]} ${needsAttention(b) ? 'needs attention' : ''} ${b.facts.map((f) => f.value).join(' ')}`.toLowerCase()
      const starts = b.name.toLowerCase().startsWith(words[0] ?? '')
      return { body: b, system: s, place: b.perNode ? 'every node' : places.join(', '), hit: words.every((w) => text.includes(w)), rank: (words.length && starts ? 0 : 2) + (needsAttention(b) ? 0 : 1) }
    })).filter((r) => r.hit).sort((a, b) => a.rank - b.rank || a.body.name.localeCompare(b.body.name)).slice(0, 60)
  }, [universe, bodies, query])
  const go = (i: number) => { const r = results[i]; if (r) visit(r.body.id) }
  return (
    <Sheet title="Find a world">
      <input
        type="search" value={query} placeholder="Name, node, namespace, address or status" aria-label="Search" aria-controls="results"
        onChange={(e) => { set({ searchQuery: e.target.value }); setIndex(0) }}
        onKeyDown={(e) => {
          const move = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
          if (move) {
            e.preventDefault()
            const next = Math.max(0, Math.min(results.length - 1, index + move))
            setIndex(next); document.getElementById(`result-${next}`)?.scrollIntoView({ block: 'nearest' })
          } else if (e.key === 'Enter') go(index)
        }}
      />
      <ul id="results" className="results">
        {results.map(({ body, system, place }, i) => (
          <li key={body.id} id={`result-${i}`}><button data-on={i === index} onClick={() => go(i)} onPointerMove={() => setIndex(i)}><Icon body={body} /><span className="grow">{body.name}<small>{place ? `${system.name}, on ${place}` : system.name}</small></span><StatusDot status={body.status} /><small>{statusLabel[body.status]}</small></button></li>
        ))}
        {!results.length && <li className="empty">Nothing matches “{query}”.</li>}
      </ul>
    </Sheet>
  )
}

function Notices() {
  const notices = useStore((s) => s.notices)
  return <div className="notices" role="status">{notices.map((n) => <NoticeCard key={n.id} {...n} />)}</div>
}

function NoticeCard({ id, bodyId, status, text }: { id: number; bodyId: string; status: Body['status']; text: string }) {
  const { dismiss, visit } = useStore.getState()
  useEffect(() => { const t = setTimeout(() => dismiss(id), 9000); return () => clearTimeout(t) }, [id, dismiss])
  return <button className="notice" onClick={() => { visit(bodyId); dismiss(id) }}><StatusDot status={status} />{text}</button>
}
