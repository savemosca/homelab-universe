import { useState, type FormEvent } from 'react'
import { encode } from 'uqr'
import type { Management, Screen } from '../../shared/manage.ts'
import { ago } from '../../shared/rules/format.ts'
import { hoursOf, repeats, startsAtDesk } from '../../shared/rules/opening.ts'
import { paceOf } from '../../shared/rules/tour.ts'
import { useRadio } from '../core/radio.ts'
import { useViews } from '../core/views.ts'
import { themes } from '../themes/index.ts'
import { StatusDot } from './bits.tsx'
import { Sure, order } from './forms.tsx'

/** Dark on light with a margin, whatever the theme: cameras need it. */
function Code({ text }: { text: string }) {
  const { size, data } = encode(text, { border: 3 })
  return <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="The link as a QR code" shapeRendering="crispEdges"><rect width={size} height={size} fill="#fff" /><path fill="#000" d={data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join('')} /></svg>
}

const HOURS = Array.from({ length: 24 }, (_, h) => h)
const shown = (form: FormData) => form.get('shows') as string
/** What a screen opens on, put together from the form and taken apart for it. */
const viewOf = (form: FormData) => { const from = String(form.get('from')), to = String(form.get('to')); return [form.get('desk') ? 'intro=on' : 'intro=off', shown(form) && (String(shown(form)).startsWith('view=') ? shown(form) : `tour=${shown(form)}&clean`), form.get('shows') && !form.get('repeat') && 'repeat=off', form.get('shows') && form.get('pace') !== 'normal' && `pace=${form.get('pace') as string}`, form.get('theme') && `theme=${form.get('theme') as string}`, form.get('light') && 'quality=light', form.get('awake') && 'awake', form.get('music') && `music=${form.get('music') as string}`, from && to && from !== to && `night=${from}-${to}`].filter(Boolean).join('&') }
function Fields({ name, view }: { name?: string; view?: string }) {
  const { stations, playlists } = useRadio((s) => s.known), views = useViews((s) => s.shared), now = new URLSearchParams(view ?? 'intro=on&tour=wall'), [from, to] = now.get('night')?.split('-') ?? ['', '']
  const hour = (field: string, value: string, none: string) => <select name={field} defaultValue={value} aria-label={field === 'from' ? 'Dark from' : 'Dark until'}><option value="">{none}</option>{HOURS.map((h) => <option key={h} value={h}>{`${h}:00`}</option>)}</select>
  return <>
    <label>Name<input name="name" required maxLength={60} defaultValue={name} placeholder="Kitchen tablet" autoComplete="off" /></label>
    <label>Theme<select name="theme" defaultValue={now.get('theme') ?? ''}><option value="">Chosen on the screen</option>{themes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
    <label>Shows<select name="shows" defaultValue={now.get('view') ? `view=${now.get('view')}` : now.get('tour') ?? ''}><option value="wall">Tour of everything</option><option value="themes">Tour through all themes</option>{views.length > 0 && <option value="mine">Your tour of saved views</option>}{views.map((v) => <option key={v.id} value={`view=${v.id}`}>{v.name}</option>)}<option value="">The whole map</option></select></label>
    <label>Pace of the tour<select name="pace" defaultValue={paceOf(now.get('pace'))}><option value="slow">Slow</option><option value="normal">Normal</option><option value="fast">Fast</option></select></label>
    {(stations.length > 0 || playlists.length > 0) && <label>Music<select name="music" defaultValue={now.get('music') ?? ''}><option value="">Chosen on the screen</option><option value="app">Music of the app</option><option value="theme">What goes with the theme</option>{stations.map((s) => <option key={s.id} value={`station:${s.id}`}>{s.name}</option>)}{playlists.map((p) => <option key={p.id} value={`playlist:${p.id}`}>{p.name}</option>)}</select></label>}
    <label className="tick"><input type="checkbox" name="desk" defaultChecked={startsAtDesk(now)} /><span>Start at the computer<small>A touch switches it on and allows sound. Without one, the tour starts after 90 seconds</small></span></label>
    <label className="tick"><input type="checkbox" name="repeat" defaultChecked={repeats(now)} /><span>Repeat the tour<small>Otherwise once, then the whole map</small></span></label>
    <label className="tick"><input type="checkbox" name="light" defaultChecked={now.get('quality') === 'light'} /><span>Light detail<small>For a slow tablet</small></span></label>
    <label className="tick"><input type="checkbox" name="awake" defaultChecked={now.has('awake')} /><span>Keep the screen on<small>Outside of a tour too. During a tour it always stays on</small></span></label>
    <div className="pair"><span>Dark at night</span>{hour('from', from, 'Never')}{hour('to', to, 'Until')}</div>
  </>
}

function NewScreen({ added, close }: { added: () => void; close: () => void }) {
  const [link, setLink] = useState<{ name: string; to: string }>(), [trouble, setTrouble] = useState<string>(), [busy, setBusy] = useState(false), [copied, setCopied] = useState(false)
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget), name = String(form.get('name')).trim()
    if (!name) return
    setBusy(true); setTrouble(undefined)
    const { reply, trouble } = await order('manage/screens', { name, view: viewOf(form) })
    setBusy(false)
    if (trouble) return setTrouble(trouble)
    setLink({ name, to: ((await reply!.json()) as { link: string }).link }); setCopied(false); added()
  }
  if (link) return (
    <div className="new-link">
      <Code text={link.to} />
      <div>
        <p><strong>Open this once on {link.name}.</strong> It is shown only now. Whoever has it can look, so do not send it around.</p>
        <input readOnly value={link.to} aria-label="Link" onFocus={(e) => e.currentTarget.select()} />
        <div className="actions"><button className="button" onClick={() => void navigator.clipboard?.writeText(link.to).then(() => setCopied(true), () => {})}>{copied ? 'Copied' : 'Copy link'}</button><button className="button ghost" onClick={close}>Done</button></div>
      </div>
    </div>
  )
  return (
    <form className="new-screen" onSubmit={(e) => void add(e)}>
      <Fields />
      <div className="actions"><button className="button" disabled={busy}>Create link</button><button type="button" className="button ghost" onClick={close}>Cancel</button></div>
      {trouble && <p role="alert">{trouble}</p>}
    </form>
  )
}

