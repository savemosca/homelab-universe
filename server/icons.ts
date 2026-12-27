import { isIP } from 'node:net'
import type { Body } from '../shared/universe.ts'
import { partOf } from './parts.ts'
import { Catalogue, PRODUCTS, roleOf, slugOf } from './catalogue.ts'

export function iconUrl(icon: string, base?: string): string | undefined {
  if (/^\/[\w.-]+(\/[\w.-]+)*$/.test(icon)) return base && new URL(icon, base).href
  if (/^https?:\/\//i.test(icon)) return icon
  if (/^(mdi|si)-/.test(icon)) return
  const slug = icon.replace(/\.(png|svg)$/i, '')
  if (!/^[\w.-]+$/.test(slug)) return
  const cdn = 'https://cdn.jsdelivr.net/gh/'
  return slug.startsWith('sh-') ? cdn + 'selfhst/icons/png/' + slug.slice(3) + '.png'
    : cdn + 'homarr-labs/dashboard-icons/png/' + slug + '.png'
}

/** Route annotations are written by app authors, so they may only name hosts the owner trusts. */
export function allowedIcon(value: string, extraHosts: string[] = []) {
  if (!URL.canParse(value)) return false
  const url = new URL(value)
  const host = url.hostname.replace(/\.+$/, '')
  return url.protocol === 'https:' && !url.username && !url.password && !!host &&
    !host.startsWith('[') && !isIP(host) && host !== 'localhost' && !host.endsWith('.localhost') &&
    ['cdn.jsdelivr.net', ...extraHosts].includes(host)
}

type Image = { type: string; data: Buffer }

async function download(url: string): Promise<Image | undefined> {
  const limit = 1024 * 1024
  const response = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: 'error' })
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  if (!response.ok || !response.body || !type || !/^image\/[\w.+-]+$/.test(type)
    || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel()
    // Busy is not the same as absent.
    if (response.status >= 500 || response.status === 429) throw new Error('not now')
    return
  }
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > limit) return
    chunks.push(chunk)
  }
  if (size) return { type, data: Buffer.concat(chunks) }
}

export class Icons {
  private upstream = new Map<string, string>()
  private cache = new Map<string, { expires: number; bytes: number; image: Promise<Image | undefined> }>()
  private held = 0
  private active = 0
  private waiting: (() => void)[] = []

  /** A few downloads at a time. */
  private async fetch(url: string) {
    if (this.active >= 8) await new Promise<void>((go) => this.waiting.push(go))
    else this.active++
    try { return await download(url) } finally { const next = this.waiting.shift(); if (next) next(); else this.active-- }
  }
  private drop(url: string) {
    this.held -= this.cache.get(url)?.bytes ?? 0
    this.cache.delete(url)
  }

  /** Catalogue names that turned out not to exist, so that browsers stop asking. */
  private missing = new Map<string, number>()

  private hosts: string[]
  readonly catalogue: Catalogue
  private remote: boolean
  constructor(hosts: string[] = [], catalogue = new Catalogue(), remote = true) { this.hosts = hosts; this.catalogue = catalogue; this.remote = remote }
  /** Without the public catalogues, only the hosts that the config names. */
  private allowed(url: string) { return allowedIcon(url, this.hosts) && (this.remote || this.hosts.includes(new URL(url).hostname)) }

  publish(bodies: Body[]) {
    this.upstream.clear()
    for (const body of bodies) {
      const gone = !body.icon || !this.allowed(body.icon) || this.catalogue.has(body.icon) === false || (this.missing.get(body.icon) ?? 0) > Date.now()
      if (gone && (body.kind === 'app' || body.kind === 'vm' || body.kind === 'device')) body.icon = this.catalogue.suggest(body) ?? (body.icon && this.catalogue.has(body.icon) === false ? undefined : body.icon)
      if (body.icon && this.allowed(body.icon)) {
        this.upstream.set(body.id, body.icon)
        if ((this.missing.get(body.icon) ?? 0) > Date.now()) delete body.icon
        else body.icon = this.address(body.id)
      } else delete body.icon
    }
    // The parts of a product carry its icon, with a mark: product-api that of Product, beside it.
    // Cert-manager and VictoriaMetrics only sound like parts: what has a logo under its full name is a product.
    const part = (b: Body) => (this.catalogue.named([b.id.split('/').pop()!.toLowerCase()]) ? undefined : partOf(b))
    const wholes = bodies.filter((b) => b.kind === 'app' && b.icon && !part(b)).sort((a, b) => Number(!!b.url) - Number(!!a.url))
    for (const body of bodies) {
      const it = part(body), workload = body.id.split('/').pop()!
      if (body.kind !== 'app' || (body.icon && !it)) continue
      const whole = wholes.find((b) => b !== body && b.namespace === body.namespace && [slugOf(b.name), b.id.split('/').pop()!].some((n) => n.length > 3 && `${workload}-`.startsWith(`${n}-`)))
      const base = whole ? this.upstream.get(whole.id) : it && this.catalogue.named(it.of)
      if (it?.store) {
        // Without its product a database is just that, and shows its own logo.
        const own = this.upstream.get(body.id)
        if (!base || !own || base === own) continue
        this.upstream.set(`${body.id}#mark`, own)
        body.badge = this.address(`${body.id}#mark`)
      } else if (it && (base || body.icon)) body.badge = `/icons/parts/${it.mark}.svg`
      if (!base) continue
      this.upstream.set(body.id, base)
      body.icon = this.address(body.id)
    }
    // Own pictures, for what has a task and no brand.
    for (const body of bodies) if (!body.icon) { const role = roleOf(body); if (role) body.icon = role }
  }
  /** Pictures of UniFi products are white, and say that they want a dark ground. */
  private address(id: string) { return `/api/icon/${encodeURIComponent(id)}${this.upstream.get(id)?.startsWith(PRODUCTS) ? '?on=dark' : ''}` }

  get(id: string) {
    const url = this.upstream.get(id)
    if (!url) return
    const cached = this.cache.get(url)
    if (cached && cached.expires > Date.now()) return cached.image
    this.drop(url)
    if (this.cache.size >= 512) this.drop(this.cache.keys().next().value!)
    // A failure on the way says nothing about the icon: the old one stays, and it is asked for again soon.
    let failed = false
    const entry = { expires: Date.now() + 3600000, bytes: 0, image: this.fetch(url).catch(() => { failed = true; return cached?.image }) }
    this.cache.set(url, entry)
    void entry.image.then(image => {
      if (image) {
        this.missing.delete(url)
        if (failed) entry.expires = Date.now() + 60000
        if (this.cache.get(url) !== entry) return
        entry.bytes = image.data.length
        this.held += entry.bytes
        for (const old of this.cache.keys()) { if (this.held <= 24 * 1024 ** 2) break; if (old !== url) this.drop(old) }
        return
      }
      if (failed) { entry.expires = Date.now() + 5000; return }
      for (const [old, until] of this.missing) if (until < Date.now()) this.missing.delete(old)
      entry.expires = Date.now() + 60000
      this.missing.set(url, Date.now() + 600000)
    })
    return entry.image
  }
}
