import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { AccessState } from '../../shared/access.ts'

const reasons: Record<string, string> = {
  unreachable: 'The login service is not answering. Try again in a moment.', expired: 'The login took too long. Try again.',
  refused: 'This account may not open the map.', failed: 'The login did not work. Try again.',
}
let current: AccessState | undefined

const post = (body: object) => fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.status, () => 0)

/** Shows the map to those who may see it, and a login to the others. */
export function Door({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccessState>(), [trouble, setTrouble] = useState<string>()
  const ask = () => fetch('/api/access', { cache: 'no-store' }).then((r) => (r.ok ? r.json() as Promise<AccessState> : { needed: false } as AccessState))
    // Without a server the map itself says that it is lost.
    .catch((): AccessState => ({ needed: false })).then((s) => {
      // A screen opens on its own view, unless the address asks for another.
      if (s.kiosk && !location.search) return location.replace(`/?${s.kiosk}`)
      current = s; setState(s)
    })
  useEffect(() => {
    const url = new URL(location.href), why = url.searchParams.get('login')
    if (why) { setTrouble(reasons[why] ?? reasons.failed); url.searchParams.delete('login'); history.replaceState(null, '', url) }
    // Behind the #, where it is not sent with the address and stays out of every log.
    const token = location.hash.match(/^#kiosk=([\w-]+)$/)?.[1]
    if (!token) return void ask()
    history.replaceState(null, '', location.pathname + location.search)
    void post({ kiosk: token }).then((status) => { if (status === 401) setTrouble('This link for a screen is not valid any more.'); void ask() })
  }, [])
  if (!state) return null
  if (!state.needed || state.name !== undefined) return children
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const password = new FormData(e.currentTarget).get('password')
    const status = await post({ password })
    if (status === 204) return void ask()
    setTrouble(status === 401 ? 'That is not the password.' : status === 429 ? 'Too many tries. Wait a minute.' : 'The server is not answering.')
  }
  return (
    <main className="door">
      <h1>Homelab Universe</h1>
      {trouble ? <p role="alert">{trouble}</p> : <p>Log in to see this homelab.</p>}
      {state.provider && <a href="/api/oidc/start">Continue with {state.provider}</a>}
      {state.password && <form onSubmit={(e) => void send(e)}>
        <label>Password<input name="password" type="password" autoComplete="current-password" required autoFocus={!state.provider} /></label>
        <button>Log in</button>
      </form>}
    </main>
  )
}

/** Whether this page may look after the map. Without a login everybody sees everything already. */
export const mayManage = () => !!current && (current.needed ? !!current.manage : true)

/** Who has come in, and the way out. Nothing when no login is needed. */
export const Leave = () => (current?.name === undefined ? null
  : <p className="fine">Logged in as {current.name}. <button className="link" onClick={() => void fetch('/api/logout', { method: 'POST' }).then(() => location.reload())}>Log out</button></p>)
