import type { V1Pod } from '@kubernetes/client-node'
import type { Hole } from '../../shared/findings.ts'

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

/** While an app is updated, one name stands for two images that both run. */
export function both(a: ReturnType<typeof worst> | undefined, b: ReturnType<typeof worst>) {
  if (!a) return b
  const holes = [...new Map([...a.holes, ...b.holes].map(h => [`${h.id} ${h.pkg}`, h])).values()].sort((x, y) => Number(!!y.exploited) - Number(!!x.exploited) || x.id.localeCompare(y.id))
  return { exploited: Math.max(a.exploited, b.exploited), critical: Math.max(a.critical, b.critical), holes: holes.slice(0, SHOWN) }
}
