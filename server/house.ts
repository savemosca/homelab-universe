/**
 * What the map keeps about its own door: links for screens, who came in, and since when old logins no longer count. One small file beside the history.
 * Of a link only its mark is kept, so the file opens nothing.
 */
import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { MOST_SCREENS, VIEW, type Happening } from '../shared/manage.ts'

const time = z.iso.datetime(), kept = z.object({
  screens: z.array(z.object({ id: z.string().max(40), name: z.string().max(60), token: z.string().regex(/^sha256:[\da-f]{64}$/), view: z.string().regex(VIEW), by: z.string().max(80), at: time })).max(MOST_SCREENS).default([]),
  /** When each screen was last here, by the mark of its token: also for those in the config. */
  seen: z.record(z.string(), time).default({}),
  log: z.array(z.object({ at: time, what: z.enum(['login', 'refused', 'wrong-password', 'screen-added', 'screen-removed', 'closed-all']), who: z.string().max(80).optional(), about: z.string().max(80).optional() })).default([]),
  closedAt: time.optional(),
})
type Kept = z.infer<typeof kept>
const FILE = 'access.json', MOST = 60
/** A screen asks all the time. Its last visit is written down no more often than this. */
const SELDOM = 10 * 60000

export class House {
  #kept: Kept = kept.parse({})
  #turn: Promise<unknown> = Promise.resolve()
  readonly dir?: string
  constructor(dir?: string) { this.dir = dir }
  get screens() { return this.#kept.screens }
  get log(): Happening[] { return this.#kept.log }
  get closedAt() { return this.#kept.closedAt }
  seen(token: string) { return this.#kept.seen[token] }

  /** A file that cannot be understood stops the start: to go on without it would forget that all logins were ended, and overwrite it. */
  async load() {
    if (!this.dir) return this
    const text = await readFile(join(this.dir, FILE), 'utf8').catch((error: NodeJS.ErrnoException) => { if (error.code === 'ENOENT') return; throw new Error(`${FILE} in HISTORY_DIR cannot be read: ${error.code}`) })
    if (text === undefined) return this
    try { this.#kept = kept.parse(JSON.parse(text)) } catch { throw new Error(`${FILE} in HISTORY_DIR is damaged. Remove it to start without screens`) }
    return this
  }
  /** In turn, whole or not at all. What cannot be written is not true either: the caller hears of it. */
  #change(next: (now: Kept) => Kept): Promise<void> {
    const done = this.#turn.then(async () => {
      const now = next(this.#kept)
      if (this.dir) {
        const part = join(this.dir, `${FILE}.part`)
        await mkdir(this.dir, { recursive: true })
        await writeFile(part, JSON.stringify(now), { mode: 0o600 })
        await chmod(part, 0o600)
        await rename(part, join(this.dir, FILE))
      }
      this.#kept = now
    })
    this.#turn = done.catch(() => {})
    return done
  }
  #with(now: Kept, what: Happening['what'], who?: string, about?: string): Kept {
    return { ...now, log: [{ at: new Date().toISOString(), what, ...(who && { who: who.slice(0, 80) }), ...(about && { about: about.slice(0, 80) }) }, ...now.log].slice(0, MOST) }
  }
  /** Also for the log of the server, on one line whatever the name holds. Does not hold anybody up. */
  note(what: Happening['what'], who?: string) {
    console.log(`Access: ${what}${who ? ` ${JSON.stringify(who.slice(0, 80))}` : ''}`)
    void this.#change((now) => this.#with(now, what, who)).catch((error: NodeJS.ErrnoException) => console.warn(`The access log was not kept: ${error.code ?? 'unknown error'}`))
  }
  async add(screen: Omit<Kept['screens'][number], 'at'>) {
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
  async closeAll(by: string) {
    await this.#change((now) => this.#with({ ...now, closedAt: new Date().toISOString() }, 'closed-all', by))
    console.log(`Access: closed-all by ${JSON.stringify(by)}`)
  }
  visit(token: string, now = Date.now()) {
    if (now - Date.parse(this.seen(token) ?? '1970-01-01T00:00:00Z') < SELDOM) return
    void this.#change((k) => ({ ...k, seen: { ...k.seen, [token]: new Date(now).toISOString() } })).catch(() => {})
  }
}
