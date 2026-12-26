import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { gunzip, gzip } from 'node:zlib'
import { changesBetween, downIn, type Mark } from '../shared/changes.ts'
import type { Universe } from '../shared/universe.ts'

const pack = promisify(gzip), unpack = promisify(gunzip)
export const KEEP = 24 * 3600000, EVERY = 5 * 60000
/** A change is kept at once, but one that repeats at every reading must not fill the disk. */
const SOONEST = 60000

/** The readings of the last day, packed: in a folder, or in memory when there is none. */
export class History {
  #marks: Mark[] = []
  #packed = new Map<number, Buffer>()
  #last?: Universe
  #turn: Promise<unknown> = Promise.resolve()
  readonly dir?: string
  constructor(dir?: string) { this.dir = dir }

  get marks(): Mark[] { return this.#marks }
  #file(at: number) { return join(this.dir!, `${at}.json.gz`) }

  /** Takes up what an earlier run left. New readings wait for it. */
  load(now = Date.now()): Promise<void> {
    const done = this.#turn.then(() => this.#load(now)).catch(error => console.warn(`No history on disk: ${(error as NodeJS.ErrnoException).code ?? 'unknown error'}`))
    this.#turn = done
    return done
  }
  async #load(now: number) {
    if (!this.dir) return
    await mkdir(this.dir, { recursive: true })
    const names = await readdir(this.dir), times = names.flatMap(n => /^\d+\.json\.gz$/.test(n) ? [parseInt(n)] : []).sort((a, b) => a - b)
    for (const at of times) {
      if (now - at > KEEP || at > now) { await unlink(this.#file(at)).catch(() => {}); continue }
      try {
        const u = JSON.parse(String(await unpack(await readFile(this.#file(at))))) as Universe
        this.#marks.push({ at, down: downIn(u), ...this.#last && changesBetween(this.#last, u) })
        this.#last = u
      } catch { await unlink(this.#file(at)).catch(() => {}) }
    }
  }

  /** In turn, so that readings stay in order. Never fails: the present matters more than the past. */
  add(u: Universe, now = Date.now()): Promise<void> {
    const done = this.#turn.then(() => this.#add(u, now)).catch(error => console.warn(`A reading was not kept: ${(error as NodeJS.ErrnoException).code ?? 'unknown error'}`))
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
    this.#last = u
    this.#marks = [...this.#marks, { at: now, down: downIn(u), ...what }]
    while (now - this.#marks[0].at > KEEP) {
      const { at } = this.#marks[0]
      this.#marks = this.#marks.slice(1)
      if (this.dir) await unlink(this.#file(at)).catch(() => {}); else this.#packed.delete(at)
    }
  }

  /** Packed. Only times in the list exist, so nothing else in the folder can be asked for. */
  async get(at: number): Promise<Buffer | undefined> {
    if (!this.#marks.some(m => m.at === at)) return
    return this.dir ? readFile(this.#file(at)).catch(() => undefined) : this.#packed.get(at)
  }
}
export { unpack }
