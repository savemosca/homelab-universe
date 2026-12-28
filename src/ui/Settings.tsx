import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Happening, Management } from '../../shared/manage.ts'
import { ago, bytes, plural } from '../../shared/rules/format.ts'
import type { General, Person, SettingsState, Who } from '../../shared/settings.ts'
import { piecesOf } from '../core/music.ts'
import { useStore } from '../core/store.ts'
import { About } from './About.tsx'
import { Appearance } from './Appearance.tsx'
import { access, leave, mayManage } from './Door.tsx'
import { Facts, Sheet, StatusDot, Switch } from './bits.tsx'
import { DIFFER, Field, FirstUser, Form, NewPassword, Sure, Tick, order, secret, text, twice } from './forms.tsx'
import { Screens } from './Screens.tsx'

export type Section = 'appearance' | 'sound' | 'account' | 'general' | 'users' | 'sso' | 'screens' | 'activity' | 'status' | 'config' | 'about'
/** Where one was, for the next time in this visit. */
let last: Section | undefined
export const openSettings = (section?: Section) => { last = section ?? last; useStore.getState().set({ panel: 'settings' }) }

const groups = (): [string, [Section, string][]][] => [
  ['Personal', [['appearance', 'Appearance'], ['sound', 'Sound'], ...(access()?.name !== undefined ? [['account', 'Account'] as [Section, string]] : [])]],
  ...(mayManage() ? [['Administration', [['general', 'General'], ['users', 'Users'], ['sso', 'Single sign-on'], ['screens', 'Wall screens'], ['activity', 'Activity'], ['status', 'System status'], ['config', 'Configuration file']]] as [string, [Section, string][]]] : []),
  ['Product', [['about', 'About']]],
]

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
type Act = (path: string, body: object) => void
interface Part { set: SettingsState; now: Management; read: () => void; act: Act }

const Lead = ({ children }: { children: ReactNode }) => <p className="fine intro-line">{children}</p>
const NoFolder = () => <p className="notice">Read only: the server has no folder to keep settings in. Set <code>HISTORY_DIR</code> to one that outlives the container.</p>
const Filed = ({ what }: { what: string }) => <p className="notice">{what} by the configuration file. Change it there.</p>

function Account() {
  const me = access()!, [open, setOpen] = useState(false)
  if (me.kiosk) return <>
    <Lead>This browser opened the link of a wall screen, so it sees the map as that screen does.</Lead>
    <Facts rows={[['Screen', me.name]]} />
    <div className="actions"><button className="button" onClick={() => void leave()}>Log in as yourself</button></div>
  </>
  return <>
    <Facts rows={[['Name', me.name], ['Role', me.manage ? 'Administrator' : 'Viewer'], ...(me.own ? [] : [['Password', 'Managed where you logged in'] as [string, ReactNode]])]} />
    <div className="actions">{me.own && !open && <button className="button ghost" onClick={() => setOpen(true)}>Change password</button>}<button className="button ghost" onClick={() => void leave()}>Log out</button></div>
    {open && <><h3>Change password</h3><Form path="me/password" button="Save" cancel={() => setOpen(false)} done={() => setTimeout(() => setOpen(false), 1500)} ask={(f) => (twice(f) ? { old: secret(f, 'old'), password: secret(f, 'password') } : DIFFER)}><Field label="Current password" name="old" type="password" autoComplete="current-password" required /><i /><NewPassword label="New password" /></Form></>}
  </>
}

function Sound() {
  const { themeId, music, track, volume, set } = useStore()
  return <>
    <Lead>These apply to this browser only.</Lead>
    <div className="options">
      <Switch label="Music" note="Changes with what you look at" on={music} set={(on) => set({ music: on })} />
      {music && <div className="option piece"><span className="grow">Piece</span><span className="tracks" role="group" aria-label="Piece">{piecesOf(themeId).map((p) => <button key={p.id} aria-pressed={p.id === track} onClick={() => set({ track: p.id })}>{p.name}</button>)}</span></div>}
      {music && <label className="option"><span className="grow">Volume</span><input type="range" min="0" max="1" step="0.05" value={volume} style={{ '--at': `${volume * 100}%` } as React.CSSProperties} onChange={(e) => set({ volume: Number(e.target.value) })} /></label>}
    </div>
  </>
}

