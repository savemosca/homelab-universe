import type { Body } from '../../shared/universe.ts'

export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const words = (s: string) => ` ${plain(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `

/** Everyday words that are also names of apps: these count only when written as the name is. */
const everyday = new Set(['home', 'media', 'node', 'nodes', 'web', 'app', 'apps', 'server', 'storage', 'network', 'internet', 'default', 'backup', 'proxy', 'dns', 'map', 'music', 'operator', 'agent', 'worker', 'controller', 'exporter', 'test', 'main', 'rete', 'casa'])

/** The bodies that a text names, in the order of their names' length, so that "Sonarr exporter" wins over "Sonarr". */
export function named(bodies: Body[], text: string): Body[] {
  let rest = words(text)
  const out: Body[] = []
  const names = bodies.flatMap((b) => [...new Set([b.name, b.id.split('/').pop()!])].filter((n) => n === b.name || !everyday.has(n)).map((n) => ({ b, n, key: words(n) }))).filter(({ key }) => key.trim().length > 1).sort((x, y) => y.key.length - x.key.length)
  for (const { b, n, key } of names) {
    if (!rest.includes(key) || (everyday.has(key.trim()) && !new RegExp(`(?:^|[^\\p{L}\\p{N}])${n.replace(/[^\p{L}\p{N}]/gu, '\\$&')}(?:$|[^\\p{L}\\p{N}])`, 'u').test(text))) continue
    // The same name may stand for more than one body, as an app and its machine: all count.
    for (const other of names) if (other.key === key && !out.includes(other.b)) out.push(other.b)
    if (!out.includes(b)) out.push(b)
    rest = rest.replaceAll(key, ' ')
  }
  return out
}