const inWords = (view: string) => { const v = new URLSearchParams(view), night = hoursOf(v.get('night')); return [startsAtDesk(v) && 'starts at the computer', v.has('tour') ? v.get('tour') === 'themes' ? 'tour through all themes' : 'tour of everything' : 'whole map', v.has('tour') && !repeats(v) && 'once', v.has('tour') && paceOf(v.get('pace')) !== 'normal' && paceOf(v.get('pace')), themes.find((t) => t.id === v.get('theme'))?.name, v.get('quality') === 'light' && 'light detail', v.has('awake') && 'always on', night && `dark ${night[0]}:00 to ${night[1]}:00`].filter(Boolean).join(', ') }
const about = (s: Screen) => [s.open ? 'online' : s.seen ? `last seen ${ago(s.seen)}` : 'never opened', inWords(s.view), s.fixed ? 'configuration file' : s.by && `added by ${s.by}`].filter(Boolean).join(' · ')

function Change({ screen, done }: { screen: Screen; done: () => void }) {
  const [trouble, setTrouble] = useState<string>()
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget), { trouble } = await order('manage/screens/change', { id: screen.id, name: String(form.get('name')).trim(), view: viewOf(form) })
    if (trouble) setTrouble(trouble); else done()
  }
  return <form className="new-screen" onSubmit={(e) => void save(e)}><Fields name={screen.name} view={screen.view} /><div className="actions"><button className="button">Save</button><button type="button" className="button ghost" onClick={done}>Cancel</button></div>{trouble && <p role="alert">{trouble}</p>}</form>
}

export function Screens({ access, read, act }: { access: NonNullable<Management['access']>; read: () => void; act: (path: string, body: object) => void }) {
  const [open, setOpen] = useState<string>()
  return <>
    <p className="fine intro-line">A wall screen opens with a link and needs no login. It sees the map, but no security findings, no history and no assistant.</p>
    {access.screens.length ? <ul className="rows">{access.screens.map((s) => <li key={s.id} data-open={open === s.id}><StatusDot status={s.open ? 'healthy' : 'unknown'} /><span className="grow">{s.name}<small>{about(s)}</small></span>
      {s.open > 0 && open !== s.id && <button className="link" title="Opens it anew on that screen" onClick={() => act('manage/screens/reload', { id: s.id })}>Reload</button>}
      {!s.fixed && open !== s.id && <button className="link" onClick={() => setOpen(s.id)}>Edit</button>}
      {open === s.id && <div className="change"><Change screen={s} done={() => { setOpen(undefined); read() }} /><div className="actions"><Sure label="Remove screen" ask="Its link stops working. Remove?" act={() => { act('manage/screens/remove', { id: s.id }); setOpen(undefined) }} /></div></div>}</li>)}</ul> : <p className="empty">No screens yet.</p>}
    {!access.canAdd ? <p className="notice">Links need a folder to be kept in. Set <code>HISTORY_DIR</code> to one that outlives the container.</p> : open === 'new' ? <><h3>New screen</h3><NewScreen added={read} close={() => setOpen(undefined)} /></> : !open && <div className="actions"><button className="button" onClick={() => setOpen('new')}>Add screen</button></div>}
  </>
}