function Common({ set, read }: Part) {
  const g = set.general, is = (k: keyof General) => set.fixed.includes(k), changeable = set.canKeep && !set.firstUser, off = (k: keyof General) => is(k) || !changeable
  const all = (['title', 'refreshSeconds', 'remoteIcons', 'publicUrl', 'sessionHours', 'openSummary'] as const).every(off)
  const state = (k: keyof General) => ({ fixed: is(k), disabled: !changeable })
  return <>
    {!set.canKeep ? <NoFolder /> : set.firstUser && <p className="notice">Read only until there is an administrator. Create one under Users.</p>}
    <Form path="settings/general" button="Save" hidden={all} done={read} ask={(f) => {
      const out: Partial<General> = {}
      if (!off('title') && text(f, 'title') !== g.title) out.title = text(f, 'title')
      if (!off('publicUrl') && text(f, 'publicUrl') && text(f, 'publicUrl') !== g.publicUrl) out.publicUrl = text(f, 'publicUrl')
      if (!off('refreshSeconds') && Number(text(f, 'refreshSeconds')) !== g.refreshSeconds) out.refreshSeconds = Number(text(f, 'refreshSeconds'))
      if (!off('sessionHours') && Number(text(f, 'sessionHours')) !== g.sessionHours) out.sessionHours = Number(text(f, 'sessionHours'))
      if (!off('remoteIcons') && !!f.get('remoteIcons') !== g.remoteIcons) out.remoteIcons = !!f.get('remoteIcons')
      if (!off('openSummary') && !!f.get('openSummary') !== g.openSummary) out.openSummary = !!f.get('openSummary')
      return Object.keys(out).length ? out : 'There is nothing to save.'
    }}>
      <Field {...state('title')} label="Title" name="title" required maxLength={100} defaultValue={g.title} />
      <Field {...state('publicUrl')} label="Public address" name="publicUrl" type="url" defaultValue={g.publicUrl} placeholder={location.origin} note="Open the map at this address before you save it" />
      <Field {...state('refreshSeconds')} label="Refresh interval (seconds)" name="refreshSeconds" type="number" min={5} max={86400} required defaultValue={g.refreshSeconds} />
      <Field {...state('sessionHours')} label="Session length (hours)" name="sessionHours" type="number" min={1} max={2160} required defaultValue={g.sessionHours} />
      <Tick {...state('remoteIcons')} label="Download product icons" note="From public collections. Nothing about the homelab is sent" name="remoteIcons" defaultChecked={g.remoteIcons} />
      <Tick {...state('openSummary')} label="Public summary" note="Four numbers at /api/summary for another dashboard, without a login" name="openSummary" defaultChecked={g.openSummary} />
    </Form>
  </>
}

const Role = ({ value }: { value: Person['role'] }) => <label>Role<select name="role" defaultValue={value}><option value="viewer">Viewer</option><option value="admin">Administrator</option></select><small>Only administrators change settings</small></label>

function EditUser({ p, read, act, close }: { p: Person; read: () => void; act: Act; close: () => void }) {
  return <div className="change">
    <Form path="settings/users/change" button="Save" cancel={close} done={() => { read(); close() }} ask={(f) => {
      const password = secret(f, 'password'), role = text(f, 'role')
      if (!twice(f)) return DIFFER
      return password || role !== p.role ? { id: p.id, ...(role !== p.role && { role }), ...(password && { password }) } : 'There is nothing to save.'
    }}><Role value={p.role} /><i /><NewPassword label="New password" optional /></Form>
    <div className="actions">
      <button className="link" onClick={() => act('settings/users/change', { id: p.id, off: !p.off })}>{p.off ? 'Enable user' : 'Disable user'}</button>
      <Sure label="Delete user" ask="Delete for good?" act={() => { act('settings/users/change', { id: p.id, gone: true }); close() }} />
    </div>
  </div>
}

