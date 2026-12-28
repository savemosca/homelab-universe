/** One small file of the server's own, in HISTORY_DIR: read once, written whole or not at all, and for nobody else's eyes. */
import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { z } from 'zod'

export class Kept<S extends z.ZodType> {
  now: z.infer<S>
  #turn: Promise<unknown> = Promise.resolve()
  readonly dir?: string
  readonly file: string
  readonly schema: S
  /** It is in the file, and not only here. */
  written = false
  constructor(dir: string | undefined, file: string, schema: S) { this.dir = dir; this.file = file; this.schema = schema; this.now = schema.parse({}) as z.infer<S> }

  /** A file that cannot be understood stops the start: to go on without it would forget who may come in, and overwrite it. */
  async load() {
    if (!this.dir) return
    const text = await readFile(join(this.dir, this.file), 'utf8').catch((error: NodeJS.ErrnoException) => { if (error.code === 'ENOENT') return; throw new Error(`${this.file} in HISTORY_DIR cannot be read: ${error.code}`) })
    if (text === undefined) return
    try { this.now = this.schema.parse(JSON.parse(text)) as z.infer<S>; this.written = true } catch { throw new Error(`${this.file} in HISTORY_DIR is damaged. Put back a copy, or remove it to start without what it held`) }
  }
  /** In turn. What cannot be written is not true either: the caller hears of it. */
  change(next: (now: z.infer<S>) => z.infer<S>): Promise<void> {
    const done = this.#turn.then(async () => {
      const now = next(this.now)
      if (this.dir) {
        const part = join(this.dir, `${this.file}.part`)
        await mkdir(this.dir, { recursive: true })
        await writeFile(part, JSON.stringify(now), { mode: 0o600 })
        await chmod(part, 0o600)
        await rename(part, join(this.dir, this.file))
      }
      this.now = now; this.written = !!this.dir
    })
    this.#turn = done.catch(() => {})
    return done
  }
}
