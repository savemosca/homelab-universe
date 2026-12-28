/**
 * What the map keeps about its own door: links for screens, who came in, and since when old logins no longer count. One small file beside the history.
 * Of a link only its mark is kept, so the file opens nothing.
 */
import { z } from 'zod'
import { MOST_SCREENS, VIEW, WHAT, type Happening } from '../shared/manage.ts'
import { Kept } from './kept.ts'

const time = z.iso.datetime(), kept = z.object({
  screens: z.array(z.object({ id: z.string().max(40), name: z.string().max(60), token: z.string().regex(/^sha256:[\da-f]{64}$/), view: z.string().regex(VIEW), by: z.string().max(80), at: time })).max(MOST_SCREENS).default([]),
  /** When each screen was last here, by the mark of its token: also for those in the config. */
  seen: z.record(z.string(), time).default({}),
  log: z.array(z.object({ at: time, what: z.enum(WHAT), who: z.string().max(80).optional(), about: z.string().max(80).optional() })).default([]),
  closedAt: time.optional(),
})
type State = z.infer<typeof kept>
const MOST = 60
/** A screen asks all the time. Its last visit is written down no more often than this. */
const SELDOM = 10 * 60000

export class House {
  #file: Kept<typeof kept>
  constructor(dir?: string) { this.#file = new Kept(dir, 'access.json', kept) }
  get dir() { return this.#file.dir }
  get screens() { return this.#file.now.screens }
  get log(): Happening[] { return this.#file.now.log }
  get closedAt() { return this.#file.now.closedAt }
  seen(token: string) { return this.#file.now.seen[token] }
  async load() { await this.#file.load(); return this }
  #change(next: (now: State) => State) { return this.#file.change(next) }
  #with(now: State, what: Happening['what'], who?: string, about?: string): State {
    return { ...now, log: [{ at: new Date().toISOString(), what, ...(who && { who: who.slice(0, 80) }), ...(about && { about: about.slice(0, 80) }) }, ...now.log].slice(0, MOST) }
  }
  /** Also for the log of the server, on one line whatever the name holds. Does not hold anybody up. */
  note(what: Happening['what'], who?: string, about?: string) {
    console.log(`Access: ${what}${who ? ` ${JSON.stringify(who.slice(0, 80))}` : ''}${about ? `, ${JSON.stringify(about.slice(0, 80))}` : ''}`)
    void this.#change((now) => this.#with(now, what, who, about)).catch((error: NodeJS.ErrnoException) => console.warn(`The access log was not kept: ${error.code ?? 'unknown error'}`))
  }
  async add(screen: Omit<State['screens'][number], 'at'>) {
    await this.#change((now) => {
      if (now.screens.length >= MOST_SCREENS) throw new Error('too many')
      return this.#with({ ...now, screens: [...now.screens, { ...screen, at: new Date().toISOString() }] }, 'screen-added', screen.by, screen.name)
    })
    console.log(`Access: screen-added ${JSON.stringify(screen.name)} by ${JSON.stringify(screen.by)}`)
  }
  /** False when there is none by that name. */
  async remove(id: string, by: string) {
    const gone = this.screens.find((s) => s.id === id)
    if (!gone) return false
    await this.#change((now) => { const { [gone.token]: _, ...seen } = now.seen; return this.#with({ ...now, seen, screens: now.screens.filter((s) => s.id !== id) }, 'screen-removed', by, gone.name) })
    console.log(`Access: screen-removed ${JSON.stringify(gone.name)} by ${JSON.stringify(by)}`)
    return true
  }
  /** The link stays as it is. */
  async edit(id: string, { name, view }: { name: string; view: string }) {
    if (!this.screens.some((s) => s.id === id)) return false
    await this.#change((now) => ({ ...now, screens: now.screens.map((s) => (s.id === id ? { ...s, name, view } : s)) }))
    return true
  }
  async closeAll(by: string) {
    await this.#change((now) => this.#with({ ...now, closedAt: new Date().toISOString() }, 'closed-all', by))
    console.log(`Access: closed-all by ${JSON.stringify(by)}`)
  }
  visit(token: string, now = Date.now()) {
    if (now - Date.parse(this.seen(token) ?? '1970-01-01T00:00:00Z') < SELDOM) return
    void this.#change((k) => ({ ...k, seen: { ...k.seen, [token]: new Date(now).toISOString() } })).catch(() => {})
  }
}
