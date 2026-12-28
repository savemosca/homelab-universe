import { expect, it } from 'vitest'
import page from '../../docs/events.md?raw'
import type { ThemeAbout } from '../../shared/theme.ts'

const themes = Object.values(import.meta.glob<ThemeAbout>('./*/about.ts', { eager: true, import: 'default' }))

/** docs/events.md compares all themes, and nobody would notice there that a legend has changed. */
it.each(themes.map((t) => [t.name, t] as const))('has every sign of %s in the table of all themes', (_, { legend }) => {
  const said = page.toLowerCase()
  expect(legend.flatMap((g) => g.signs).map((s) => s.name).filter((n) => !said.includes(n.toLowerCase()))).toEqual([])
})
