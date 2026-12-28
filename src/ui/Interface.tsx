import { stayAwake } from '../core/awake.ts'
import { useEffect, useRef } from 'react'
import { forWalls, toursOf, type TourMode } from '../../shared/rules/tour.ts'
import type { Body } from '../../shared/universe.ts'
import { useAsk } from '../core/ask.ts'
import { useHeadset } from '../core/headset.ts'
import { useSky } from '../core/sky.ts'
import { allViews, useViews } from '../core/views.ts'
import { beside, isBare, openView, useStore } from '../core/store.ts'
import { themeById } from '../themes/index.ts'
import type { Theme } from '../themes/types.ts'
import { Ask } from './Ask.tsx'
import { BoardPanel, BodyPanel, HostPanel, Overview } from './Panels.tsx'
import { asScreen, mayManage } from './Door.tsx'
import { PastBar } from './Past.tsx'
import { PhotoBar } from './Photo.tsx'
import { Search } from './Search.tsx'
import { Settings } from './Settings.tsx'
import { Legend } from './Sheets.tsx'
import { Simulation } from './Simulation.tsx'
import { Keys, WornBar } from './Worn.tsx'
import { TopBar, toggleFull } from './TopBar.tsx'
import { Caption, Hushed, TourBar, TourMenu } from './Tour.tsx'
import { Path, StatusDot, back, on } from './bits.tsx'
import { steadyTaps } from './taps.ts'

/** A tour named in the address starts by itself, once. */
const asked = new URLSearchParams(location.search).get('tour') as TourMode | null
let begun = false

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
  const worn = useHeadset((s) => !!s.on), photo = useStore((s) => s.photo)
  const asking = useAsk((s) => s.open) && !!universe?.assistant
  // A tour and the past need the panel, and answers are about the present.
  const elsewhere = !!tour || past
  useEffect(() => { if (elsewhere) useAsk.getState().show(false) }, [elsewhere])

  useEffect(() => {
    let typed: string[] = []
    const onKey = (e: KeyboardEvent) => {
      const s = useStore.getState()
      if (s.photo !== undefined) { if (e.key === 'Escape') s.set({ photo: undefined }); return }
      typed = [...typed, e.key].slice(-10)
      if (typed.join() === 'ArrowUp,ArrowUp,ArrowDown,ArrowDown,ArrowLeft,ArrowRight,ArrowLeft,ArrowRight,b,a') useSky.getState().add({ kind: 'shower', text: 'Thirty lives. Use them well.' })
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement, steer = s.tour ? s.tourStep : s.step
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) { e.preventDefault(); s.set({ panel: 'search' }) }
      else if (e.key === 'Escape') { if (useAsk.getState().open && !s.panel) useAsk.getState().show(false); else s.up() }
      else if (typing || s.panel || e.metaKey || e.ctrlKey || e.altKey) return
      else if (e.key === 'l' || e.key === '?') s.set({ panel: 'legend' })
      else if (e.key === 'a' && s.universe?.assistant) { e.preventDefault(); useAsk.getState().show(true) }
      else if (e.key === ',') s.set({ panel: 'settings' })
      else if (e.key === 'f') toggleFull()
      else if (e.key === 't') s.set({ panel: 'tour' })
      else if (e.key === 'p' && !s.tour && !asScreen()) { if (s.past) s.toPresent(); else void s.lookBack() }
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
  useEffect(stayAwake, [])

  // `?tour=worlds` starts one by itself, for a screen on the wall.
  useEffect(() => {
    if (!universe || begun) return
    begun = true
    void useViews.getState().load(mayManage()).then(() => {
      const named = new URLSearchParams(location.search).get('view'), view = named && allViews().find((v) => v.id === named)
      if (view) openView(view)
      else if (asked === 'mine') useStore.getState().startTour('mine')
    })
    if (asked && asked !== 'mine' && toursOf(useStore.getState().view.purposes).some((t) => t.id === asked)) useStore.getState().startTour(asked)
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
        // One that has gone round once is over.
        else if (s.repeat && toursOf(s.view.purposes).some((t) => t.id === asked)) s.startTour(asked)
      }, 120000)
    }
    seen()
    for (const s of signs) addEventListener(s, seen, { passive: true, capture: true })
    return () => { clearTimeout(hide); clearTimeout(resume); for (const s of signs) removeEventListener(s, seen, true) }
  }, [])

  if (!universe) {
    return <main className="waiting"><h1>{connection === 'lost' ? 'The server is not answering' : 'Reading the homelab'}</h1><p>{connection === 'lost' ? 'Trying again on its own.' : 'The first reading takes a few seconds.'}</p></main>
  }
  if (photo !== undefined) return <PhotoBar done={photo} />
  return (
    <div className="ui" data-tour={!!tour} data-wall={forWalls(tour?.mode)} data-bare={bare} data-folded={folded} data-past={past}>
      {tour && <Hushed />}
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
      {worn && <><WornBar /><Keys /></>}
      {past && !tour && <PastBar />}
      {tour && <TourBar />}
      {panel === 'search' && <Search />}
      {panel === 'legend' && <Legend groups={theme.legend} />}
      {panel === 'tour' && <TourMenu />}
      {panel === 'settings' && <Settings />}
    </div>
  )
}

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
