import { useEffect, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import { LEAST_PASSWORD } from '../../shared/settings.ts'

const said: Record<number, string> = { 401: 'Your session has ended. Reload the page and log in again.', 409: 'That is not possible now.', 429: 'Too many tries. Wait a minute.' }
/** Asks the server to change something, and puts what goes wrong in words. */
export async function order(path: string, body: object): Promise<{ reply?: Response; trouble?: string }> {
  const reply = await fetch(`/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => undefined)
  if (!reply) return { trouble: 'The server is not answering.' }
  if (reply.ok) return { reply }
  const own = (await reply.json().catch(() => undefined)) as { trouble?: string } | undefined
  return { trouble: own?.trouble ?? said[reply.status] ?? 'That did not work. The log of the server says why.' }
}

/** Asks once more before it does what cannot be taken back. */
export function Sure({ label, ask, act }: { label: string; ask: string; act: () => void }) {
  const [asked, setAsked] = useState(false)
  useEffect(() => { if (!asked) return; const t = setTimeout(() => setAsked(false), 6000); return () => clearTimeout(t) }, [asked])
  return <button type="button" className="link" data-sure={asked} onClick={() => { if (asked) { setAsked(false); act() } else setAsked(true) }}>{asked ? ask : label}</button>
}

const Lock = () => <em className="lock" title="The configuration file decides this">config file</em>
/** `fixed`: the config file decides, and the value is only shown. */
export function Field({ label, note, fixed, ...input }: { label: string; note?: ReactNode; fixed?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  return <label data-fixed={fixed}><span>{label}{fixed && <Lock />}</span><input autoComplete="off" {...input} disabled={fixed || input.disabled} />{!fixed && note && <small>{note}</small>}</label>
}
export function Tick({ label, note, fixed, ...input }: { label: string; note?: string; fixed?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  return <label className="tick" data-fixed={fixed}><input type="checkbox" {...input} disabled={fixed || input.disabled} /><span>{label}{fixed && <Lock />}{note && <small>{note}</small>}</span></label>
}

/** Sends a form and tells how it went. `ask` makes the order out of what was filled in, or says what is wrong with it. */
export function Form({ path, button, hidden, cancel, ask, done, children }: { path: string; button: string; /** Nothing in it can be changed. */ hidden?: boolean; cancel?: () => void; ask: (form: FormData) => object | string; done: () => void; children: ReactNode }) {
  const [trouble, setTrouble] = useState<string>(), [busy, setBusy] = useState(false), [fine, setFine] = useState(false)
  useEffect(() => { if (!fine) return; const t = setTimeout(() => setFine(false), 3000); return () => clearTimeout(t) }, [fine])
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget, body = ask(new FormData(form))
    if (typeof body === 'string') return setTrouble(body)
    setBusy(true); setTrouble(undefined)
    const { trouble } = await order(path, body)
    setBusy(false); setTrouble(trouble)
    if (!trouble) { setFine(true); form.querySelectorAll<HTMLInputElement>('input[type=password]').forEach((i) => { i.value = '' }); done() }
  }
  return <form className="new-screen" onSubmit={(e) => void send(e)}>{children}{!hidden && <div className="actions"><button className="button" disabled={busy}>{fine ? 'Saved' : button}</button>{cancel && <button type="button" className="button ghost" onClick={cancel}>Cancel</button>}</div>}{trouble && <p role="alert" key={trouble} ref={(p) => p?.scrollIntoView({ block: 'nearest' })}>{trouble}</p>}</form>
}

export const text = (form: FormData, name: string) => { const v = form.get(name); return typeof v === 'string' ? v.trim() : '' }
export const secret = (form: FormData, name: string) => { const v = form.get(name); return typeof v === 'string' ? v : '' }

/** A new password, twice. */
export const NewPassword = ({ label = 'Password', optional }: { label?: string; /** Empty keeps the old one. */ optional?: boolean }) => <>
  <Field label={label} name="password" type="password" autoComplete="new-password" required={!optional} minLength={LEAST_PASSWORD} maxLength={200} note={`At least ${LEAST_PASSWORD} characters${optional ? '. Leave empty to keep the current one' : ''}`} />
  <Field label="Confirm password" name="again" type="password" autoComplete="new-password" required={!optional} />
</>
export const twice = (form: FormData) => secret(form, 'password') === secret(form, 'again')
export const DIFFER = 'The two passwords do not match.'

/** The first one, who may do everything. The code shows that whoever asks can read the log of the server, and has not merely come by first. */
export const FirstUser = () => (
  <Form path="setup" button="Create administrator" done={() => location.reload()} ask={(f) => (twice(f) ? { code: text(f, 'code'), name: text(f, 'name'), password: secret(f, 'password') } : DIFFER)}>
    <Field label="Setup code" name="code" required note="In the log of the server" /><Field label="Name" name="name" required maxLength={60} autoComplete="username" /><NewPassword />
  </Form>
)
