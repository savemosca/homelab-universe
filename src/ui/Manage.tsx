import { useEffect, useRef, useState, type FormEvent } from 'react'
import { encode } from 'uqr'
import type { Happening, Management, Screen } from '../../shared/manage.ts'
import { ago, bytes, plural } from '../../shared/rules/format.ts'
import { useStore } from '../core/store.ts'
import { themes } from '../themes/index.ts'
import { Facts, Sheet, StatusDot } from './bits.tsx'

const words: Record<Happening['what'], string> = {
  login: 'logged in', refused: 'was refused', 'wrong-password': 'Wrong password', 'screen-added': 'added the screen', 'screen-removed': 'removed the screen', 'closed-all': 'ended all logins',
}
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

async function send(path: string, body: object): Promise<Response | undefined> {
  return fetch(`/api/manage/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => undefined)
}
const failure = (r?: Response) => (!r ? 'The server is not answering.' : r.status === 401 ? 'Your login has ended. Reload the page and log in again.' : r.status === 409 ? 'There are as many screens as there can be. Remove one first.' : 'That did not work. The log of the server says why.')

/** Dark on light with a margin, whatever the theme: cameras need it. */
function Code({ text }: { text: string }) {
  const { size, data } = encode(text, { border: 3 })
  return <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="The link as a QR code" shapeRendering="crispEdges"><rect width={size} height={size} fill="#fff" /><path fill="#000" d={data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join('')} /></svg>
}

/** Asks once more before it does what cannot be taken back. */
function Sure({ label, ask, act }: { label: string; ask: string; act: () => void }) {
  const [asked, setAsked] = useState(false)
  useEffect(() => { if (!asked) return; const t = setTimeout(() => setAsked(false), 6000); return () => clearTimeout(t) }, [asked])
  return <button className="link" data-sure={asked} onClick={() => { if (asked) { setAsked(false); act() } else setAsked(true) }}>{asked ? ask : label}</button>
}

function NewScreen({ added }: { added: () => void }) {
  const [link, setLink] = useState<{ name: string; to: string }>(), [trouble, setTrouble] = useState<string>(), [busy, setBusy] = useState(false), [copied, setCopied] = useState(false)
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget), name = String(form.get('name')).trim(), theme = String(form.get('theme'))
    if (!name) return
    setBusy(true); setTrouble(undefined)
    const view = [form.get('moves') ? 'tour=wall&clean' : 'intro=off', theme && `theme=${theme}`, form.get('light') && 'quality=light'].filter(Boolean).join('&')
    const reply = await send('screens', { name, view })
    setBusy(false)
    if (!reply?.ok) return setTrouble(failure(reply))
    setLink({ name, to: ((await reply.json()) as { link: string }).link }); setCopied(false); added()
  }
  if (link) return (
    <div className="new-link">
      <Code text={link.to} />
      <div>
        <p><strong>Open this once on {link.name}.</strong> It is shown only now. Whoever has it can look, so do not send it around.</p>
        <input readOnly value={link.to} aria-label="Link" onFocus={(e) => e.currentTarget.select()} />
        <div className="actions"><button className="button" onClick={() => void navigator.clipboard?.writeText(link.to).then(() => setCopied(true), () => {})}>{copied ? 'Copied' : 'Copy the link'}</button><button className="button ghost" onClick={() => setLink(undefined)}>Done</button></div>
      </div>
    </div>
  )
  return (
    <form className="new-screen" onSubmit={(e) => void add(e)}>
      <label>Name<input name="name" required maxLength={60} placeholder="Kitchen tablet" autoComplete="off" /></label>
      <label>Theme<select name="theme"><option value="">As chosen on the screen</option>{themes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      <label className="tick"><input type="checkbox" name="moves" defaultChecked />Goes round by itself</label>
      <label className="tick"><input type="checkbox" name="light" />Light detail, for a slow tablet</label>
      <button className="button" disabled={busy}>Make a link</button>
      {trouble && <p role="alert">{trouble}</p>}
    </form>
  )
}

const about = (s: Screen) => [s.open ? 'here now' : s.seen ? `last here ${ago(s.seen)}` : 'never here', s.view.replaceAll('&', ', '), s.fixed ? 'from the config' : s.by && `by ${s.by}`].filter(Boolean).join(' · ')

export function Manage() {
  const [state, setState] = useState<Management>(), [trouble, setTrouble] = useState<string>(), gone = useRef(false)
  const read = () => fetch('/api/manage', { cache: 'no-store' }).then(async (r) => { if (gone.current) return; if (r.ok) { setState((await r.json()) as Management); setTrouble(undefined) } else setTrouble(failure(r)) }, () => { if (!gone.current) setTrouble(failure()) })
  useEffect(() => { gone.current = false; void read(); const t = setInterval(() => void read(), 10000); return () => { gone.current = true; clearInterval(t) } }, [])
  const act = async (path: string, body: object) => { const r = await send(path, body); if (!r?.ok) setTrouble(failure(r)); else if (path === 'close') location.reload(); else void read() }
  const { access, config, history, models, open } = state ?? {}
  return (
    <Sheet title="Management" wide back={{ name: 'Appearance', go: () => useStore.getState().set({ panel: 'themes' }) }}>
      {trouble && <p role="alert" className="trouble">{trouble}</p>}
      {state && <>
        {(config!.trouble || state.advice.length > 0) && <ul className="rows advice">
          {config!.trouble && <li><StatusDot status="down" /><span className="grow">A change of the config was refused {ago(config!.trouble.at)}. The one before it stays.<small>{config!.trouble.text}</small></span></li>}
          {state.advice.map((a) => <li key={a}><StatusDot status="degraded" /><span className="grow">{a}</span></li>)}
        </ul>}
        {access && <>
          <h3>Screens on a wall</h3>
          <p className="fine">A screen comes in with a link and never logs in. It sees the map, and no security holes, no past and no questions.</p>
          <ul className="rows">{access.screens.map((s) => <li key={s.id}><StatusDot status={s.open ? 'healthy' : 'unknown'} /><span className="grow">{s.name}<small>{about(s)}</small></span>{!s.fixed && <Sure label="Remove" ask="Shut it out now?" act={() => void act('screens/remove', { id: s.id })} />}</li>)}</ul>
          {access.canAdd && <NewScreen added={() => void read()} />}
          <h3>Logins</h3>
          <p className="fine">{plural(open!.people, 'page')} open by people, {open!.screens} by screens.{access.closedAt && ` All logins were ended on ${when(access.closedAt)}.`}</p>
          <div className="actions"><Sure label="End all logins" ask="Everybody logs in again, you too. Go on?" act={() => void act('close', {})} /></div>
          <ul className="rows log">{access.log.slice(0, 20).map((h, i) => <li key={`${h.at} ${i}`}><StatusDot status={h.what === 'refused' || h.what === 'wrong-password' ? 'degraded' : 'healthy'} /><span className="grow">{h.who} {words[h.what]} {h.about}</span><small>{when(h.at)}</small></li>)}</ul>
        </>}
        <h3>The map itself</h3>
        <Facts rows={[
          ['Version', state.version],
          ['Running', `since ${when(state.startedAt)}`],
          ['Config', `read ${when(config!.at)}`],
          ['History', `${plural(history!.readings, 'reading')}${history!.since ? ` since ${when(history!.since)}` : ''}${history!.bytes === undefined ? ', in memory only' : `, ${bytes(history!.bytes)}, ${bytes(history!.freeBytes)} free`}${history!.trouble ? `. The last one was not kept: ${history!.trouble.text}` : ''}`],
        ]} />
        <h3>Models</h3>
        <ul className="rows">{models!.map((m) => <li key={m.name}><StatusDot status={m.trouble ? 'degraded' : m.replaced ? 'healthy' : 'unknown'} /><span className="grow">{m.what}<small>{m.name}.glb{m.trouble && ` is not used: ${m.trouble}`}</small></span><small>{m.replaced ? 'yours' : 'ours'}</small></li>)}</ul>
      </>}
    </Sheet>
  )
}
