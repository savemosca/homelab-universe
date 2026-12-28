import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { AccessState } from '../../shared/access.ts'
import { follows } from '../core/store.ts'
import { FirstUser } from './forms.tsx'

const reasons: Record<string, string> = {
  unreachable: 'The login service is not answering. Try again in a moment.', expired: 'The login took too long. Try again.',
  refused: 'This account may not open the map.', failed: 'The login did not work. Try again.',
}
let current: AccessState | undefined

const post = (body: object) => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.status, () => 0)

/** After the provider one comes back to `/`: what was asked for is remembered until then. */
function toProvider() {
  if (location.search) sessionStorage.setItem('back', location.search)
  sessionStorage.setItem('sent', String(Date.now()))
  location.assign('/api/oidc/start')
}
/** With one way in there is nothing to choose. But not right after leaving, not in a frame, where providers refuse to be, and not again and again when a browser keeps no cookies. */
const straight = () => window.top === window && !sessionStorage.getItem('left') && Date.now() - Number(sessionStorage.getItem('sent') ?? 0) > 60000

/** Shows the map to those who may see it, and a login to the others. */
export function Door({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccessState>(), [trouble, setTrouble] = useState<string>()
  const failed = useRef(false)
  const ask = () => fetch('/api/access', { cache: 'no-store' }).then((r) => (r.ok ? r.json() as Promise<AccessState> : { needed: false } as AccessState))
    // Without a server the map itself says that it is lost.
    .catch((): AccessState => ({ needed: false })).then((s) => {
      // A screen opens on its own view, unless the address asks for another.
      if (s.kiosk && !location.search) { localStorage.setItem('shown', s.kiosk); return location.replace(`/?${s.kiosk}`) }
      if (follows(s)) return
      if (s.name !== undefined && !s.kiosk) { const to = sessionStorage.getItem('back'); sessionStorage.removeItem('back'); if (to?.startsWith('?') && !location.search) return location.replace(`/${to}`) }
      if (s.needed && s.name === undefined && s.provider && !s.password && !failed.current && straight()) return toProvider()
      current = s; setState(s)
    })
  useEffect(() => {
    const url = new URL(location.href), why = url.searchParams.get('login')
    if (why) { failed.current = true; setTrouble(reasons[why] ?? reasons.failed); url.searchParams.delete('login'); history.replaceState(null, '', url) }
    // Behind the #, where it is not sent with the address and stays out of every log.
    const token = location.hash.match(/^#kiosk=([\w-]+)$/)?.[1]
    if (!token) return void ask()
    history.replaceState(null, '', location.pathname + location.search)
    void post({ kiosk: token }).then((status) => { if (status !== 204) { failed.current = true; setTrouble(status === 401 ? 'This link for a screen is not valid any more.' : 'The server is not answering.') } void ask() })
  }, [])
  if (!state) return null
  if (!state.needed || state.name !== undefined) return children
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget), status = await post({ password: form.get('password'), name: form.get('name') ?? undefined })
    sessionStorage.removeItem('left')
    if (status === 204) return void ask()
    setTrouble(status === 401 ? state.users ? 'That name and password do not go together.' : 'That is not the password.' : status === 429 ? 'Too many tries. Wait a minute.' : 'The server is not answering.')
  }
  return (
    <main className="door">
      <h1>Homelab Universe</h1>
      {trouble ? <p role="alert">{trouble}</p> : <p>{state.first ? 'Nobody can come in yet. Make the first user, who may do everything.' : 'Log in to see this homelab.'}</p>}
      {state.first && <FirstUser />}
      {state.provider && <a href="/api/oidc/start" onClick={(e) => { e.preventDefault(); sessionStorage.removeItem('left'); toProvider() }}>Continue with {state.provider}</a>}
      {state.password && <form onSubmit={(e) => void send(e)}>
        {state.users && <label>Name<input name="name" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus={!state.provider} /></label>}
        <label>Password<input name="password" type="password" autoComplete="current-password" required autoFocus={!state.provider && !state.users} /></label>
        <button>Log in</button>
      </form>}
    </main>
  )
}

/** Whether this page may look after the map. Without a login everybody sees everything already. */
export const mayManage = () => !!current && (current.needed ? !!current.manage : true)

/** How this page has come in. */
export const access = () => current
/** The name of the screen that this browser is, if a link for one was opened in it. */
export const asScreen = () => (current?.kiosk ? current.name : undefined)
export const leave = () => fetch('/api/logout', { method: 'POST' }).then(() => { sessionStorage.setItem('left', '1'); if (current?.kiosk) location.replace('/'); else location.reload() })
