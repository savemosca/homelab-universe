/**
 * Writes what the scan found as VulnerabilityReport objects, the format of Trivy Operator, so that a web page made
 * for it can show every hole. One for each image in a namespace: rewritten only when it changes, removed with the image.
 */
import { createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { CustomObjectsApi, type KubeConfig, type V1Pod } from '@kubernetes/client-node'
import { digestOf, type Report } from './images.ts'

const API = { group: 'aquasecurity.github.io', version: 'v1alpha1', plural: 'vulnerabilityreports' }
const MINE = 'app.kubernetes.io/managed-by', ME = 'homelab-universe', HASH = 'homelab-universe/content'
const LEVELS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN']
/** The reports live in etcd, which the whole cluster depends on: hard limits for one report and for all, and a pause after each write. */
const MOST = 500_000, ALL = 20_000_000, PAUSE = 200
/** An unchanged report is written again after this long, so that its date says when it was last looked at: pages call an old one a scan that stopped. */
const AGAIN = 20 * 3600_000
/** Counted in the summary, but not listed: many, and of little use. */
const COUNTED = ['LOW', 'UNKNOWN']

export type Place = { namespace: string; name: string; image: string; digest: string; owner?: { kind: string; name: string; container: string } }

/** What started a pod, without the parts of its name that change at each release or run. */
function ownerOf(pod: V1Pod): { kind: string; name: string } {
  const { kind = 'Pod', name = pod.metadata?.name ?? '' } = pod.metadata?.ownerReferences?.find(o => o.controller) ?? {}
  if (kind === 'ReplicaSet' && pod.metadata?.labels?.['pod-template-hash']) return { kind: 'Deployment', name: name.replace(/-[^-]+$/, '') }
  if (kind === 'Job' && /-\d{8,}$/.test(name)) return { kind: 'CronJob', name: name.replace(/-\d+$/, '') }
  // The pods of the control plane belong to their node.
  return kind === 'Node' ? { kind: 'Pod', name: pod.metadata?.name ?? '' } : { kind, name }
}

/** `x/y:1@sha256:0` without its digest, in parts. */
function partsOf(image: string) {
  const [, server = 'docker.io', path] = image.replace(/@.*$/, '').match(/^(?:([^/]*[.:][^/]*|localhost)\/)?(.+)$/)!, [, repository, tag] = path.match(/^(.+?)(?::([^:/]+))?$/)!
  return { server, repository, tag }
}

/** One place for each image in a namespace. An image that many apps share is named after the first, main containers before helpers. */
export function placesOf(pods: V1Pod[]) {
  const found = new Map<string, Place & { rank: string }>(), tagged = new Map<string, string>()
  const same = (image: string, digest: string) => { const { server, repository } = partsOf(image); return `${server}/${repository} ${digest}` }
  for (const p of pods) {
    if (p.status?.phase === 'Succeeded' || p.status?.phase === 'Failed') continue
    const helpers = p.spec?.initContainers ?? []
    for (const c of [...p.spec?.containers ?? [], ...helpers]) {
      const digest = digestOf(p, c.name)?.digest, namespace = p.metadata?.namespace
      if (!digest || !namespace || !c.image) continue
      if (partsOf(c.image).tag) tagged.set(same(c.image, digest), c.image)
      const owner = { ...ownerOf(p), container: c.name }, full = `${owner.kind}-${owner.name}-${c.name}`.toLowerCase().replace(/[^a-z\d.-]+/g, '-'), key = `${namespace} ${digest}`
      const name = full.length < 200 ? full : `${full.slice(0, 180)}-${createHash('sha256').update(full).digest('hex').slice(0, 8)}`
      const rank = `${helpers.includes(c) ? 1 : 0}${name}`, old = found.get(key)
      if (!old || rank < old.rank) found.set(key, { namespace, name, image: c.image, digest, owner, rank })
    }
  }
  // Two images in one container of one app, while it is being updated.
  const seen = new Set<string>()
  return [...found.values()].map(({ rank: _, ...place }) => {
    const id = `${place.namespace}/${place.name}`, name = seen.has(id) ? `${place.name}-${place.digest.slice(0, 8)}` : place.name
    seen.add(id)
    // Some name an image by digest alone, while another container says which version that is.
    return { ...place, name, image: partsOf(place.image).tag ? place.image : tagged.get(same(place.image, place.digest)) ?? place.image }
  })
}

/** The labels of Trivy Operator, by which pages name the app. Kubernetes takes no longer value than this. */
const labelsOf = ({ namespace, owner }: Place) => Object.fromEntries(Object.entries(owner ? { 'resource.kind': owner.kind, 'resource.name': owner.name, 'resource.namespace': namespace, 'container.name': owner.container } : {}).filter(([, v]) => v && v.length < 64).map(([k, v]) => [`trivy-operator.${k}`, v]))

/**
 * The body of one report: holes that attackers use first, then the worst, and of those the ones with a fix. What does not fit is left out, but still counted.
 * The format has no field for the first kind, so their title says it: pages show it and search in it.
 */
export function reportOf(place: Place, report: Report, trivy: string, known = new Set<string>(), room = MOST) {
  const { namespace, name, image, digest } = place, labels = { [MINE]: ME, ...labelsOf(place) }
  const holes = new Map<string, ReturnType<typeof one>>()
  const one = (v: NonNullable<NonNullable<Report['Results']>[number]['Vulnerabilities']>[number], target = '') => ({
    vulnerabilityID: v.VulnerabilityID, resource: v.PkgName, installedVersion: v.InstalledVersion ?? '', fixedVersion: v.FixedVersion ?? '',
    severity: LEVELS.includes(v.Severity) ? v.Severity : 'UNKNOWN', title: `${known.has(v.VulnerabilityID) ? '[Exploited] ' : ''}${v.Title?.slice(0, 160) ?? ''}`.trim(), primaryLink: v.PrimaryURL ?? '', publishedDate: v.PublishedDate ?? '', lastModifiedDate: '',
    // Trivy reads a contents list, not the image, and names the file: only the system in brackets says something.
    target: target.replace(/^\/\S+\.json \((.+)\)$/, '$1').slice(0, 160),
  })
  for (const r of report.Results ?? []) for (const v of r.Vulnerabilities ?? []) {
    if (/^linux-(?:libc-dev|headers)/.test(v.PkgName)) continue
    holes.set(`${v.VulnerabilityID} ${v.PkgName} ${v.InstalledVersion}`, one(v, r.Target))
  }
  const all = [...holes.values()].sort((a, b) => Number(known.has(b.vulnerabilityID)) - Number(known.has(a.vulnerabilityID)) || LEVELS.indexOf(a.severity) - LEVELS.indexOf(b.severity) || Number(!a.fixedVersion) - Number(!b.fixedVersion) || a.vulnerabilityID.localeCompare(b.vulnerabilityID) || a.resource.localeCompare(b.resource))
  const count = (level: string) => all.filter(h => h.severity === level).length
  let size = 0
  const vulnerabilities = all.filter(h => (!COUNTED.includes(h.severity) || known.has(h.vulnerabilityID)) && (size += Buffer.byteLength(JSON.stringify(h)) + 1) < Math.min(room, MOST))
  const { server, repository, tag } = partsOf(image)
  const content = {
    // Without a tag when the image is named by digest alone: an empty one shows as `name:`.
    artifact: { repository, ...tag && { tag }, digest: `sha256:${digest}` }, registry: { server }, os: { family: report.Metadata?.OS?.Family ?? '', name: report.Metadata?.OS?.Name ?? '' },
    scanner: { name: 'Trivy', vendor: 'Aqua Security', version: trivy },
    summary: { criticalCount: count('CRITICAL'), highCount: count('HIGH'), mediumCount: count('MEDIUM'), lowCount: count('LOW'), unknownCount: count('UNKNOWN') }, vulnerabilities,
  }
  const hash = createHash('sha256').update(JSON.stringify([labels, content])).digest('hex').slice(0, 16)
  return { apiVersion: `${API.group}/${API.version}`, kind: 'VulnerabilityReport', metadata: { name, namespace, labels, annotations: { [HASH]: hash } }, report: { updateTimestamp: new Date().toISOString(), ...content } }
}

/** Brings the cluster in line. A report whose image could not be read this time stays as it was. */
export async function publish(kc: KubeConfig, places: Place[], read: (digest: string) => Promise<Report | undefined>, trivy: string, known = new Set<string>(), all = ALL) {
  const api = kc.makeApiClient(CustomObjectsApi), old = new Map<string, { hash?: string; version?: string; at?: string }>(), done = { written: 0, same: 0, removed: 0, failed: 0, bytes: 0 }
  // In pages: together they are too much to hold at once.
  let next: string | undefined
  do {
    const page = await api.listCustomObjectForAllNamespaces({ ...API, resourcePlural: API.plural, labelSelector: `${MINE}=${ME}`, limit: 10, _continue: next }) as { metadata?: { continue?: string }; items: { metadata: { name: string; namespace: string; resourceVersion?: string; annotations?: Record<string, string> }; report?: { updateTimestamp?: string } }[] }
    for (const { metadata: m, report } of page.items) old.set(`${m.namespace}/${m.name}`, { hash: m.annotations?.[HASH], version: m.resourceVersion, at: report?.updateTimestamp })
    next = page.metadata?.continue || undefined
  } while (next)
  for (const place of places) {
    const id = `${place.namespace}/${place.name}`, before = old.get(id)
    old.delete(id)
    try {
      const found = await read(place.digest)
      if (!found) { done.failed++; continue }
      const body = reportOf(place, found, trivy, known, all - done.bytes), where = { ...API, namespace: place.namespace }
      done.bytes += Buffer.byteLength(JSON.stringify(body))
      if (before?.hash === body.metadata.annotations[HASH] && Date.now() - Date.parse(before.at ?? '') < AGAIN) { done.same++; continue }
      if (before) await api.replaceNamespacedCustomObject({ ...where, name: place.name, body: { ...body, metadata: { ...body.metadata, resourceVersion: before.version } } })
      else await api.createNamespacedCustomObject({ ...where, body })
      done.written++
      await sleep(PAUSE)
    } catch (error) {
      done.failed++
      console.warn(`Report ${id} was not written: ${(error as { code?: number }).code ?? (error as Error).message}`)
    }
  }
  for (const id of old.keys()) {
    const [namespace, name] = id.split('/')
    await api.deleteNamespacedCustomObject({ ...API, namespace, name }).then(() => { done.removed++; return sleep(PAUSE) }, error => { if ((error as { code?: number }).code !== 404) done.failed++ })
  }
  return done
}
