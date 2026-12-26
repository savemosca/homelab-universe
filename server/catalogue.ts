import type { Body } from '../shared/universe.ts'

/** Names of the icons that exist, from the public lists of two icon collections. Matching happens here: nothing is sent. */
const CDN = 'https://cdn.jsdelivr.net/gh/'
const lists = [
  { base: `${CDN}homarr-labs/dashboard-icons/`, file: 'tree.json', names: (d: unknown) => (d as { png: string[] }).png.map((n) => n.replace(/\.png$/, '')) },
  { base: `${CDN}selfhst/icons/`, file: 'index.json', names: (d: unknown) => (d as { Reference: string; PNG: string }[]).filter((i) => i.PNG === 'Yes').map((i) => i.Reference) },
]
/** What Ubiquiti makes, from its public list: the name of a product and its picture. Matching happens here too. */
export const PRODUCTS = 'https://static.ui.com/fingerprint/ui/'
export interface Product { name: string; icon: string }
interface Listed { sysids?: string[]; product?: { name?: string }; icon?: { id?: string; resolutions?: number[][] } }

export class Catalogue {
  private found = new Map<string, Set<string>>()
  /** By the number of the board, as four hexadecimal digits: names of models differ between the list and the devices. */
  private products = new Map<string, Product>()
  private asked = 0

  async loadProducts() {
    if (this.products.size || Date.now() - this.asked < 3600000) return
    this.asked = Date.now()
    try {
      const response = await fetch(`${PRODUCTS}public.json`, { signal: AbortSignal.timeout(10000), redirect: 'error' })
      if (response.ok) this.addProducts((await response.json() as { devices: Listed[] }).devices)
    } catch { /* Without the list a device keeps its model name and gets no picture. */ }
  }
  addProducts(list: Listed[]) {
    for (const { sysids, product, icon } of list) {
      if (!product?.name || !icon?.id || !/^[\w-]+$/.test(icon.id)) continue
      const size = icon.resolutions?.some(([w]) => w === 257) ? '257x257' : '128x128'
      for (const id of sysids ?? []) if (!this.products.has(id)) this.products.set(id, { name: product.name, icon: `${PRODUCTS}icons/${icon.id}_${size}.png` })
    }
  }
  product(sysid: number | undefined) { return sysid === undefined ? undefined : this.products.get(sysid.toString(16).padStart(4, '0')) }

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
  /** The icon of a product by one of its names. */
  named(names: string[]) { return this.find(names.filter((n) => !plain.has(n) && n.length > 2).flatMap((n) => (alias[n] ? [alias[n], n] : [n, n.replaceAll('-', '')]))) }
  /** The icon of an app, of what it is built on, or of the product it belongs to. */
  suggest(body: Body): string | undefined {
    const named = this.find(candidates(body))
    // For a machine, its task says more than its operating system.
    return named ?? (body.kind === 'vm' && !roleOf(body) ? this.find(systems(body)) : undefined)
  }
}

/** Pictures of ordinary tasks, in public/icons. The first that fits the name counts. */
const roles: [RegExp, string][] = [
  [/homelab.universe/i, '/apple-touch-icon.png'],
  [/domain controller|active directory|\bldap\b/i, 'directory'], [/certificat\w+ authority|\bpki\b|\bca\b/i, 'certificate'],
  [/\bups\b/i, 'ups'], [/file.?server|\bnas\b|\bsmb\b/i, 'files'], [/embedding|vector|rerank/i, 'vectors'],
  [/subtitle/i, 'subtitles'], [/movie|film/i, 'film'], [/voice|speech|xiaozhi/i, 'voice'], [/\bbridge\b/i, 'bridge'], [/bootstrap|\bsetup\b|\binit\b/i, 'setup'],
]
export function roleOf(body: Body): string | undefined {
  if (!['app', 'vm', 'device'].includes(body.kind)) return
  const role = roles.find(([words]) => words.test(body.name))?.[1]
  return role && (role.startsWith('/') ? role : `/icons/${role}.svg`)
}

/** What people call it, and what the collections call it. */
const alias: Record<string, string> = {
  argocd: 'argo-cd', adguard: 'adguard-home', cattle: 'rancher', postgres: 'postgresql', mongo: 'mongodb', hermes: 'hermes-agent', 'entra-connect': 'microsoft-entra-id', audiomuse: 'audiomuse-ai', deco: 'tp-link', 'cattle-fleet': 'rancher',
  csi: 'kubernetes', rke2: 'kubernetes', kube: 'kubernetes', nut: 'network-ups-tools', gpu: 'nvidia', dex: 'openid', kured: 'kubernetes', descheduler: 'kubernetes', macmini: 'apple', 'external-dns': 'kubernetes', 'external-secrets': 'kubernetes',
}
const parts = ['postgresql', 'postgres', 'mariadb', 'mysql', 'mongodb', 'mongo', 'redis', 'valkey', 'clickhouse', 'elasticsearch', 'opensearch', 'coredns', 'cloudflare', 'cilium', 'vsphere', 'nvidia', 'grafana', 'prometheus']
/** Words that say what a thing does, not what it is. */
const plain = new Set('agent api apps bootstrap bridge cert controller create default dns edge embeddings exporter file frontend image infrastructure manager media metrics monitoring movie network node operator primary proxy secondary server speaker subtitle sync system web webhook worker'.split(' '))

export const slugOf = (text: string) => text.slice(0, 100).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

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
  return [...new Set(out)].filter(Boolean)
}

function systems(body: Body): string[] {
  const out: string[] = []
  const os = body.facts.find((f) => /^(os|guest|system)/i.test(f.label))?.value.toLowerCase() ?? ''
  for (const [word, icon] of [['windows', 'microsoft-windows'], ['red hat', 'redhat-linux'], ['red hat', 'red-hat'], ['rocky', 'rocky-linux'], ['photon', 'vmware'], ['ubuntu', 'ubuntu-linux'], ['ubuntu', 'ubuntu'], ['debian', 'debian-linux'], ['debian', 'debian'], ['linux', 'linux']]) if (os.includes(word)) out.push(icon)
  return [...new Set(out)].filter(Boolean)
}
