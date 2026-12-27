import { useSky } from '../core/sky.ts'
import { pieces } from '../core/music.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Body } from '../../shared/universe.ts'
import type { Board } from '../../shared/rules/arrange.ts'
import { ago, aside, bytes, cores, daysLeft, expiring, fullness, headline, needsAttention, percent, plural, statusLabel } from '../../shared/rules/format.ts'
import type { Effect, Impact } from '../../shared/rules/impact.ts'
import { lenses } from '../../shared/rules/lens.ts'
import { steadyTaps } from './taps.ts'
import { useAsk } from '../core/ask.ts'
import { sharesOn } from '../../shared/rules/gpu.ts'
import { Ask, AskHere, Beacon, useDesk } from './Ask.tsx'
import { Leave } from './Door.tsx'
import { Reveal, useGlide } from './Reveal.tsx'
import { SinceVisit, TodoList } from './Todo.tsx'
import { faultsOf } from '../../shared/rules/cause.ts'
import { planFor } from '../../shared/rules/plan.ts'
import { spareReserve } from '../../shared/rules/todo.ts'
import { PastBar } from './Past.tsx'
import { BodyPicture } from './Icon.tsx'
import { beside, bySize, isBare, restartedToday, useStore, type Filter } from '../core/store.ts'
import { stay, toursOf, type TourMode } from '../../shared/rules/tour.ts'
import { themeById, themes } from '../themes/index.ts'
import type { LegendGroup } from '../../shared/theme.ts'
import type { Theme } from '../themes/types.ts'

/** Written into the page when it is built, see vite.config.ts. */
declare const __ABOUT__: { version: string; commit: string; built: string }
const about = __ABOUT__

const Arrow = () => <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>

const Icon = ({ body }: { body: Body }) => <BodyPicture className="icon" body={body}><span className="icon letter" aria-hidden="true">{body.name[0]}</span></BodyPicture>

const StatusDot = ({ status }: { status: Body['status'] }) => <i className="dot" data-status={status} />