function Users({ set, read, act }: Part) {
  const [open, setOpen] = useState<string>()
  if (set.firstUser) return <>
    <p className="notice">No login is required: whoever reaches this address sees everything.</p>
    <Lead>Create an administrator to require one. The code is in the log of the server, on the line that begins with “To make the first user”.</Lead>
    <FirstUser />
  </>
  return <>
    <Lead>Users with a password of their own.{set.onePassword && ' The password in the configuration file works too, and gives every right.'}{set.provider && ` People who come from ${set.provider.name} are not listed: see Single sign-on.`}</Lead>
    {!set.canKeep && <NoFolder />}
    {set.people.length ? <ul className="rows">{set.people.map((p) => <li key={p.id} data-open={open === p.id}><StatusDot status={p.off ? 'unknown' : 'healthy'} /><span className="grow">{p.name}{p.you && ' (you)'}<small>{[p.role === 'admin' ? 'Administrator' : 'Viewer', p.off && 'disabled', p.seen ? `last login ${ago(p.seen)}` : 'never logged in'].filter(Boolean).join(' · ')}</small></span>
      {open !== p.id && <button className="link" onClick={() => setOpen(p.id)}>Edit</button>}
      {open === p.id && <EditUser p={p} read={read} act={act} close={() => setOpen(undefined)} />}</li>)}</ul> : set.canKeep && <p className="empty">No users yet.</p>}
    {set.canKeep && (open === 'new' ? <><h3>New user</h3>
      <Form path="settings/users" button="Add user" cancel={() => setOpen(undefined)} done={() => { setOpen(undefined); read() }} ask={(f) => (twice(f) ? { name: text(f, 'name'), password: secret(f, 'password'), role: text(f, 'role') } : DIFFER)}>
        <Field label="Name" name="name" required maxLength={60} /><Role value="viewer" /><NewPassword />
      </Form></> : !open && <div className="actions"><button className="button" onClick={() => setOpen('new')}>Add user</button></div>)}
  </>
}

const lines = (form: FormData, name: string) => text(form, name).split(/[\n,]/).map((s) => s.trim()).filter(Boolean)
const whoOf = (form: FormData, kind: string): Who => ({ groups: lines(form, `${kind}-groups`), emails: lines(form, `${kind}-emails`), subjects: lines(form, `${kind}-subjects`) })
const some = (w: Who) => w.groups.length + w.emails.length + w.subjects.length > 0
function Whom({ kind, who, off }: { kind: string; who?: Who; off: boolean }) {
  return <>{([['groups', 'Groups', 'Separated by commas'], ['emails', 'Email addresses', 'Only those the provider has verified'], ['subjects', 'Subject identifiers', 'The claim “sub”']] as const).map(([k, label, note]) => <Field key={k} disabled={off} label={label} name={`${kind}-${k}`} defaultValue={who?.[k].join(', ')} note={off ? undefined : note} />)}</>
}

function SignOn({ set, read, act }: Part) {
  const p = set.provider, filed = set.fixed.includes('oidc'), [everyone, setEveryone] = useState(p?.allow === 'everyone')
  if (set.firstUser) return <p className="notice">Create an administrator under Users first.</p>
  const off = filed || !set.canKeep || !set.callback, note = (t: string) => (off ? undefined : t)
  return <>
    <Lead>People log in with an account they have elsewhere, over OpenID Connect: Authentik, Authelia, Keycloak, Pocket ID, Entra ID and others.</Lead>
    {filed ? <Filed what="The provider is set" /> : !set.canKeep ? <NoFolder /> : !set.callback && <p className="notice">Set the public address under General first: the provider sends people back to it.</p>}
    {set.callback && <Facts rows={[['Redirect', <code>{set.callback}</code>]]} />}
    <Form path="settings/oidc" button="Test and save" hidden={off} done={read} ask={(f) => {
      const allow = whoOf(f, 'allow'), manage = whoOf(f, 'manage')
      if (!everyone && !some(allow)) return 'Say who may log in: at least one group, address or subject.'
      return { provider: { issuer: text(f, 'issuer'), clientId: text(f, 'clientId'), name: text(f, 'name'), scopes: text(f, 'scopes').split(/\s+/), groupsClaim: text(f, 'groupsClaim'), allow: everyone ? 'everyone' : allow, ...(some(manage) && { manage }) }, ...(secret(f, 'secret') && { secret: secret(f, 'secret') }) }
    }}>
      <h3>Provider</h3>
      <Field disabled={off} label="Issuer" name="issuer" type="url" required defaultValue={p?.issuer} placeholder="https://id.example.com" />
      <Field disabled={off} label="Display name" name="name" required maxLength={60} defaultValue={p?.name ?? 'your account'} note={note('On the login button')} />
      <Field disabled={off} label="Client ID" name="clientId" required defaultValue={p?.clientId} />
      <Field disabled={off} label="Client secret" name="secret" type="password" autoComplete="new-password" placeholder={p?.hasSecret ? '••••••••' : ''} note={note(p?.hasSecret ? 'Leave empty to keep the current one' : 'Leave empty for a public client')} />
      <Field disabled={off} label="Scopes" name="scopes" required defaultValue={(p?.scopes ?? ['openid', 'profile', 'email']).join(' ')} />
      <Field disabled={off} label="Groups claim" name="groupsClaim" required defaultValue={p?.groupsClaim ?? 'groups'} />
      <h3>Who may log in</h3>
      <Tick disabled={off} label="Everyone with an account there" note={note('With a public provider that is everyone in the world')} checked={everyone} onChange={(e) => setEveryone(e.target.checked)} />
      {!everyone && <><i /><Whom kind="allow" off={off} who={p && p.allow !== 'everyone' ? p.allow : undefined} /></>}
      <h3>Administrators</h3>
      <Whom kind="manage" off={off} who={p?.manage} />
    </Form>
    {p && !off && <div className="actions"><Sure label="Remove provider" ask="Everyone who came through it is logged out. Remove?" act={() => act('settings/oidc', { provider: null })} /></div>}
  </>
}

