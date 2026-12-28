import { mkdir, readdir, readFile, rename, stat, statfs, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { gunzip, gzip } from 'node:zlib'
import { changesBetween, downIn, type Mark } from '../shared/changes.ts'
import type { Universe } from '../shared/universe.ts'

const pack = promisify(gzip), unpack = promisify(gunzip)
export const DAY = 24 * 3600000, EVERY = 5 * 60000
/** On disk. In memory it is a day. */
export const KEEP = 30 * DAY
const HOUR = 3600000, LIST = 'marks.json'
/** Some 300 MB for a homelab of 150 apps, even if something changes all the time. */
const MOST = 8000
/** A change is kept at once, but one that repeats at every reading must not fill the disk. */
const SOONEST = 60000

/** Readings of the last 30 days, packed: every five minutes for a day, then one an hour and those with a change; in a folder, or in memory when there is none. */
export class History {
  #marks: Mark[] = []
  #packed = new Map<number, Buffer>()
  #last?: Universe
  #turn: Promise<unknown> = Promise.resolve()
  readonly dir?: string
  readonly keep: number
  constructor(dir?: string, keep = dir ? KEEP : DAY) { this.dir = dir; this.keep = keep }

  get marks(): Mark[] { return this.#marks }
  /** Why the last reading was not kept. */
  trouble?: { at: string; text: string }
  #size?: { at: number; bytes: number; freeBytes: number }
  /** On disk. Counted once a minute at most: there may be thousands of files. */
  async size(now = Date.now()): Promise<{ bytes: number; freeBytes: number } | undefined> {
    if (!this.dir) return
    if (this.#size && now - this.#size.at < 60000) return this.#size
    try {
      const { bavail, bsize } = await statfs(this.dir)
      let bytes = 0
      for (const n of await readdir(this.dir)) bytes += (await stat(join(this.dir, n)).catch(() => undefined))?.size ?? 0
      this.#size = { at: now, bytes, freeBytes: bavail * bsize }
      return this.#size
    } catch { return }
  }
  #failed(what: string, error: unknown) { const text = (error as NodeJS.ErrnoException).code ?? 'unknown error'; this.trouble = { at: new Date().toISOString(), text }; console.warn(`${what}: ${text}`) }
  #file(at: number) { return join(this.dir!, `${at}.json.gz`) }

  /** Takes up what an earlier run left. New readings wait for it. */
  load(now = Date.now()): Promise<void> {
    const done = this.#turn.then(() => this.#load(now)).catch(error => this.#failed('No history on disk', error))
    this.#turn = done
    return done
  }
  async #load(now: number) {
    if (!this.dir) return
    await mkdir(this.dir, { recursive: true })
    const times = (await readdir(this.dir)).flatMap(n => /^\d+\.json\.gz$/.test(n) ? [parseInt(n)] : []).sort((a, b) => a - b)
    // The list spares reading them all again; without it, or with a part of it, they tell themselves.
    const listed = await readFile(join(this.dir, LIST), 'utf8').then(t => new Map((JSON.parse(t) as Mark[]).map(m => [m.at, m]))).catch(() => new Map<number, Mark>())
    for (const at of times) {
      if (now - at > KEEP || at > now) { await unlink(this.#file(at)).catch(() => {}); continue }
      const known = listed.get(at)
      if (known && at !== times.at(-1)) { this.#marks.push(known); this.#last = undefined; continue }
      try {
        const u = JSON.parse(String(await unpack(await readFile(this.#file(at))))) as Universe
        this.#marks.push(known ?? { at, down: downIn(u), ...this.#last && changesBetween(this.#last, u) })
        this.#last = u
      } catch { await unlink(this.#file(at)).catch(() => {}) }
    }
  }

  /** In turn, so that readings stay in order. Never fails: the present matters more than the past. */
  add(u: Universe, now = Date.now()): Promise<void> {
    const done = this.#turn.then(() => this.#add(u, now)).catch(error => this.#failed('A reading was not kept', error))
    this.#turn = done
    return done
  }
  async #add(u: Universe, now: number) {
    const since = now - (this.#marks.at(-1)?.at ?? -Infinity)
    if (since < SOONEST) return
    const what = this.#last ? changesBetween(this.#last, u) : {}
    if (since < EVERY && !what.changes) return
    const data = await pack(JSON.stringify(u))
    if (this.dir) { const part = join(this.dir, 'part'); await writeFile(part, data); await rename(part, this.#file(now)) } else this.#packed.set(now, data)
    this.trouble = undefined
    this.#last = u
    this.#marks = [...this.#marks, { at: now, down: downIn(u), ...what }]
    const gone = this.#outdated(now)
    if (gone.size) {
      this.#marks = this.#marks.filter(m => !gone.has(m.at))
      for (const at of gone) if (this.dir) await unlink(this.#file(at)).catch(() => {}); else this.#packed.delete(at)
    }
    if (this.dir) { const part = join(this.dir, 'part'); await writeFile(part, JSON.stringify(this.#marks)); await rename(part, join(this.dir, LIST)) }
  }
  #outdated(now: number) {
    const gone = new Set<number>(), keep = this.keep
    let hour = -1
    for (const m of this.#marks) {
      const age = now - m.at, its = Math.floor(m.at / HOUR)
      // What changed is the reason to look back.
      if (age > keep || (age > DAY && its === hour && !m.changes)) gone.add(m.at)
      else hour = its
    }
    const left = this.#marks.filter(m => !gone.has(m.at))
    for (const m of left.slice(0, Math.max(0, left.length - MOST))) gone.add(m.at)
    return gone
  }

  /** Packed. Only times in the list exist, so nothing else in the folder can be asked for. */
  async get(at: number): Promise<Buffer | undefined> {
    if (!this.#marks.some(m => m.at === at)) return
    return this.dir ? readFile(this.#file(at)).catch(() => undefined) : this.#packed.get(at)
  }
}
export { unpack }