export function Interface({ theme }: { theme: Theme }) {
  const universe = useStore((s) => s.universe)
  const connection = useStore((s) => s.connection)
  const { boardId, bodyId } = useStore((s) => s.focus)
  const board = useStore((s) => s.view.boards.find((b) => b.id === s.focus.boardId))
  const host = useStore((s) => (s.view.host && s.view.host.id === s.focus.boardId ? s.view.host : undefined))
  const body = useStore((s) => (s.focus.bodyId ? s.bodies.get(s.focus.bodyId) : undefined))
  const impact = useStore((s) => s.impact)
  const panel = useStore((s) => s.panel), folded = useStore((s) => s.folded)
  const past = useStore((s) => !!s.past)
  const tour = useStore((s) => s.tour), bare = useStore(isBare)
  const asking = useAsk((s) => s.open) && !!universe?.assistant
  // A tour and the past need the panel, and answers are about the present.
  const elsewhere = !!tour || past
  useEffect(() => { if (elsewhere) useAsk.getState().show(false) }, [elsewhere])

  useEffect(() => {
    let typed: string[] = []
    const onKey = (e: KeyboardEvent) => {
      const s = useStore.getState()
      typed = [...typed, e.key].slice(-10)
      if (typed.join() === 'ArrowUp,ArrowUp,ArrowDown,ArrowDown,ArrowLeft,ArrowRight,ArrowLeft,ArrowRight,b,a') useSky.getState().add({ kind: 'shower', text: 'Thirty lives. Use them well.' })
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement, steer = s.tour ? s.tourStep : s.step
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) { e.preventDefault(); s.set({ panel: 'search' }) }
      else if (e.key === 'Escape') { if (useAsk.getState().open && !s.panel) useAsk.getState().show(false); else s.up() }
      else if (typing || s.panel || e.metaKey || e.ctrlKey || e.altKey) return
      else if (e.key === 'l' || e.key === '?') s.set({ panel: 'legend' })
      else if (e.key === 'a' && s.universe?.assistant) { e.preventDefault(); useAsk.getState().show(true) }
      else if (e.key === 'f') toggleFull()
      else if (e.key === 't') s.set({ panel: 'tour' })
      else if (e.key === ' ' && s.tour && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); s.pauseTour(!s.tour.paused) }
      else if (e.key === 'h' && s.tour) s.set({ clean: !s.clean })
      else if (e.key === 'm') s.set({ music: !s.music })
      else if (e.key === 'ArrowRight') steer(1)
      else if (e.key === 'ArrowLeft') steer(-1)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  useEffect(steadyTaps, [])

  // `?tour=worlds` starts one by itself, for a screen on the wall.
  useEffect(() => {
    if (!universe || begun) return
    begun = true
    if (asked && toursOf(useStore.getState().view.purposes).some((t) => t.id === asked)) useStore.getState().startTour(asked)
  }, [universe])
  // Controls and pointer hide while nobody is there. A page opened for a tour goes back to it after two minutes.
  useEffect(() => {
    const signs = ['pointermove', 'pointerdown', 'wheel', 'keydown'] as const
    let hide: ReturnType<typeof setTimeout>, resume: ReturnType<typeof setTimeout>
    const seen = () => {
      document.documentElement.removeAttribute('data-idle')
      if (useStore.getState().idle) useStore.setState({ idle: false })
      clearTimeout(hide); clearTimeout(resume)
      hide = setTimeout(() => { document.documentElement.setAttribute('data-idle', ''); useStore.setState({ idle: true }) }, 4000)
      if (asked) resume = setTimeout(() => {
        const s = useStore.getState()
        if (s.panel) s.set({ panel: undefined })
        if (s.tour) s.pauseTour(false)
        else if (toursOf(s.view.purposes).some((t) => t.id === asked)) s.startTour(asked)
      }, 120000)
    }
    seen()
    for (const s of signs) addEventListener(s, seen, { passive: true, capture: true })
    return () => { clearTimeout(hide); clearTimeout(resume); for (const s of signs) removeEventListener(s, seen, true) }
  }, [])

  if (!universe) {
    return <main className="waiting"><h1>{connection === 'lost' ? 'The server is not answering' : 'Reading the homelab'}</h1><p>{connection === 'lost' ? 'Trying again on its own.' : 'The first reading takes a few seconds.'}</p></main>
  }
  return (
    <div className="ui" data-tour={!!tour} data-wall={tour?.mode === 'wall'} data-bare={bare} data-folded={folded} data-past={past}>
      {bare && <Caption />}
      {!bare && <TopBar board={board} body={body} />}
      {!bare && <main className="panel" data-asking={asking}>
        {asking ? <Ask /> : <>
        <Fold folded={folded} />
        {impact && <Simulation impact={impact} compact={!!board || !!host} />}
        {(board || host) && <Moves up={body && board ? board.name : universe.title} />}
        <div className="panel-body" key={bodyId ?? boardId ?? 'all'}>
          {body ? <BodyPanel body={body} /> : board ? <BoardPanel board={board} /> : host ? <HostPanel host={host} /> : !impact && <Overview />}
        </div>
        </>}
      </main>}
      {!bare && <Notices />}
      {!bare && <SkyNote />}
      {past && !tour && <PastBar />}
      {tour && <TourBar />}
      {panel === 'search' && <Search />}
      {panel === 'legend' && <Legend groups={theme.legend} />}
      {panel === 'tour' && <TourMenu />}
      {panel === 'about' && <About />}
      {panel === 'themes' && <Themes current={theme.id} />}
    </div>
  )
}

const Path = ({ d }: { d: string }) => <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.7" /></svg>
const back = 'M10 3L5 8l5 5', on = 'M6 3l5 5-5 5'

/** Only on a phone held upright: takes the panel down, by a tap or a pull, and brings it back. */
function Fold({ folded }: { folded: boolean }) {
  const from = useRef<number>(undefined), { set } = useStore.getState()
  return (
    <button
      className="fold" aria-label={folded ? 'Open the panel' : 'Fold the panel'} aria-expanded={!folded}
      onPointerDown={(e) => { from.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId) }}
      onPointerUp={(e) => { const by = e.clientY - (from.current ?? e.clientY); if (Math.abs(by) > 16) { set({ folded: by > 0 }); from.current = undefined } }}
      onClick={(e) => { if (from.current !== undefined || !e.detail) set({ folded: !folded }) }}
    />
  )
}

/** Out of here, and on to what is beside it. */
function Moves({ up }: { up: string }) {
  const view = useStore((s) => s.view), focus = useStore((s) => s.focus), { travel } = useStore.getState()
  const go = (by: 1 | -1) => {
    const next = beside({ view, focus }, by)
    return next && <button aria-label={`${by > 0 ? 'Next' : 'Previous'}: ${next.name}`} title={`${next.name} (${by > 0 ? '→' : '←'})`} onClick={() => travel(next.focus)}><Path d={by > 0 ? on : back} /></button>
  }
  return <nav className="moves" aria-label="Move"><button className="out" title="Esc, or a click on empty space" onClick={() => travel(focus.bodyId ? { boardId: focus.boardId } : {})}><Path d={back} />{up}</button>{go(-1)}{go(1)}</nav>
}

