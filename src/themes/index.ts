import type { ThemeAbout } from '../../shared/theme.ts'
import type { Theme, ThemeParts } from './types.ts'

/** A folder with `about.ts` and `index.ts` is a theme. Nothing else has to be told. */
const about = import.meta.glob<ThemeAbout>('./*/about.ts', { eager: true, import: 'default' })
const parts = import.meta.glob<ThemeParts>('./*/index.ts', { eager: true, import: 'default' })

export const themes: Theme[] = Object.entries(about).flatMap(([path, a]) => { const p = parts[path.replace('about.ts', 'index.ts')]; return p ? [{ ...a, ...p }] : [] })
  .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
export const themeById = (id: string) => themes.find((t) => t.id === id) ?? themes[0]