const words: Record<Happening['what'], string> = {
  login: 'Logged in', refused: 'Refused', 'wrong-password': 'Wrong password', 'screen-added': 'Added screen', 'screen-removed': 'Removed screen', 'closed-all': 'Logged everyone out',
  'user-added': 'Added user', 'user-changed': 'Changed user', 'user-removed': 'Deleted user', 'password-changed': 'Changed password', 'settings-changed': 'Changed settings',
}
/** As the form under General calls them. */
const called: Record<string, string> = { title: 'title', publicUrl: 'public address', refreshSeconds: 'refresh interval', sessionHours: 'session length', remoteIcons: 'product icons', openSummary: 'public summary' }
const about = (h: Happening) => (h.what === 'settings-changed' ? h.about?.split(', ').map((n) => called[n] ?? n).join(', ') : h.about)
function Activity({ now, act }: Part) {
  if (!now.access) return <p className="notice">No login is required, so there is nothing to list. Create an administrator under Users.</p>
  return <>
    <Lead>{plural(now.open.people, 'page')} open by people, {now.open.screens} by wall screens.{now.access.closedAt && ` Everyone was logged out on ${when(now.access.closedAt)}.`}</Lead>
    <div className="actions"><Sure label="Log everyone out" ask="You too, but not the screens. Go on?" act={() => act('manage/close', {})} /></div>
    <h3>Recent events</h3>
    {now.access.log.length ? <ul className="rows">{now.access.log.map((h, i) => <li key={`${h.at} ${i}`}><StatusDot status={h.what === 'refused' || h.what === 'wrong-password' ? 'degraded' : 'healthy'} /><span className="grow">{words[h.what]}{h.about && `: ${about(h)}`}<small>{h.who}</small></span><small>{when(h.at)}</small></li>)}</ul> : <p className="empty">Nothing yet.</p>}
  </>
}