function TourMenu() {
  const clean = useStore((s) => s.clean)
  const { startTour, set } = useStore.getState(), tours = toursOf(useStore((s) => s.view.purposes))
  return (
    <Sheet title="Tour">
      <div className="tours">
      <Switch label="Clean view" note="Only the scene, and a line about each stop. A touch brings back the controls." on={clean} set={(on) => set({ clean: on })} />
      {(['all', 'cluster'] as const).map((g) => <section key={g}><h3>{g === 'all' ? 'The whole homelab' : 'The cluster'}</h3>{tours.filter((t) => t.group === g).map((t) => <button key={t.id} className="option" onClick={() => { startTour(t.id); if ((t.id === 'wall' || clean) && !alone && !document.fullscreenElement) toggleFull() }}><span className="grow">{t.name}<small>{t.text}</small></span><small>{t.loop ? 'repeats' : 'ends'}</small></button>)}</section>)}
      <section><h3>One purpose</h3><div className="related">{tours.filter((t) => t.group === 'purpose').map((t) => <button key={t.id} className="place" onClick={() => startTour(t.id)}><i className="paint" style={{ background: t.color }} />{t.name}</button>)}</div></section>
      </div>
    </Sheet>
  )
}

/** All that clean view says: where the tour is, and the one thing worth knowing there. A touch brings back the controls. */
function Caption() {
  const { boardId, bodyId } = useStore((s) => s.focus), view = useStore((s) => s.view), body = useStore((s) => (bodyId ? s.bodies.get(bodyId) : undefined))
  const universe = useStore((s) => s.universe)!, bodies = useStore((s) => s.bodies), lost = useStore((s) => s.connection === 'lost'), note = useStore((s) => s.tour?.note)
  const idle = useStore((s) => s.idle), [veil, setVeil] = useState(idle)
  // The veil takes the touch that wakes the controls, or it would choose something in the scene. It goes when the finger is up.
  useEffect(() => {
    if (idle) return setVeil(true)
    const t = setTimeout(() => setVeil(false), 400)
    return () => clearTimeout(t)
  }, [idle])
  const board = view.boards.find((b) => b.id === boardId), host = view.host?.id === boardId ? view.host : undefined, trouble = [...bodies.values()].filter(needsAttention).length
  const [name, text] = body ? [body.name, note ?? (needsAttention(body) ? body.statusReason : headline(body))]
    : board ? [board.name, board.tagline] : host ? [host.name, host.status === 'down' ? host.statusReason : `Carries ${carried(view.boards.filter((b) => b.inside))}.`] : [universe.title, trouble ? `${plural(trouble, 'thing')} to look at.` : 'Everything monitored is healthy.']
  return (
    <>
      {veil && <div className="veil" />}
      <p className="caption" key={`${boardId}/${bodyId}`}>{body && <Icon body={body} />}<b>{name}</b><span>{lost ? `Offline, data from ${ago(universe.generatedAt)}` : text}</span></p>
    </>
  )
}

/** Opened from the home screen of a tablet there are no bars to get rid of. */
const alone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true

const asked = new URLSearchParams(location.search).get('tour') as TourMode | null
let begun = false

function LookBack() {
  const past = useStore((s) => !!s.past), [empty, setEmpty] = useState(false)
  return past ? null : <button className="button ghost" onClick={() => void useStore.getState().lookBack().then((ok) => setEmpty(!ok))}>{empty ? 'Nothing kept yet' : 'Look back'}</button>
}

