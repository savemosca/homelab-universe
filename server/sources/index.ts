import { existsSync, readdirSync } from 'node:fs'
import type { Source } from './source.ts'

/** Every folder beside this file that has an `index.ts`. Only what ships with the program is ever loaded. */
const here = new URL('./', import.meta.url)
export const sources: Source[] = (await Promise.all(readdirSync(here, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => new URL(`${d.name}/index.ts`, here)).filter((f) => existsSync(f))
  .map(async (f) => (await import(f.href) as { default: Source }).default))).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