function Status({ now }: Part) {
  const { config, history, models } = now, sources = useStore((s) => s.universe!.sources)
  return <>
    {(config.trouble || now.advice.length > 0) && <ul className="rows advice">
      {config.trouble && <li><StatusDot status="down" /><span className="grow">A change of the configuration file was refused {ago(config.trouble.at)}. The one before it stays.<small>{config.trouble.text}</small></span></li>}
      {now.advice.map((a) => <li key={a}><StatusDot status="degraded" /><span className="grow">{a}</span></li>)}
    </ul>}
    <Facts rows={[
      ['Version', now.version], ['Started', when(now.startedAt)], ['Config', `read ${when(config.at)}`],
      ['History', `${plural(history.readings, 'reading')}${history.since ? ` since ${when(history.since)}` : ''}${history.bytes === undefined ? ', in memory only' : `, ${bytes(history.bytes)}, ${bytes(history.freeBytes)} free`}${history.trouble ? `. The last one was not kept: ${history.trouble.text}` : ''}`],
    ]} />
    <h3>Sources</h3>
    <ul className="rows">{sources.map((s) => <li key={s.id}><StatusDot status={s.ok ? 'healthy' : 'down'} /><span className="grow">{s.name}{s.message && <small>{s.message}</small>}</span><small>{s.ok ? 'Connected' : 'Not answering'}</small></li>)}</ul>
    <h3>3D models</h3>
    <ul className="rows">{models.map((m) => <li key={m.name}><StatusDot status={m.trouble ? 'degraded' : m.replaced ? 'healthy' : 'unknown'} /><span className="grow">{m.what}<small>{m.name}.glb{m.trouble && ` is not used: ${m.trouble}`}</small></span><small>{m.replaced ? 'Custom' : 'Built in'}</small></li>)}</ul>
  </>
}

const File = ({ set }: Part) => <>
  <Lead>Read only. What this file sets wins over the settings here. Sources, systems and the language model are set only in it. It says where secrets are, never what they are.</Lead>
  {set.file ? <dl className="file">{set.file.map(([k, v], i) => <div key={`${k} ${i}`}><dt>{k}</dt><dd>{v}</dd></div>)}</dl> : <p className="notice">Shown once a login is required, because anybody could read it now.</p>}
</>
const Wall = ({ now, read, act }: Part) => (now.access ? <Screens access={now.access} read={read} act={act} /> : <p className="notice">Links for screens are of use once a login is required. Create an administrator under Users.</p>)

const own: Partial<Record<Section, () => ReactNode>> = { appearance: Appearance, account: Account, sound: Sound, about: About }
const managed: Partial<Record<Section, (p: Part) => ReactNode>> = { general: Common, users: Users, sso: SignOn, screens: Wall, activity: Activity, status: Status, config: File }

export function Settings() {
  const list = groups(), all = list.flatMap(([, s]) => s), first = all.some(([id]) => id === last) ? last! : all[0][0]
  const [at, setAt] = useState<Section>(first), [both, setBoth] = useState<Pick<Part, 'set' | 'now'>>(), [trouble, setTrouble] = useState<string>(), gone = useRef(false), may = mayManage()
  const read = () => void Promise.all(['/api/settings', '/api/manage'].map((url) => fetch(url, { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<unknown> }))).then(([set, now]) => { if (!gone.current) { setBoth({ set: set as SettingsState, now: now as Management }) } },
    (e: Error) => { if (!gone.current) setTrouble(e.message === '401' ? 'Your session has ended. Reload the page and log in again.' : 'The server is not answering.') })
  useEffect(() => { gone.current = false; if (!may) return; read(); const t = setInterval(read, 10000); return () => { gone.current = true; clearInterval(t) } }, [may])
  const act: Act = (path, body) => void order(path, body).then(({ trouble }) => { setTrouble(trouble); if (trouble) return; if (path === 'manage/close') location.reload(); else read() })
  const go = (id: Section) => { last = id; setAt(id); setTrouble(undefined) }
  const Own = own[at], Managed = managed[at], alarm = !!both && (!!both.now.config.trouble || both.now.advice.length > 0)
  return (
    <Sheet title="Settings" wide>
      <div className="settings">
        <nav aria-label="Sections">{list.map(([name, sections]) => <section key={name}><h3>{name}</h3>{sections.map(([id, label]) => <button key={id} aria-current={at === id ? 'page' : undefined} onClick={() => go(id)}>{label}{id === 'status' && alarm && <i className="dot" data-status="degraded" />}</button>)}</section>)}</nav>
        <label className="section-choice">Section<select value={at} onChange={(e) => go(e.target.value as Section)}>{list.map(([name, sections]) => <optgroup key={name} label={name}>{sections.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</optgroup>)}</select></label>
        <div className="section" key={at}>
          <h3>{all.find(([id]) => id === at)?.[1]}</h3>
          {trouble && <p role="alert" className="trouble">{trouble}</p>}
          {Own ? <Own /> : both && Managed && <Managed {...both} read={read} act={act} />}
        </div>
      </div>
    </Sheet>
  )
}