function TourBar() {
  const tour = useStore((s) => s.tour)!, focus = useStore((s) => s.focus), busy = useStore((s) => !!s.panel)
  const clean = useStore((s) => s.clean)
  const { tourStep, pauseTour, endTour, set } = useStore.getState()
  const seconds = stay(focus), still = tour.paused || busy, purposes = useStore((s) => s.view.purposes), { name, loop } = toursOf(purposes).find((t) => t.id === tour.mode) ?? { name: 'Tour', loop: true }
  useEffect(() => {
    if (still) return
    const t = setTimeout(() => tourStep(1), seconds * 1000)
    return () => clearTimeout(t)
  }, [tour.turn, still, seconds, tourStep])
  // Whoever takes hold of the scene wants to look around.
  useEffect(() => {
    const hold = (e: PointerEvent) => { if (e.target instanceof HTMLCanvasElement) pauseTour(true) }
    addEventListener('pointerdown', hold, true)
    return () => removeEventListener('pointerdown', hold, true)
  }, [pauseTour])
  // On a wall the screen stays on.
  useEffect(() => {
    if (tour.paused || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined, over = false
    const take = () => { if (!document.hidden) void navigator.wakeLock.request('screen').then((l) => { if (over) void l.release(); else lock = l }, () => {}) }
    take()
    document.addEventListener('visibilitychange', take)
    return () => { over = true; document.removeEventListener('visibilitychange', take); void lock?.release() }
  }, [tour.paused])
  return (
    <section className="tour" aria-label="Tour" data-paused={tour.paused}>
      <button aria-label="Previous stop" onClick={() => tourStep(-1)}><Path d={back} /></button>
      <button aria-label={tour.paused ? 'Go on' : 'Pause'} title="Space" onClick={() => pauseTour(!tour.paused)}><Path d={tour.paused ? 'M5 3l7 5-7 5z' : 'M5.500 3v10M10.500 3v10'} /></button>
      <button aria-label="Next stop" onClick={() => tourStep(1)}><Path d={on} /></button>
      <span><b>{name}</b><small>{tour.note ?? (loop ? 'Repeats' : 'Ends at the start')}</small><small>{tour.at + 1} of {tour.count}</small></span>
      <button aria-label="Clean view" aria-pressed={clean} title="Clean view (H)" onClick={() => set({ clean: !clean })}><Path d="M1.500 8q6.500-8 13 0-6.500 8-13 0zM8 6a2 2 0 1 0 .01 0z" /></button>
      <button aria-label="End the tour" title="Esc" onClick={endTour}><Path d="M3 3l10 10M13 3L3 13" /></button>
      {!still && <i key={`${tour.turn}/${seconds}`} style={{ animationDuration: `${seconds}s` }} />}
    </section>
  )
}

const toggleFull = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})
/** Not on iPhones, which allow it for films only. */
function FullScreen() {
  const [on, setOn] = useState(!!document.fullscreenElement)
  useEffect(() => {
    const look = () => setOn(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', look)
    return () => document.removeEventListener('fullscreenchange', look)
  }, [])
  if (!document.fullscreenEnabled || alone) return null
  return <button className="chip" onClick={toggleFull} aria-label="Full screen" aria-pressed={on} title="Full screen (F)"><svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d={on ? 'M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4' : 'M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4'} fill="none" stroke="currentColor" strokeWidth="1.7" /></svg></button>
}

function TopBar({ board, body }: { board?: Board; body?: Body }) {
  const { title, mode, sources, generatedAt, assistant: asks } = useStore((s) => s.universe)!, asking = useAsk((s) => s.open)
  const host = useStore((s) => s.view.host)
  const connection = useStore((s) => s.connection)
  const music = useStore((s) => s.music)
  const { travel, set } = useStore.getState()
  const broken = sources.filter((s) => !s.ok)
  const atHost = useStore((s) => !!host && s.focus.boardId === host.id)
  return (
    <header className="top">
      <nav className="path" aria-label="Where you are">
        <button onClick={() => travel({})} aria-current={!board && !atHost}><b>{title}</b>{mode === 'demo' && <em>demo</em>}</button>
        {/* On a phone this is the arrow back, and goes where the one in the panel goes. */}
        {host && (atHost || board?.inside) && <button onClick={() => travel(matchMedia('(max-width: 759px) and (orientation: portrait)').matches ? {} : { boardId: host.id })} aria-current={atHost}>{host.name}</button>}
        {board && <button onClick={() => travel({ boardId: board.id })} aria-current={!body}>{board.name}</button>}
        {body && <span aria-current="true">{body.name}</span>}
      </nav>
      <div className="tools">
        {(connection === 'lost' || broken.length > 0) && (
          <span className="chip warn" title={broken.map((s) => `${s.name}: ${s.message ?? 'not available'}`).join('\n')}>
            {connection === 'lost' ? `Offline, data from ${ago(generatedAt)}` : broken[0].id === 'vsphere' ? `vSphere ${broken[0].message}` : `${broken[0].name} not answering`}
          </span>
        )}
        <button className="chip" onClick={() => set({ music: !music })} aria-label="Music" aria-pressed={music}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d={music ? 'M2 6h3l4-3.500v11L5 10H2zM11 5.500a3.500 3.500 0 0 1 0 5M12.800 3.500a6.300 6.300 0 0 1 0 9' : 'M2 6h3l4-3.500v11L5 10H2zM11.500 6l4 4M15.500 6l-4 4'} fill="none" stroke="currentColor" strokeWidth="1.5" /></svg></button>
        {asks && <button className="chip" onClick={() => useAsk.getState().show(!asking)} aria-label="Ask" aria-pressed={asking} title="Ask (A)"><Beacon /><span className="wide">Ask</span></button>}
        <button className="chip" onClick={() => set({ panel: 'search' })} aria-label="Search"><svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M11 11l4 4M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10z" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg><span className="wide">Search</span></button>
        <button className="chip roomy" onClick={() => set({ panel: 'tour' })} aria-label="Tour" title="Tour (T)"><Path d="M4 2.500l9 5.500-9 5.500z" /><span className="wide">Tour</span></button>
        <button className="chip" onClick={() => set({ panel: 'legend' })} aria-label="Legend"><svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M1.500 3.500h2M1.500 8h2M1.500 12.500h2M6.500 3.500h8M6.500 8h8M6.500 12.500h8" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg><span className="wide">Legend</span></button>
        <button className="chip" onClick={() => set({ panel: 'themes' })} aria-label="Appearance"><span className="wide">Appearance</span><i className="swatch" aria-hidden="true" /></button>
        <FullScreen />
      </div>
    </header>
  )
}

/** `quiet`: nearly full is not a fault. */
function Meter({ label, ratio, note, quiet }: { label: string; ratio: number; note?: string; quiet?: boolean }) {
  return <div className="meter"><span>{label}</span><span>{note && <small>{note}</small>}{percent(ratio)}</span><i style={{ width: percent(Math.min(1, ratio)) }} data-high={!quiet && ratio > 0.85} /></div>
}

function Overview() {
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
  const later = all.filter((b) => b.update).length, scan = useStore((s) => s.universe?.scan)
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
      <SinceVisit />
      <TodoList />
      <div className="lenses" role="radiogroup" aria-label="Colour by">{lenses.map((l) => <button key={l.id} role="radio" aria-checked={l.id === lens} title={l.text} onClick={() => colourBy(l.id)}>{l.name}</button>)}</div>
      <Reveal open={lens !== 'purpose'}><p className="fine">{lenses.find((l) => l.id === said)!.text}</p></Reveal>
      <div ref={rows} className="purposes" role="group" aria-label="Highlight a group">
        {groups.map((p) => <span key={`${lens} ${p.id}`} className="row">{chip({ group: p.id }, <><i className="paint" style={{ background: p.color }} /><span className="grow">{p.name}</span><small>{p.bytes > 0 && bytes(p.bytes)}</small><small className="n">{p.count}</small></>)}</span>)}
        {later > 0 && chip('updates', <><i className="paint hollow" /><span className="grow">Updates waiting</span><small className="n">{later}</small></>)}
        {restarted > 0 && chip('restarted', <><i className="paint hollow" /><span className="grow">Restarted in the last 24 hours</span><small className="n">{restarted}</small></>)}
      </div>
      <div className="actions">{host && <button className="button" onClick={() => simulate(host.id)}>What if {host.name} stops?</button>}<button className="button ghost" onClick={() => set({ panel: 'tour' })}>Take a tour</button><LookBack /></div>
      {scan && <p className="fine">{plural(scan.images, 'image')} looked at for security holes {ago(scan.at)}{scan.failed > 0 && `, ${scan.failed} could not be read`}.</p>}
      {!!streakDays && <p className="fine">{plural(streakDays, 'whole day')} without a break in the readings{streakDays >= 100 && ', or more'}.</p>}
      <button className="version" onClick={() => { aboutFrom = undefined; set({ panel: 'about' }) }}>Version {about.version}</button>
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

/** The physical machine: what is on it, and what depends on it. */
/** What runs on the physical machine, in words. */
const carried = (inside: Board[]) => {
  const carry = inside.filter((b) => b.kind === 'node'), nodes = carry.filter((b) => b.machine?.kind === 'node').length, busy = carry.length - nodes, vms = inside.find((b) => b.kind === 'host')?.tiles.length
  return [nodes && plural(nodes, 'Kubernetes node'), busy && plural(busy, 'machine with apps', 'machines with apps'), vms && plural(vms, 'other virtual machine')].filter(Boolean).join(' and ')
}

function HostPanel({ host }: { host: Body }) {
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

function BoardPanel({ board }: { board: Board }) {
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
      {machine?.reservedBytes !== undefined && machine.status !== 'down' && <Meter label="Reserved" ratio={machine.reservedBytes / board.capacity!} note={`${bytes(Math.max(0, board.capacity! - machine.reservedBytes))} left to give`} quiet />}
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

const Facts = ({ rows }: { rows: [string, React.ReactNode][] }) => <dl className="facts">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>

const Place = ({ body }: { body: Body }) => <button className="place" onClick={() => useStore.getState().visit(body.id)}><StatusDot status={body.status} />{body.name}</button>

function BodyPanel({ body }: { body: Body }) {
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

const effects: [Exclude<Effect, 'cut'>, string, string][] = [
  ['stops', 'Would stop', 'stop'], ['restarts', 'Would restart on another node', 'restart on another node'], ['fewer', 'Would lose a copy and go on', 'go on with fewer copies'],
  ['address', 'Would go on, but nobody could open them', 'lose their address'], ['misses', 'Would miss something they call', 'miss something they call'],
]

function Simulation({ impact, compact }: { impact: Impact; compact: boolean }) {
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

/** `back`: the sheet that this one was opened from. Esc goes there; the cross and the space around close everything. */
function Sheet({ title, wide, back: before, children }: { title: string; wide?: boolean; back?: { name: string; go: () => void }; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const set = useStore((s) => s.set)
  useEffect(() => { ref.current?.showModal(); ref.current?.querySelector<HTMLInputElement>('input[type=search]')?.focus() }, [])
  return (
    <dialog ref={ref} className={wide ? 'sheet broad' : 'sheet'} onClose={() => { if (useStore.getState().panel) set({ panel: undefined }) }} onKeyDown={(e) => { if (e.key !== 'Escape') return; e.stopPropagation(); if (before) { e.preventDefault(); before.go() } }} onClick={(e) => { if (e.target === ref.current) ref.current?.close() }}>
      <div className="sheet-body"><header>{before && <button className="link before" onClick={before.go}><Path d={back} />{before.name}</button>}<h2>{title}</h2><button className="close" aria-label="Close" onClick={() => ref.current?.close()}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg></button></header>{children}</div>
    </dialog>
  )
}

function Switch({ label, note, on, set }: { label: string; note: string; on: boolean; set: (on: boolean) => void }) {
  return <button role="switch" aria-checked={on} className="option" onClick={() => set(!on)}><span className="grow">{label}<small>{note}</small></span><i className="switch" /></button>
}

const moves = matchMedia('(hover: none)').matches ? [
  ['Tap', 'Opens a machine, then an app on it.'],
  ['Tap on empty space', 'One step out: from the app to its machine, from the machine to everything.'],
  ['Drag', 'Turns the chosen planet, or moves the view.'],
  ['Two fingers', 'Closer or further away.'],
  ['The bar on top of the panel', 'On a phone held upright, folds the panel and brings it back.'],
] : [
  ['Click', 'Opens a machine, then an app on it.'],
  ['Click on empty space, or Esc', 'One step out: from the app to its machine, from the machine to everything.'],
  ['← and →', 'The next app on the same machine, or the next machine.'],
  ['Drag', 'Turns the chosen planet, or moves the view.'],
  ['H', 'During a tour, hides everything but the scene.'],
  ['/', 'Finds anything by name, address or status.'],
  ['A', 'Asks a question, where a language model is connected.'],
  ['T, then Space', 'Starts a tour; pauses it.'],
  ['F and M', 'Full screen; music.'],
  ['To do', 'In the overview. Opens why and how, and lights up on the map what it is about.'],
  ['Look back', 'In the overview. Goes back over the last day, week or month; marks on the line are changes, red when something went down.'],
]

const marks = [['worker', 'Does the work in the background'], ['api', 'Answers other programs'], ['schedule', 'Starts work at set times'], ['webhook', 'Is called when something happens'], ['metrics', 'Measures'], ['alert', 'Warns'], ['setup', 'Prepares the rest'], ['control', 'Steers the rest'], ['agent', 'Runs on every machine'], ['server', 'The server behind it'], ['auth', 'Checks who comes in'], ['search', 'Indexes and finds'], ['sync', 'Passes data on'], ['clean', 'Tidies up'], ['sandbox', 'Closed off, to try things']]

function Legend({ groups }: { groups: LegendGroup[] }) {
  return (
    <Sheet title="Legend" wide>
      <section className="signs"><h3>Getting around</h3><dl className="keys">{moves.map(([key, text]) => <div key={key}><dt>{key}</dt><dd>{text}</dd></div>)}</dl></section>
      <section className="signs"><h3>Marks on icons</h3><p className="fine">A part has the icon of its product and a mark for what it does. A database is marked with its own logo.</p><ul className="marks">{marks.map(([m, text]) => <li key={m}><img src={`/icons/parts/${m}.svg`} alt="" />{text}</li>)}</ul></section>
      {groups.map((g) => (
        <section className="signs" key={g.title}>
          <h3>{g.title}</h3>
          <dl>{g.signs.map((s) => (
            <div key={s.name}>
              <svg viewBox="0 0 40 24" aria-hidden="true">{s.art.map(([d, color, line], i) => <path key={i} d={d} {...(line ? { fill: 'none', stroke: color, strokeWidth: line, strokeLinecap: 'round' } : { fill: color })} />)}</svg>
              <dt>{s.name}</dt><dd>{s.text}</dd>
            </div>
          ))}</dl>
        </section>
      ))}
    </Sheet>
  )
}

const REPO = 'https://github.com/savemosca/homelab-universe'
const Out = ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to} target="_blank" rel="noreferrer">{children}</a>

/** Where About was opened: from the first page there is nothing to go back to. */
let aboutFrom: 'themes' | undefined
function About() {
  const { mode, generatedAt, sources } = useStore((s) => s.universe!)
  const light = useStore((s) => s.light), open = useStore((s) => s.connection === 'open')
  const built = new Date(about.built).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <Sheet title="About" back={aboutFrom === 'themes' ? { name: 'Appearance', go: () => useStore.getState().set({ panel: 'themes' }) } : undefined}>
      <p className="lead">Homelab universe is a live map of a homelab: what runs, where it runs, and what stops when a machine does. It only reads, and changes nothing.</p>
      <Facts rows={[
        ['Version', <><Out to={`${REPO}/releases/tag/v${about.version}`}>{about.version}</Out>{about.commit && <span className="quiet">commit <Out to={`${REPO}/commit/${about.commit}`}>{about.commit}</Out></span>}</>],
        ['Built', built],
        ['Author', <Out to="https://github.com/savemosca">savemosca</Out>],
        ['Source', <Out to={REPO}>{REPO.slice(8)}</Out>],
        ['Licence', <Out to={`${REPO}/blob/main/LICENSE`}>AGPL-3.0-or-later</Out>],
      ]} />
      <Leave />
      <h3>Data</h3>
      <ul className="rows">{sources.map((s) => <li key={s.id}><StatusDot status={s.ok ? 'healthy' : 'down'} /><span className="grow">{s.name}{s.message && <small>{s.message}</small>}</span><small>{s.ok ? 'answering' : 'not answering'}</small></li>)}</ul>
      <p className="fine">{mode === 'demo' ? 'These are invented data.' : open ? `Last reading at ${new Date(generatedAt).toLocaleTimeString('en-GB')}.` : 'The server is not answering.'} Detail is {light ? 'light' : 'full'}.</p>
      <h3>Made with</h3>
      <p className="fine">
        <Out to="https://threejs.org">three.js</Out>, <Out to="https://r3f.docs.pmnd.rs">React Three Fiber</Out>, <Out to="https://react.dev">React</Out> and <Out to="https://fastify.dev">Fastify</Out>. Icons from <Out to="https://dashboardicons.com">Dashboard Icons</Out>, <Out to="https://selfh.st/icons/">selfh.st</Out>, <Out to="https://simpleicons.org">Simple Icons</Out> and <Out to="https://pictogrammers.com/library/mdi/">Material Design Icons</Out>; logos belong to their owners. Type: Figtree and IBM Plex Mono, SIL Open Font License. The music is played by the page itself, note by note.
      </p>
    </Sheet>
  )
}

function Themes({ current }: { current: string }) {
  const { crt, quality, light, music, track, volume, set } = useStore()
  return (
    <Sheet title="Appearance" wide>
      <div className="themes" role="group" aria-label="Theme">{themes.map((t) => (
        <button key={t.id} aria-pressed={t.id === current} onClick={() => set({ themeId: t.id })}>
          <span className="shot" style={{ backgroundColor: t.swatch[0], backgroundImage: `url(${t.preview})` }} />
          <strong>{t.name}</strong><span className="blurb">{t.blurb}</span>
        </button>
      ))}</div>
      <div className="options">
        {themeById(current).Screen && <Switch label="CRT screen" note="Scan lines, glow and curved glass" on={crt} set={(on) => set({ crt: on })} />}
        <div className="option"><span className="grow">Detail<small>{quality === 'light' ? 'For tablets and older machines' : quality === 'full' ? 'Everything, always' : light ? 'Light here, to keep it smooth' : 'Full here; light where it would not be smooth'}</small></span>
          <span className="tracks" role="group" aria-label="Detail">{([['auto', 'Automatic'], ['full', 'Full'], ['light', 'Light']] as const).map(([id, name]) => <button key={id} aria-pressed={quality === id} onClick={() => set({ quality: id })}>{name}</button>)}</span>
        </div>
        <Switch label="Music" note="Changes with what you look at" on={music} set={(on) => set({ music: on })} />
        {music && <div className="option tracks" role="group" aria-label="Piece">{pieces.map((p) => <button key={p.id} aria-pressed={p.id === track} onClick={() => set({ track: p.id })}>{p.name}</button>)}</div>}
        {music && <label className="option"><span className="grow">Volume</span><input type="range" min="0" max="1" step="0.05" value={volume} style={{ '--at': `${volume * 100}%` } as React.CSSProperties} onChange={(e) => set({ volume: Number(e.target.value) })} /></label>}
        <button className="option" onClick={() => { aboutFrom = 'themes'; set({ panel: 'about' }) }}><span className="grow">About<small>Version {about.version}</small></span><Arrow /></button>
        <button className="option" onClick={() => set({ panel: undefined, phase: 'intro' })}><span className="grow">Replay the intro</span><Arrow /></button>
      </div>
    </Sheet>
  )
}

function Search() {
  const bodies = useStore((s) => s.bodies)
  const systems = useStore((s) => s.universe!.systems)
  const { visit } = useStore.getState()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const results = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    const purpose = new Map(systems.map((s) => [s.id, s.name]))
    return [...bodies.values()].map((b) => {
      const names = [...new Set(b.moons.flatMap((m) => bodies.get(m.nodeId ?? '')?.name ?? []))]
      const place = b.perNode ? 'every node' : names.join(', ')
      const text = `${b.name} ${b.namespace ?? ''} ${b.kind} ${b.description ?? ''} ${b.url ?? ''} ${purpose.get(b.systemId)} ${place} ${statusLabel[b.status]} ${b.volumes.map((v) => v.source).join(' ')} ${b.facts.map((f) => f.value).join(' ')}`.toLowerCase()
      return { body: b, place: place ? `on ${place}` : purpose.get(b.systemId), hit: words.every((w) => text.includes(w)), rank: (words.length && b.name.toLowerCase().startsWith(words[0]) ? 0 : 2) + (needsAttention(b) ? 0 : 1) }
    }).filter((r) => r.hit).sort((a, b) => a.rank - b.rank || a.body.name.localeCompare(b.body.name)).slice(0, 60)
  }, [bodies, systems, query])
  const go = (i: number) => { const r = results[i]; if (r) visit(r.body.id) }
  return (
    <Sheet title="Find">
      <input
        type="search" value={query} placeholder="Name, node, share, address or status" aria-label="Search" aria-controls="results"
        onChange={(e) => { setQuery(e.target.value); setIndex(0) }}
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
        {results.map(({ body, place }, i) => (
          <li key={body.id} id={`result-${i}`}><button data-on={i === index} onClick={() => go(i)} onPointerMove={() => setIndex(i)}><Icon body={body} /><span className="grow">{body.name}<small>{place}</small></span><StatusDot status={body.status} /><small>{statusLabel[body.status]}</small></button></li>
        ))}
        {!results.length && <li className="empty">{query.trim() === '42' ? 'That is the answer. What was the question?' : `Nothing matches “${query}”.`}</li>}
      </ul>
    </Sheet>
  )
}

function Notices() {
  const notices = useStore((s) => s.notices)
  return <div className="notices" role="status">{notices.map((n) => <NoticeCard key={n.id} {...n} />)}</div>
}

/** A word on what passes in the sky, for those who wonder. */
function SkyNote() {
  const event = useSky((s) => s.event), overview = useStore((s) => !s.focus.boardId && !s.panel && s.phase === 'explore'), here = useStore((s) => !!themeById(s.themeId).sky)
  if (!event || !here || (!overview && (event.kind === 'probe' || event.kind === 'alignment'))) return null
  const { bodyId, text, id } = event
  return bodyId ? <button className="sky-note" key={id + text} onClick={() => useStore.getState().visit(bodyId)}>{text}</button> : <p className="sky-note" key={id + text}>{text}</p>
}

function NoticeCard({ id, bodyId, status, text }: { id: number; bodyId: string; status: Body['status']; text: string }) {
  const { dismiss, visit } = useStore.getState()
  useEffect(() => { const t = setTimeout(() => dismiss(id), 9000); return () => clearTimeout(t) }, [id, dismiss])
  return <button className="notice" onClick={() => { visit(bodyId); dismiss(id) }}><StatusDot status={status} />{text}</button>
}
