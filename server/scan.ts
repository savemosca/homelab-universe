/**
 * Looks for known holes in every image that runs in the cluster, once: made for a nightly CronJob, beside the server.
 * What is in an image never changes, so that list is kept on a volume, and only new images are downloaded.
 */
import { execFile } from 'node:child_process'
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { CoreV1Api, KubeConfig, type V1Pod } from '@kubernetes/client-node'
import type { Findings, Hole } from '../shared/findings.ts'

const run = promisify(execFile)
const KEV = 'https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json'
/** Enough to act on; the counts tell the rest. */
const SHOWN = 12

/** What runs, by content: each image with the names pods use for it. */
export function imagesOf(pods: V1Pod[]) {
  const found = new Map<string, { ref: string; names: Set<string> }>()
  for (const p of pods) {
    if (p.status?.phase === 'Succeeded' || p.status?.phase === 'Failed') continue
    const states = [...p.status?.containerStatuses ?? [], ...p.status?.initContainerStatuses ?? []]
    for (const c of [...p.spec?.containers ?? [], ...p.spec?.initContainers ?? []]) {
      const ref = states.find(s => s.name === c.name)?.imageID?.replace(/^[\w-]+:\/\//, ''), digest = ref?.match(/^[\w.-]+(?::\d+)?\/.+@sha256:([\da-f]{64})$/)?.[1]
      if (!c.image || !ref || !digest) continue
      const one = found.get(digest) ?? { ref, names: new Set<string>() }
      found.set(digest, one)
      one.names.add(c.image)
    }
  }
  return found
}

type Report = { Results?: { Vulnerabilities?: { VulnerabilityID: string; PkgName: string; InstalledVersion: string; FixedVersion?: string; Severity: string; Title?: string }[] }[] }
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
  const { SCAN_DIR = '/scan', TRIVY = 'trivy', NAMESPACE, RESULT = 'homelab-universe-findings', METRICS_URL, ONLY } = process.env
  if (!NAMESPACE) throw new Error('NAMESPACE is not set')
  const boms = join(SCAN_DIR, 'sbom'), part = join(SCAN_DIR, 'part.json')
  await mkdir(boms, { recursive: true })
  const trivy = async (...args: string[]) => (await run(TRIVY, ['--cache-dir', join(SCAN_DIR, 'cache'), '--quiet', ...args], { maxBuffer: 256 * 2 ** 20, timeout: 20 * 60000 })).stdout
  const kc = new KubeConfig()
  if (process.env.KUBERNETES_SERVICE_HOST) kc.loadFromCluster(); else kc.loadFromFile(process.env.KUBECONFIG!)
  const core = kc.makeApiClient(CoreV1Api)
  const images = imagesOf((await core.listPodForAllNamespaces()).items)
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
      const found = worst(JSON.parse(await trivy('sbom', '--skip-db-update', '--skip-java-db-update', '--cache-backend', 'memory', '--format', 'json', bom)) as Report, known)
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
  if (METRICS_URL) await fetch(new URL('/api/v1/import/prometheus', METRICS_URL), { method: 'POST', body: text, signal: AbortSignal.timeout(10000) })
    .then(r => { if (!r.ok) console.warn(`The metrics store answered ${r.status}`) }, () => console.warn('The metrics store is not answering'))
}

// API errors carry whole response bodies: log the status, not the message.
if (import.meta.main) await main().catch(error => { const code = (error as { code?: unknown }).code; console.error(typeof code === 'number' ? `The cluster answered ${code}` : (error as Error).message); process.exitCode = 1 })
