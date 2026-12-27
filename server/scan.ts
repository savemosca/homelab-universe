/**
 * Looks for known holes in every image that runs in the cluster, once: made for a nightly CronJob, beside the server.
 * What is in an image never changes, so that list is kept on a volume, and only new images are downloaded.
 */
import { execFile } from 'node:child_process'
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { CoreV1Api, KubeConfig, type V1Pod } from '@kubernetes/client-node'
import type { Findings, Hole } from '../shared/findings.ts'
import { placesOf, publish } from './reports.ts'

const run = promisify(execFile)
const KEV = 'https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json'
/** Enough to act on; the counts tell the rest. */
const SHOWN = 12

/** The image that a container really runs: where to read it, and its content. */
export function digestOf(pod: V1Pod, container: string) {
  const ref = [...pod.status?.containerStatuses ?? [], ...pod.status?.initContainerStatuses ?? []].find(s => s.name === container)?.imageID?.replace(/^[\w-]+:\/\//, '')
  const digest = ref?.match(/^[\w.-]+(?::\d+)?\/.+@sha256:([\da-f]{64})$/)?.[1]
  return ref && digest ? { ref, digest } : undefined
}

/** What runs, by content: each image with the names pods use for it. */
export function imagesOf(pods: V1Pod[]) {
  const found = new Map<string, { ref: string; names: Set<string> }>()
  for (const p of pods) {
    if (p.status?.phase === 'Succeeded' || p.status?.phase === 'Failed') continue
    for (const c of [...p.spec?.containers ?? [], ...p.spec?.initContainers ?? []]) {
      const is = digestOf(p, c.name)
      if (!c.image || !is) continue
      const { ref, digest } = is
      const one = found.get(digest) ?? { ref, names: new Set<string>() }
      found.set(digest, one)
      one.names.add(c.image)
    }
  }
  return found
}

export type Report = { Metadata?: { OS?: { Family?: string; Name?: string } }; Results?: { Target?: string; Vulnerabilities?: { VulnerabilityID: string; PkgName: string; InstalledVersion: string; FixedVersion?: string; Severity: string; Title?: string; PrimaryURL?: string; PublishedDate?: string }[] }[] }
/** Only what matters: used by attackers, or critical with a fix to install. */
export function worst(report: Report, known: Set<string>) {
  const holes = new Map<string, Hole>()
  for (const v of report.Results?.flatMap(r => r.Vulnerabilities ?? []) ?? []) {
    // A container runs on the kernel of its node: these are only text to compile against.
    if (/^linux-(?:libc-dev|headers)/.test(v.PkgName)) continue
    const exploited = known.has(v.VulnerabilityID)
    if (!exploited && !(v.Severity === 'CRITICAL' && v.FixedVersion)) continue
    // One library is often in an image many times.
    holes.set(`${v.VulnerabilityID} ${v.PkgName}`, { id: v.VulnerabilityID, pkg: v.PkgName, installed: v.InstalledVersion, fixed: v.FixedVersion || undefined, severity: v.Severity.toLowerCase(), exploited: exploited || undefined, title: v.Title?.slice(0, 120) })
  }
  const all = [...holes.values()].sort((a, b) => Number(!!b.exploited) - Number(!!a.exploited) || a.id.localeCompare(b.id)), ids = (list: Hole[]) => new Set(list.map(h => h.id)).size
  return { exploited: ids(all.filter(h => h.exploited)), critical: ids(all.filter(h => h.severity === 'critical')), holes: all.slice(0, SHOWN) }
}

/** For a store that takes the Prometheus text format. */
export function counts({ images, failed }: Findings) {
  const list = Object.values(images), distinct = (pick: (h: Hole) => boolean) => new Set(list.flatMap(i => i.holes.filter(pick).map(h => h.id))).size
  return [
    `homelab_images_scanned ${list.length}`, `homelab_images_failed ${failed.length}`,
    `homelab_images_vulnerable{kind="exploited"} ${list.filter(i => i.exploited).length}`, `homelab_images_vulnerable{kind="critical"} ${list.filter(i => i.critical).length}`,
    `homelab_vulnerabilities{kind="exploited"} ${distinct(h => !!h.exploited)}`,
  ].join('\n') + '\n'
}

async function main() {
  const { SCAN_DIR = '/scan', TRIVY = 'trivy', NAMESPACE, RESULT = 'homelab-universe-findings', METRICS_URL, ONLY, REPORTS } = process.env
  if (!NAMESPACE) throw new Error('NAMESPACE is not set')
  const boms = join(SCAN_DIR, 'sbom'), part = join(SCAN_DIR, 'part.json'), full = join(SCAN_DIR, 'full')
  await mkdir(boms, { recursive: true })
  // Every hole of this run, for the reports: on the volume, as together they do not fit in memory.
  await rm(full, { recursive: true, force: true })
  await mkdir(full)
  const trivy = async (...args: string[]) => (await run(TRIVY, ['--cache-dir', join(SCAN_DIR, 'cache'), '--quiet', ...args], { maxBuffer: 256 * 2 ** 20, timeout: 20 * 60000 })).stdout
  const kc = new KubeConfig()
  if (process.env.KUBERNETES_SERVICE_HOST) kc.loadFromCluster(); else kc.loadFromFile(process.env.KUBECONFIG!)
  const core = kc.makeApiClient(CoreV1Api)
  const pods = (await core.listPodForAllNamespaces()).items, images = imagesOf(pods)
  if (ONLY) for (const [d, i] of images) if (![...i.names].some(n => new RegExp(ONLY).test(n))) images.delete(d)

  const reply = await fetch(KEV, { signal: AbortSignal.timeout(60000) })
  if (!reply.ok) throw new Error(`The list of exploited holes answered ${reply.status}`)
  const known = new Set((await reply.json() as { vulnerabilities: { cveID: string }[] }).vulnerabilities.map(v => v.cveID))
  await trivy('image', '--download-db-only')

  const result: Findings = { at: new Date().toISOString(), images: {}, failed: [] }
  let java = false
  for (const [digest, { ref, names }] of images) {
    const bom = join(boms, `${digest}.json`)
    try {
      if (!await stat(bom).catch(() => undefined)) {
        if (!java) { await trivy('image', '--download-java-db-only'); java = true }
        // One layer at a time and nothing kept: large images must fit in little memory.
        await trivy('image', '--image-src', 'remote', '--platform', 'linux/amd64', '--parallel', '1', '--cache-backend', 'memory', '--skip-java-db-update', '--timeout', '15m', '--format', 'cyclonedx', '--output', part, ref)
        await rename(part, bom)
        console.log(`Read ${ref}`)
      }
      const text = await trivy('sbom', '--skip-db-update', '--skip-java-db-update', '--cache-backend', 'memory', '--format', 'json', bom), found = worst(JSON.parse(text) as Report, known)
      if (REPORTS) await writeFile(join(full, digest), text)
      for (const n of names) result.images[n] = found
    } catch (error) {
      result.failed.push(...names)
      const { stderr, message, killed } = error as Error & { stderr?: string; killed?: boolean }
      console.warn(`Failed ${ref}: ${killed ? 'took too long' : (stderr || message).trim().split('\n').at(-1)?.slice(0, 300)}`)
    }
  }
  // Nothing read at all is a fault of the scan, not good news.
  if (images.size && !Object.keys(result.images).length) throw new Error('No image could be read')
  if (!ONLY) for (const f of await readdir(boms)) if (!images.has(f.replace('.json', ''))) await rm(join(boms, f))

  const text = counts(result)
  console.log(text)
  if (process.env.DRY_RUN) return void console.log(JSON.stringify(result))
  const body = { metadata: { name: RESULT, namespace: NAMESPACE, labels: { 'app.kubernetes.io/name': 'homelab-universe' } }, data: { 'findings.json': JSON.stringify(result) } }
  await core.replaceNamespacedConfigMap({ name: RESULT, namespace: NAMESPACE, body }).catch(error => {
    if ((error as { code?: number }).code !== 404) throw error
    return core.createNamespacedConfigMap({ namespace: NAMESPACE, body })
  })
  if (REPORTS) {
    const version = (JSON.parse(await trivy('version', '--format', 'json')) as { Version: string }).Version
    // An extra: the map has its result already.
    await publish(kc, placesOf(pods), async d => JSON.parse(await readFile(join(full, d), 'utf8').catch(() => 'null')) as Report ?? undefined, version)
      .then(d => console.log(`Reports: ${d.written} written, ${d.same} unchanged, ${d.removed} removed, ${d.failed} not possible, ${Math.round(d.bytes / 1024)} KB in all`), error => console.warn(`The reports were not written: ${(error as { code?: number }).code ?? (error as Error).message}`))
  }
  await rm(full, { recursive: true, force: true })
  if (METRICS_URL) await fetch(new URL('/api/v1/import/prometheus', METRICS_URL), { method: 'POST', body: text, signal: AbortSignal.timeout(10000) })
    .then(r => { if (!r.ok) console.warn(`The metrics store answered ${r.status}`) }, () => console.warn('The metrics store is not answering'))
}

// API errors carry whole response bodies: log the status, not the message.
if (import.meta.main) await main().catch(error => { const code = (error as { code?: unknown }).code; console.error(typeof code === 'number' ? `The cluster answered ${code}` : (error as Error).message); process.exitCode = 1 })
