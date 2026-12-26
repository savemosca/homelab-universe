import type { Body } from '../shared/universe.ts'

/** Names of the icons that exist, from the public lists of two icon collections. Matching happens here: nothing is sent. */
const CDN = 'https://cdn.jsdelivr.net/gh/'
const lists = [
  { base: `${CDN}homarr-labs/dashboard-icons/`, file: 'tree.json', names: (d: unknown) => (d as { png: string[] }).png.map((n) => n.replace(/\.png$/, '')) },
  { base: `${CDN}selfhst/icons/`, file: 'index.json', names: (d: unknown) => (d as { Reference: string; PNG: string }[]).filter((i) => i.PNG === 'Yes').map((i) => i.Reference) },
]
export class Catalogue {
  private found = new Map<string, Set<string>>()

  async load() {
    await Promise.all(lists.map(async ({ base, file, names }) => {
      try {
        const response = await fetch(base + file, { signal: AbortSignal.timeout(10000), redirect: 'error' })
        if (response.ok) this.found.set(base, new Set(names(await response.json())))
      } catch { /* Without the list the obvious name is tried, as before. */ }
    }))
  }
  add(base: string, names: string[]) { this.found.set(base, new Set(names)) }

  /** Whether an address leads to an icon. Undefined when it is not known. */
  has(url: string): boolean | undefined {
    for (const [base, names] of this.found) if (url.startsWith(`${base}png/`)) return names.has(url.slice(base.length + 4).replace(/\.png$/, ''))
  }
  find(slugs: Iterable<string>): string | undefined {
    for (const slug of slugs) for (const [base, names] of this.found) if (names.has(slug)) return `${base}png/${slug}.png`
  }
  /** The icon of an app, of what it is built on, or of the product it belongs to. */
  suggest(body: Body): string | undefined { return this.find(candidates(body)) }
}

/** What people call it, and what the collections call it. */
const alias: Record<string, string> = {
  argocd: 'argo-cd', adguard: 'adguard-home', cattle: 'rancher', postgres: 'postgresql', mongo: 'mongodb', hermes: 'hermes-agent', 'entra-connect': 'microsoft-entra-id', audiomuse: 'audiomuse-ai', deco: 'tp-link', 'cattle-fleet': 'rancher',
  csi: 'kubernetes', rke2: 'kubernetes', kube: 'kubernetes', nut: 'network-ups-tools', gpu: 'nvidia', dex: 'openid', 'external-dns': 'kubernetes', 'external-secrets': 'kubernetes',
}
const parts = ['postgresql', 'postgres', 'mariadb', 'mysql', 'mongodb', 'mongo', 'redis', 'valkey', 'clickhouse', 'elasticsearch', 'opensearch', 'coredns', 'cloudflare', 'cilium', 'vsphere', 'nvidia', 'grafana', 'prometheus']
/** Words that say what a thing does, not what it is. */
const plain = new Set('agent api apps bootstrap bridge cert controller create default dns edge embeddings exporter file frontend image infrastructure manager media metrics monitoring movie network node operator primary proxy secondary server speaker subtitle sync system web webhook worker'.split(' '))

const slugOf = (text: string) => text.slice(0, 100).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function candidates(body: Body): string[] {
  const workload = slugOf(body.id.split('/').pop()!), name = slugOf(body.name), out: string[] = []
  const add = (s: string) => { if (plain.has(s)) return; if (alias[s]) out.push(alias[s]); out.push(s, s.replaceAll('-', '')) }
  const own = body.kind === 'app' ? [workload, name] : [name]
  own.forEach(add)
  // A database says more with its own icon than with that of the app it serves.
  if (body.kind === 'app') for (const p of parts) if (own.some((s) => s.split('-').includes(p))) add(p === 'vsphere' ? 'vmware-vcenter' : p)
  for (const s of own) {
    const words = s.split('-')
    // One leading word is enough for apps only: names of machines are ordinary words.
    for (let n = words.length - 1; n >= (body.kind === 'app' ? 1 : 2); n--) add(words.slice(0, n).join('-'))
  }
  if (body.kind === 'app' && body.namespace) add(slugOf(body.namespace).replace(/-(system|operator)$/, ''))
  if (body.kind === 'vm') {
    const os = body.facts.find((f) => /^(os|guest)/i.test(f.label))?.value.toLowerCase() ?? ''
    for (const [word, icon] of [['windows', 'microsoft-windows'], ['ubuntu', 'ubuntu-linux'], ['ubuntu', 'ubuntu'], ['debian', 'debian-linux'], ['debian', 'debian'], ['linux', 'linux']]) if (os.includes(word)) out.push(icon)
  }
  return [...new Set(out)].filter(Boolean)
}
