import { existsSync, readdirSync } from 'node:fs'
import type { ThemeAbout } from '../shared/theme.ts'

/** The themes as data. A folder with an `about.ts` is one; nothing of what they draw is loaded here. */
const folder = new URL('../src/themes/', import.meta.url)
export const themes: ThemeAbout[] = (await Promise.all(readdirSync(folder).sort().map((id) => new URL(`${id}/about.ts`, folder)).filter((f) => existsSync(f)).map(async (f) => (await import(f.href) as { default: ThemeAbout }).default)))
  .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
export const themeOf = (id?: string) => themes.find((t) => t.id === id) ?? themes[0]
