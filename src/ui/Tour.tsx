import { useEffect, useState } from 'react'
import { ago, headline, needsAttention, plural } from '../../shared/rules/format.ts'
import { forWalls, stay, toursOf } from '../../shared/rules/tour.ts'
import { storyKept, useStore } from '../core/store.ts'
import { asScreen } from './Door.tsx'
import { day } from './Past.tsx'
import { carried } from './Panels.tsx'
import { YourViews } from './Views.tsx'
import { alone, toggleFull } from './TopBar.tsx'
import { Icon, Path, Sheet, Switch, back, on } from './bits.tsx'

export function TourMenu() {
  // There is a story once something has happened, and none on the screen of a wall.
  const [told, setTold] = useState<boolean>()
  useEffect(() => { let here = true; void storyKept().then(({ story }) => { if (here) setTold(story.length > 0) }); return () => { here = false } }, [])
  const clean = useStore((s) => s.clean), repeat = useStore((s) => s.repeat), pace = useStore((s) => s.pace)
  const { startTour, set } = useStore.getState(), tours = toursOf(useStore((s) => s.view.purposes))
  return (
    <Sheet title="Tour">
      <div className="tours">
      <Switch label="Clean view" note="Only the scene, and a line about each stop. A touch brings back the controls." on={clean} set={(on) => set({ clean: on })} />
      <Switch label="Repeat" note="Begins again at the end. Off, the tour goes round once" on={repeat} set={(on) => set({ repeat: on })} />
      <div className="option"><span className="grow">Pace<small>{`${stay({ bodyId: 'x' }, pace)} seconds at an app, ${Math.round(stay({}, pace))} at a machine`}</small></span>
        <span className="tracks" role="group" aria-label="Pace">{(['slow', 'normal', 'fast'] as const).map((p) => <button key={p} aria-pressed={pace === p} onClick={() => set({ pace: p })}>{p[0].toUpperCase() + p.slice(1)}</button>)}</span></div>
      <YourViews />
      {(['all', 'cluster'] as const).map((g) => <section key={g}><h3>{g === 'all' ? 'The whole homelab' : 'The cluster'}</h3>{tours.filter((t) => t.group === g && t.id !== 'mine' && !(t.id === 'story' && asScreen())).map((t) => <button key={t.id} className="option" disabled={t.id === 'story' && !told} onClick={() => { startTour(t.id); if ((forWalls(t.id) || clean) && !alone && !document.fullscreenElement) toggleFull() }}><span className="grow">{t.name}<small>{t.id === 'story' && told === false ? 'Nothing to tell yet: it needs some days with a few changes.' : t.text}</small></span></button>)}</section>)}
      <section><h3>One purpose</h3><div className="related">{tours.filter((t) => t.group === 'purpose').map((t) => <button key={t.id} className="place" onClick={() => startTour(t.id)}><i className="paint" style={{ background: t.color }} />{t.name}</button>)}</div></section>
      </div>
    </Sheet>
  )
}

/** All that clean view says: where the tour is, and the one thing worth knowing there. A touch brings back the controls. */
export function Caption() {
  const { boardId, bodyId } = useStore((s) => s.focus), view = useStore((s) => s.view), body = useStore((s) => (bodyId ? s.bodies.get(bodyId) : undefined))
  const universe = useStore((s) => s.universe)!, bodies = useStore((s) => s.bodies), lost = useStore((s) => s.connection === 'lost'), note = useStore((s) => s.tour?.note), title = useStore((s) => s.tour?.title), then = useStore((s) => (s.tour?.story ? s.tour.story[s.tour.at] : undefined))
  const idle = useStore((s) => s.idle), [veil, setVeil] = useState(idle)
  // The veil takes the touch that wakes the controls, or it would choose something in the scene. It goes when the finger is up.
  useEffect(() => {
    if (idle) return setVeil(true)
    const t = setTimeout(() => setVeil(false), 400)
    return () => clearTimeout(t)
  }, [idle])
  const board = view.boards.find((b) => b.id === boardId), host = view.host?.id === boardId ? view.host : undefined, trouble = [...bodies.values()].filter(needsAttention).length
  const [name, text] = then ? [then.name ?? universe.title, `${day(then.at)}. ${then.text}`] : title ? [title, note ?? ''] : body ? [body.name, note ?? (needsAttention(body) ? body.statusReason : headline(body))]
    : board ? [board.name, board.tagline] : host ? [host.name, host.status === 'down' ? host.statusReason : `Carries ${carried(view.boards.filter((b) => b.inside))}.`] : [universe.title, trouble ? `${plural(trouble, 'thing')} to look at.` : 'Everything monitored is healthy.']
  return (
    <>
      {veil && <div className="veil" />}
      <p className="caption" key={then ? then.at + then.text : `${boardId}/${bodyId}`} data-then={!!then}>{body && <Icon body={body} />}<b>{name}</b><span>{lost && !then ? `Offline, data from ${ago(universe.generatedAt)}` : text}</span></p>
    </>
  )
}

/** A tour that began by itself has no sound until somebody touches the page. That touch is for the sound alone: it neither stops the tour nor opens anything. */
export function Hushed() {
  const hushed = useStore((s) => s.hushed), [tried, setTried] = useState(false)
  // Once is enough: where no sound can come, the scene must still be reached.
  return hushed && !tried ? <button className="sound" onClick={() => setTried(true)}><span>Touch for sound</span></button> : null
}

export function TourBar() {
  const tour = useStore((s) => s.tour)!, focus = useStore((s) => s.focus), busy = useStore((s) => !!s.panel)
  const clean = useStore((s) => s.clean), repeat = useStore((s) => s.repeat)
  const { tourStep, pauseTour, endTour, set } = useStore.getState()
  const seconds = stay(focus, useStore((s) => s.pace), tour.mode), still = tour.paused || busy, purposes = useStore((s) => s.view.purposes), { name } = toursOf(purposes).find((t) => t.id === tour.mode) ?? { name: 'Tour' }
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
      <span><b>{tour.title ?? name}</b><small>{tour.note ?? (repeat ? 'Repeats' : 'Goes round once')}</small><small>{tour.at + 1} of {tour.count}</small></span>
      <button aria-label="Repeat" aria-pressed={repeat} title="Repeat" onClick={() => set({ repeat: !repeat })}><Path d="M3 8V6.500a2.500 2.500 0 0 1 2.500-2.500H13M10.500 1.500L13 4l-2.500 2.500M13 8v1.500a2.500 2.500 0 0 1-2.500 2.500H3M5.500 9.500L3 12l2.500 2.500" /></button>
      {!tour.story && <button aria-label="Clean view" aria-pressed={clean} title="Clean view (H)" onClick={() => set({ clean: !clean })}><Path d="M1.500 8q6.500-8 13 0-6.500 8-13 0zM8 6a2 2 0 1 0 .01 0z" /></button>}
      <button aria-label="End the tour" title="Esc" onClick={endTour}><Path d="M3 3l10 10M13 3L3 13" /></button>
      {!still && <i key={`${tour.turn}/${seconds}`} style={{ animationDuration: `${seconds}s` }} />}
    </section>
  )
}
