import { about } from '../core/about.ts'
import type { LegendGroup } from '../../shared/theme.ts'
import { piecesOf } from '../core/music.ts'
import { reducedMotion, useStore } from '../core/store.ts'
import { useHeadset } from '../core/headset.ts'
import { themeById, themes } from '../themes/index.ts'
import { Leave, mayManage } from './Door.tsx'
import { Arrow, Facts, Out, Sheet, StatusDot, Switch } from './bits.tsx'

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

const REPO = 'https://github.com/savemosca/homelab-universe'

/** Where About was opened: from the first page there is nothing to go back to. */
let aboutFrom: 'themes' | undefined

export const openAbout = (from?: 'themes') => { aboutFrom = from; useStore.getState().set({ panel: 'about' }) }

export function About() {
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

export function Themes({ current }: { current: string }) {
  const { crt, cruise, themeId, daylight, placed, quality, light, rays, raysGaveUp, upscale, fps, music, track, volume, set } = useStore(), inside = useHeadset((s) => !!s.on), headset = useHeadset((s) => !!s.on || s.able.vr || s.able.ar), { place } = themeById(current)
  return (
    <Sheet title="Appearance" wide>
      {inside && <p className="fine">Another theme or another detail takes you out of the headset. Put it on again to go on.</p>}
      <div className="themes" role="group" aria-label="Theme">{themes.map((t) => (
        <button key={t.id} aria-pressed={t.id === current} onClick={() => set({ themeId: t.id })}>
          <span className="shot" style={{ backgroundColor: t.swatch[0], backgroundImage: `url(${t.preview})` }} />
          <strong>{t.name}</strong><span className="blurb">{t.blurb}</span>
        </button>
      ))}</div>
      <div className="options">
        <Switch label="Day and night" note="Planets turn in the light of their star. The aquarium follows the real sunrise and sunset of your time zone, the other themes the clock" on={daylight} set={(on) => set({ daylight: on })} />
        {themeById(current).Screen && <Switch label="CRT screen" note="Scan lines, glow and curved glass" on={crt} set={(on) => set({ crt: on })} />}
        {themeById(current).cruise && <Switch label="Moving camera" note="Swims along while you touch nothing" on={cruise} set={(on) => set({ cruise: on })} />}
        {headset && place && <Switch label={place.name} note={place.note} on={placed} set={(on) => set({ placed: on })} />}
        <div className="option"><span className="grow">Detail<small>{quality === 'light' ? 'For tablets and older machines' : quality === 'full' ? 'Everything, always' : light ? 'Light here, to keep it smooth' : 'Full here; light where it would not be smooth'}</small></span>
          <span className="tracks" role="group" aria-label="Detail">{([['auto', 'Automatic'], ['full', 'Full'], ['light', 'Light']] as const).map(([id, name]) => <button key={id} aria-pressed={quality === id} onClick={() => set({ quality: id })}>{name}</button>)}</span>
        </div>
        {!inside && <Switch label="Ray tracing" note={raysGaveUp ? 'Turned off: it was not smooth here. Detail on Full keeps it on' : rays && light ? 'Waits for full detail' : 'Soft shadows, dark corners, and light from what shines. For fast graphics chips'} on={rays} set={(on) => set(on && light ? { rays: true, quality: 'full' } : { rays: on })} />}
        {!light && !inside && themeById(themeId).Screen && <div className="option"><span className="grow">Upscaling<small>{upscale === 'performance' ? 'Fastest, but small names on roofs blur' : 'Draws a smaller picture and sharpens it with AMD FSR 1, on graphics of any make'}</small></span>
          <span className="tracks" role="group" aria-label="Upscaling">{([['off', 'Off'], ['quality', 'Quality'], ['performance', 'Performance']] as const).map(([id, name]) => <button key={id} aria-pressed={upscale === id} onClick={() => set({ upscale: id })}>{name}</button>)}</span>
        </div>}
        {!light && !inside && <button className="option" onClick={() => { useStore.getState().endTour(); set({ panel: undefined, photo: 0 }) }}><span className="grow">Take a photo<small>By path tracing: hold the view still and it develops</small></span><Arrow /></button>}
        <Switch label="Frame rate" note="Pictures a second, in the corner" on={fps} set={(on) => set({ fps: on })} />
        <Switch label="Music" note="Changes with what you look at" on={music} set={(on) => set({ music: on })} />
        {music && <div className="option tracks" role="group" aria-label="Piece">{piecesOf(themeId).map((p) => <button key={p.id} aria-pressed={p.id === track} onClick={() => set({ track: p.id })}>{p.name}</button>)}</div>}
        {music && <label className="option"><span className="grow">Volume</span><input type="range" min="0" max="1" step="0.05" value={volume} style={{ '--at': `${volume * 100}%` } as React.CSSProperties} onChange={(e) => set({ volume: Number(e.target.value) })} /></label>}
        <button className="option" onClick={() => { openAbout('themes') }}><span className="grow">About<small>Version {about.version}</small></span><Arrow /></button>
        {mayManage() && <button className="option" onClick={() => set({ panel: 'manage' })}><span className="grow">Management<small>Screens on a wall, logins, and how the map itself is doing</small></span><Arrow /></button>}
        <button className="option" onClick={() => set({ panel: undefined, phase: 'intro' })}><span className="grow">Replay the intro</span><Arrow /></button>
      </div>
    </Sheet>
  )
}
