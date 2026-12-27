import type { Body } from '../../shared/universe.ts'

const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Finds the names of bodies in a text, as they are written on the map. Names of a letter or two, or of plain small words, would light up at random. */
export function finder(bodies: Iterable<Body>) {
  const by = new Map<string, Body>()
  for (const b of bodies) if (b.name.length > 2 && !/^[a-z]{1,6}$/.test(b.name) && (!by.has(b.name) || b.kind === 'app')) by.set(b.name, b)
  const names = [...by.keys()].sort((a, b) => b.length - a.length).map(literal)
  return { by, test: names.length ? new RegExp(`(?<![\\p{L}\\p{N}-])(${names.join('|')})(?![\\p{L}\\p{N}]|-[\\p{L}\\p{N}])`, 'gu') : undefined }
}
export type Finder = ReturnType<typeof finder>
/** Ids of the bodies that a text names, in order. */
export const mentions = (text: string, { by, test }: Finder) => (test ? [...new Set([...text.matchAll(test)].map((m) => by.get(m[1])!.id))] : [])
