import type {
  V1Deployment, V1StatefulSet, V1DaemonSet, V1Pod, V1Node, V1Service, V1CronJob,
  V1PersistentVolume, V1Ingress, V1Container, V1PodSpec, V1Taint, V1PersistentVolumeClaim, V1LabelSelector, V1ObjectMeta, V1PodTemplateSpec } from '@kubernetes/client-node'
import { discover } from './discover.ts'
import type { Body, Link, Moon, Schedule, Volume } from '../../../shared/universe.ts'
import type { Findings, Hole } from '../../../shared/findings.ts'
import type { Config } from '../../config.ts'
import { firstSystem, type Draft } from '../source.ts'
import type { KubernetesSettings } from './index.ts'
import { iconUrl } from '../../icons.ts'

type Resource = { metadata?: V1ObjectMeta }
type Usage = { cpu?: string; memory?: string }
type Backend = { name: string; namespace?: string; kind?: string; group?: string }
type Route = Resource & { plain?: boolean; status?: { parents?: { conditions?: { type: string; status: string }[] }[] }; spec?: { parentRefs?: { name: string; namespace?: string }[]; hostnames?: string[]; rules?: { backendRefs?: Backend[] }[] } }
export interface Lists {
  deployments?: V1Deployment[]
  statefulSets?: V1StatefulSet[]
  daemonSets?: V1DaemonSet[]
  pods?: V1Pod[]
  nodes?: V1Node[]
  services?: V1Service[]
  volumes?: V1PersistentVolume[]
  claims?: V1PersistentVolumeClaim[]
  cronJobs?: V1CronJob[]
  routes?: Route[]
  ingresses?: V1Ingress[]
  podMetrics?: (Resource & { containers: { usage: Usage }[] })[]
  nodeMetrics?: (Resource & { usage: Usage })[]
  snapshots?: (Resource & { spec?: { source?: { persistentVolumeClaimName?: string } }; status?: { readyToUse?: boolean; creationTime?: string } })[]
  findings?: Findings
}

const scales = new Map<string, number>([['', 1], ['n', 1e-9], ['u', 1e-6], ['m', 1e-3]])
for (const [i, unit] of [...'KMGTPE'].entries()) {
  scales.set(unit.toLowerCase() === 'k' ? 'k' : unit, 1000 ** (i + 1))
  scales.set(unit + 'i', 1024 ** (i + 1))
}

export function quantity(value?: string | number): number | undefined {
  const match = String(value).match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([a-zA-Z]*)$/)
  if (!match) return
  const result = Number(match[1]) * (scales.get(match[2]) ?? NaN)
  if (Number.isFinite(result)) return result
}

const name = (r: Resource) => r.metadata!.name!
const ns = (r: Resource) => r.metadata?.namespace ?? 'default'
const key = (r: Resource) => ns(r) + '/' + name(r)
const iso = (date?: Date) => date ? new Date(date).toISOString() : undefined
const tidy = (s: string) => s.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase())

function sum(values: (number | undefined)[]) {
  const known = values.filter(v => v !== undefined)
  if (known.length) return known.reduce((a, b) => a + b, 0)
}

function matches(selector?: V1LabelSelector, labels: Record<string, string> = {}) {
  const entries = Object.entries(selector?.matchLabels ?? {})
  const expressions = selector?.matchExpressions ?? []
  return !!(entries.length || expressions.length) &&
    entries.every(([k, v]) => labels[k] === v) &&
    expressions.every(({ key, operator, values }) => {
      const exists = Object.hasOwn(labels, key)
      switch (operator) {
        case 'Exists': return exists
        case 'DoesNotExist': return !exists
        case 'In': return exists && values?.includes(labels[key])
        case 'NotIn': return !exists || !values?.includes(labels[key])
        default: return false
      }
    })
}

/** Selectors may overlap; the owner reference says whose pod it is. */
function owns(kind: string, workload: Resource, pod: V1Pod) {
  const owner = pod.metadata?.ownerReferences?.find(o => o.controller)
  if (!owner) return true
  if (kind !== 'Deployment') return owner.kind === kind && owner.name === name(workload)
  return owner.kind === 'ReplicaSet' && owner.name === name(workload) + '-' + pod.metadata?.labels?.['pod-template-hash']
}

function base(r: Resource, systemId: string): Body {
  return {
    id: key(r), name: tidy(name(r)), systemId, kind: 'app', namespace: ns(r),
    createdAt: iso(r.metadata?.creationTimestamp), status: 'healthy', restarts: 0,
    moons: [], volumes: [], schedules: [], facts: [],
  }
}

function nodeBody(node: V1Node, system: string, usage?: Usage): Body {
  const labels = node.metadata?.labels ?? {}
  const roles = Object.keys(labels).filter(k => k.startsWith('node-role.kubernetes.io/')).map(k => k.split('/')[1])
  const role = roles.includes('control-plane') ? 'control-plane' : roles[0] ?? 'worker'
  const { addresses, nodeInfo, allocatable, conditions } = node.status ?? {}
  const ready = conditions?.find(c => c.type === 'Ready')
  const ratio = (used?: string, total?: string) => {
    const n = quantity(used), d = quantity(total)
    if (n !== undefined && d && d > 0) return Math.max(0, Math.min(1, n / d))
  }
  const body = base(node, system)
  delete body.namespace
  body.kind = 'node'
  body.id = 'node/' + name(node)
  body.name = role + ' ' + name(node).split('.')[0].split('-').at(-1)
  if (ready?.status !== 'True') {
    body.status = 'down'
    body.statusReason = 'The node is not reporting Ready.'
  }
  body.cpuCores = quantity(usage?.cpu)
  body.memoryBytes = quantity(usage?.memory)
  body.cpuRatio = ratio(usage?.cpu, allocatable?.cpu)
  body.memoryRatio = ratio(usage?.memory, allocatable?.memory)
  body.memoryCapacityBytes = quantity(allocatable?.memory)
  body.tainted = !!node.spec?.taints?.some(t => t.effect !== 'PreferNoSchedule') || !!node.spec?.unschedulable
  if (node.spec?.unschedulable) body.cordoned = true
  body.gpu = gpuOf(node)
  const facts = {
    IP: addresses?.find(a => a.type === 'InternalIP')?.address ?? addresses?.[0]?.address,
    Kubelet: nodeInfo?.kubeletVersion, OS: nodeInfo?.osImage ?? nodeInfo?.operatingSystem,
    GPU: body.gpu && gpuText(node, body.gpu), Roles: roles.join(', ') || role,
  }
  for (const [label, value] of Object.entries(facts))
    if (value != null) body.facts.push({ label, value: String(value) })
  return body
}

/** A card that is shared counts as many for Kubernetes. NVIDIA's labels tell how many there really are. */
export function gpuOf(node: V1Node): Body['gpu'] {
  const offered = quantity(node.status?.capacity?.['nvidia.com/gpu'] ?? node.status?.allocatable?.['nvidia.com/gpu']) ?? 0
  if (offered < 1) return
  const real = Number(node.metadata?.labels?.['nvidia.com/gpu.count']), cards = real >= 1 && real <= offered ? real : offered
  return { cards, shares: Math.max(1, Math.floor(offered / cards)) }
}
export function gpuText(node: V1Node, { cards, shares }: { cards: number; shares: number }) {
  const labels = node.metadata?.labels ?? {}, memory = Number(labels['nvidia.com/gpu.memory'])
  const model = labels['nvidia.com/gpu.product']?.replace(/-SHARED$/, '').replaceAll('-', ' ') ?? (cards === 1 ? 'one card' : 'cards')
  return `${cards > 1 ? `${cards} × ` : ''}${model}${memory ? `, ${Math.round(memory / 1024)} GB` : ''}${shares > 1 ? `, in ${shares} shares${cards > 1 ? ' each' : ''}` : ''}`
}

function moon(pod: V1Pod, metrics?: Usage[]): Moon {
  const containers = [...pod.status?.initContainerStatuses ?? [], ...pod.status?.containerStatuses ?? []]
  const ready = pod.status?.conditions?.find(c => c.type === 'Ready')
  const healthy = ready ? ready.status === 'True' : !!pod.status?.containerStatuses?.every(c => c.ready)
  return {
    id: pod.metadata?.uid ?? key(pod), name: name(pod),
    status: pod.status?.phase === 'Failed' ? 'down' : healthy ? 'healthy' : 'degraded',
    nodeId: pod.spec?.nodeName ? 'node/' + pod.spec.nodeName : undefined,
    restarts: containers.reduce((n, c) => n + (c.restartCount ?? 0), 0),
    lastRestart: containers.map(c => iso(c.lastState?.terminated?.finishedAt)).filter(t => t !== undefined).sort().at(-1),
    cpuCores: sum(metrics?.map(u => quantity(u.cpu)) ?? []),
    memoryBytes: sum(metrics?.map(u => quantity(u.memory)) ?? []),
    requestBytes: reserved(pod),
    gpuShares: sum((pod.spec?.containers ?? []).map(c => quantity(c.resources?.limits?.['nvidia.com/gpu']))) || undefined,
  }
}

/** What the scheduler counts: the containers, or a larger one that runs before them. */
function reserved(pod: V1Pod): number {
  const ask = (c: V1Container) => quantity(c.resources?.requests?.memory) ?? 0
  const before = pod.spec?.initContainers ?? [], beside = before.filter(c => c.restartPolicy === 'Always')
  const steady = [...pod.spec?.containers ?? [], ...beside].reduce((n, c) => n + ask(c), 0)
  return Math.max(steady, ...before.filter(c => !beside.includes(c)).map(ask)) + (quantity(pod.spec?.overhead?.memory) ?? 0)
}

/** Whether the rules of a pod let it run on a node; room is another matter. */
function admits(node: V1Node, spec: V1PodSpec): boolean {
  const labels = node.metadata?.labels ?? {}
  if (node.spec?.unschedulable) return false
  if (Object.entries(spec.nodeSelector ?? {}).some(([k, v]) => labels[k] !== v)) return false
  const terms = spec.affinity?.nodeAffinity?.requiredDuringSchedulingIgnoredDuringExecution?.nodeSelectorTerms
  if (terms && !terms.some(t => t.matchExpressions?.length && matches({ matchExpressions: t.matchExpressions }, labels))) return false
  const tolerated = (t: V1Taint) => t.effect === 'PreferNoSchedule' || spec.tolerations?.some(o => (!o.effect || o.effect === t.effect)
    && (o.operator === 'Exists' ? !o.key || o.key === t.key : o.key === t.key && (o.value ?? '') === (t.value ?? '')))
  if (!(node.spec?.taints ?? []).every(tolerated)) return false
  // Whole devices, such as a GPU, that only some nodes offer.
  return spec.containers.every(c => Object.keys(c.resources?.limits ?? {}).every(r => !r.includes('/') || (quantity(node.status?.allocatable?.[r]) ?? 0) > 0))
}

/** The worst of all its images. */
function risk(images: string[], { images: known }: Findings): Body['risk'] {
  const found = images.flatMap(i => known[i] ?? [])
  const holes = [...new Map(found.flatMap(f => f.holes).map((h): [string, Hole] => [`${h.id} ${h.pkg}`, h])).values()].sort((a, b) => Number(!!b.exploited) - Number(!!a.exploited))
  if (holes.length) return { exploited: found.reduce((n, f) => n + f.exploited, 0), critical: found.reduce((n, f) => n + f.critical, 0), holes: holes.slice(0, 12) }
}

/** Whether some image has no result: started since the scan, or not readable. */
const unscanned = (images: string[], { images: known, failed }: Findings): Body['unscanned'] => {
  const without = images.filter(i => !known[i])
  if (without.length) return without.some(i => failed.includes(i)) ? 'failed' : 'new'
}

/** registry:5000/name:tag@sha256:… */
const tag = (image?: string) => image?.split('@')[0].split('/').at(-1)?.split(':')[1]

function setHealth(body: Body, desired: number, ready: number, pods: V1Pod[]) {
  body.replicas = { desired, ready }
  if (!desired) {
    body.status = 'dormant'
    body.statusReason = 'The workload is scaled to zero.'
    return
  }
  for (const pod of pods) {
    const containers = [...pod.status?.initContainerStatuses ?? [], ...pod.status?.containerStatuses ?? []]
    const problem = containers.map(c => c.state?.waiting?.reason)
      .find(reason => reason && !['ContainerCreating', 'PodInitializing'].includes(reason))
    if (problem) {
      body.status = 'degraded'
      body.statusReason = `Pod ${name(pod)} is waiting because of ${problem}.`
      return
    }
  }
  if (ready < desired) {
    body.status = ready ? 'degraded' : 'down'
    body.statusReason = `${ready} of ${desired} replicas are ready.`
  }
}

type App = { body: Body; labels?: Record<string, string>; workload: string; route?: Route; template?: V1PodTemplateSpec }

const resolved = (r: Route) => (r.status?.parents ?? []).some(p => p.conditions?.some(c => c.type === 'ResolvedRefs' && c.status === 'True'))

/** An Ingress says the same as routes, in other words: one for each name in it. A name with a wildcard is no address, so those come last. */
const asRoutes = (i: V1Ingress): Route[] => (i.spec?.rules ?? []).map(r => ({
  metadata: i.metadata, plain: !i.spec?.tls?.length && !/websecure|https/.test(i.metadata?.annotations?.['traefik.ingress.kubernetes.io/router.entrypoints'] ?? ''),
  spec: { hostnames: r.host && !r.host.startsWith('*') ? [r.host] : [], rules: [{ backendRefs: r.http?.paths.flatMap(p => p.backend.service ? [{ name: p.backend.service.name }] : []) }] },
}))

function assignRoutes(apps: App[], routes: Route[], services: V1Service[], publicRoutes: string[], iconBase?: string) {
  const published = (r: Route) => [r.metadata?.annotations, r.metadata?.labels].some(m => Object.entries(m ?? {}).some(([k, v]) => publicRoutes.includes(`${k}=${v}`)))
  const selectors = new Map(services.map(s => [key(s), s.spec?.selector]))
  for (const route of routes) {
    const candidates = new Set<App>()
    for (const rule of route.spec?.rules ?? []) {
      for (const ref of rule.backendRefs ?? []) {
        if (ref.group || (ref.kind && ref.kind !== 'Service')) continue
        const namespace = ref.namespace ?? ns(route)
        // Into another namespace only if the gateway confirms that it was allowed there.
        if (namespace !== ns(route) && !resolved(route)) continue
        const matchLabels = selectors.get(namespace + '/' + ref.name)
        for (const app of apps)
          if (app.body.namespace === namespace && matches({ matchLabels }, app.labels)) candidates.add(app)
      }
    }
    const app = [...candidates].find(a => a.workload === name(route)) ?? candidates.values().next().value
    if (app && (!app.route || (name(route) === app.workload && name(app.route) !== app.workload))) app.route = route
  }
  for (const { body, workload, route } of apps) {
    const annotations = route?.metadata?.annotations
    body.name = annotations?.['gethomepage.dev/name']?.slice(0, 100) || body.name
    body.description = annotations?.['gethomepage.dev/description']?.slice(0, 400)
    body.icon = iconUrl(annotations?.['gethomepage.dev/icon'] || workload, iconBase)
    const host = route?.spec?.hostnames?.[0]
    if (host) body.url = (route?.plain ? 'http://' : 'https://') + host
    if (host && route && published(route)) body.reach = 'internet'
    // The gateway is known by its Service, which has an address for the whole network.
    const door = route?.spec?.parentRefs?.[0], entrance = door && services.find(s => ns(s) === (door.namespace ?? ns(route)) && s.spec?.type === 'LoadBalancer')
    const gateway = entrance && apps.find(a => a.body.namespace === ns(entrance) && matches({ matchLabels: entrance.spec?.selector }, a.labels))
    if (host && gateway && gateway.body !== body) body.via = gateway.body.id
  }
}

export function mapKubernetes(lists: Lists, config: Config, k: KubernetesSettings) {
  const first = firstSystem(config), runs: Draft['runs'] = new Map()
  const systems = new Map(config.systems.flatMap(s => s.namespaces.map(n => [n, s.id] as const)))
  const system = (r: Resource) => systems.get(ns(r)) ?? k.defaultSystem ?? first
  const ignored = (r: Resource) => k.ignoreNamespaces.includes(ns(r)) || k.ignoreWorkloads.includes(key(r))
  const nodeMetrics = new Map(lists.nodeMetrics?.map(m => [name(m), m.usage]))
  const bodies = (lists.nodes ?? []).map(n => nodeBody(n, k.nodesSystem ?? first, nodeMetrics.get(name(n))))
  const nodes = new Set(bodies.map(b => b.id)), usual = bodies.filter(b => !b.tainted).map(b => b.id).join()
  const held = Map.groupBy((lists.pods ?? []).filter(p => !['Succeeded', 'Failed'].includes(p.status?.phase ?? '')), p => 'node/' + p.spec?.nodeName)
  for (const b of bodies) if (lists.pods) b.reservedBytes = sum(held.get(b.id)?.map(reserved) ?? []) ?? 0
  const metrics = new Map(lists.podMetrics?.map(m => [key(m), m.containers.map(c => c.usage)]))
  const claims = new Map(lists.claims?.map(c => [key(c), quantity(c.status?.capacity?.storage)]))
  const mounts = new Map<string, { id: string; volume: Volume }>()
  const links: Link[] = []
  if (k.nodesRunOn) for (const node of bodies) links.push({ from: node.id, to: k.nodesRunOn, kind: 'runs-on' })
  // A share path such as //server/films names the machine that keeps the data.
  const sources = new Map(lists.volumes?.map(v => {
    const nfs = v.spec?.nfs
    const share = v.spec?.csi?.volumeAttributes?.source ?? (nfs && `//${nfs.server}${nfs.path}`)
    return [`${v.spec?.claimRef?.namespace}/${v.spec?.claimRef?.name}`,
      { source: share ?? v.spec?.storageClassName, host: k.storageHosts[share?.match(/^\/\/([^/]+)/)?.[1] ?? ''] }]
  }))
  const taken = new Map<string, string>(), care = k.volumeCopies
  for (const s of lists.snapshots ?? []) {
    const claim = `${ns(s)}/${s.spec?.source?.persistentVolumeClaimName}`, at = s.status?.creationTime
    if (s.status?.readyToUse && at && at > (taken.get(claim) ?? '')) taken.set(claim, at)
  }
  const apps: App[] = []
  const scaled = [
    ...(lists.deployments ?? []).map(r => ({ r, kind: 'Deployment' })),
    ...(lists.statefulSets ?? []).map(r => ({ r, kind: 'StatefulSet' })),
  ]
  const workloads = [
    ...scaled.map(({ r, kind }) =>
      ({ r, kind, desired: r.spec?.replicas ?? 1, ready: r.status?.readyReplicas ?? 0 })),
    ...(lists.daemonSets ?? []).map(r =>
      ({ r, kind: 'DaemonSet', desired: r.status?.desiredNumberScheduled ?? 0, ready: r.status?.numberReady ?? 0 })),
  ]
  const used = new Set<string>(), podsIn = Map.groupBy(lists.pods ?? [], ns)
  for (const { r, kind, desired, ready } of workloads) {
    if (ignored(r)) continue
    const body = base(r, system(r))
    // A Deployment and a StatefulSet may share a name.
    if (used.has(body.id)) body.id += '.' + kind.toLowerCase()
    used.add(body.id)
    const template = r.spec?.template
    const pods = (podsIn.get(ns(r)) ?? []).filter(p => p.status?.phase !== 'Succeeded'
      && matches(r.spec?.selector, p.metadata?.labels) && owns(kind, r, p))
    body.version = tag(template?.spec?.containers[0]?.image)
    const images = [...new Set([...template?.spec?.containers ?? [], ...template?.spec?.initContainers ?? []].flatMap(c => c.image ?? []))], labels = { ...r.metadata?.labels, ...template?.metadata?.labels }
    if (lists.findings) {
      body.risk = risk(images, lists.findings)
      // The scan reads what runs, so it never sees an app that is scaled to zero.
      if (desired) body.unscanned = unscanned(images, lists.findings)
    }
    // What only prepares the start, often the client of a database, is not the app.
    runs.set(body.id, { images: (template?.spec?.containers ?? []).flatMap(c => c.image ?? []), names: [name(r), labels['app.kubernetes.io/name'], labels['helm.sh/chart']?.replace(/-v?\d.*$/, '')].flatMap(n => n ?? []) })
    if (kind === 'DaemonSet') body.perNode = true
    else if (template?.spec) {
      const allowed = (lists.nodes ?? []).filter(n => admits(n, template.spec!)).map(n => 'node/' + name(n))
      if (allowed.join() !== usual) body.hosts = allowed
      if (template.spec.affinity?.podAntiAffinity?.requiredDuringSchedulingIgnoredDuringExecution?.some(t => t.topologyKey === 'kubernetes.io/hostname' && matches(t.labelSelector, template.metadata?.labels))) body.spread = true
    }
    body.moons = pods.map(p => moon(p, metrics.get(key(p))))
    body.restarts = sum(body.moons.map(m => m.restarts)) ?? 0
    body.cpuCores = sum(body.moons.map(m => m.cpuCores))
    body.memoryBytes = sum(body.moons.map(m => m.memoryBytes))
    setHealth(body, desired, ready, pods)
    for (const to of new Set(body.moons.map(m => m.nodeId)))
      if (to && nodes.has(to)) links.push({ from: body.id, to, kind: 'runs-on' })

    for (const v of template?.spec?.volumes ?? []) {
      const claim = v.persistentVolumeClaim?.claimName
      if (!claim || body.volumes.some(vol => vol.name === claim)) continue
      const id = ns(r) + '/' + claim
      const first = mounts.get(id)
      const { source, host } = sources.get(id) ?? {}
      const volume = { name: claim, capacityBytes: claims.get(id), source, shared: !!first, snapshot: taken.get(id),
        // What is on a share is kept by the machine that serves it.
        ...(care && !source?.startsWith('//') && !care.elsewhere.includes(id) && !care.disposable.includes(id) && { unsaved: true }) }
      if (host && !links.some(l => l.from === body.id && l.to === host))
        links.push({ from: body.id, to: host, kind: 'depends-on', label: 'Storage' })
      body.volumes.push(volume)
      if (first) {
        first.volume.shared = true
        links.push({ from: first.id, to: body.id, kind: 'shares-storage', label: claim })
      } else mounts.set(id, { id: body.id, volume })
    }
    bodies.push(body)
    apps.push({ body, labels: template?.metadata?.labels, workload: name(r), template })
  }
  assignRoutes(apps, [...lists.routes ?? [], ...(lists.ingresses ?? []).flatMap(asRoutes).sort((x, y) => (y.spec?.hostnames?.length ?? 0) - (x.spec?.hostnames?.length ?? 0))], lists.services ?? [], k.publicRoutes, config.iconBase)
  // Machines of the config, by address.
  const places = new Map(config.systems.flatMap(s => s.bodies.flatMap(b => (b.kind !== 'network' && b.facts?.IP ? [[String(b.facts.IP), b.id] as const] : []))))
  const speakers = apps.map(({ body, labels, route, template }) => ({ id: body.id, namespace: body.namespace ?? '', labels, template, host: route?.spec?.hostnames?.[0]?.toLowerCase() }))
  for (const l of discover(speakers, lists.services ?? [], places)) if (!links.some(o => o.kind === 'depends-on' && o.from === l.from && o.to === l.to)) links.push(l)
  apps.sort((a, b) => b.workload.length - a.workload.length)
  for (const job of lists.cronJobs ?? []) {
    if (ignored(job)) continue
    const schedule: Schedule = {
      name: name(job), cron: job.spec!.schedule, suspended: job.spec?.suspend ?? false,
      lastRun: iso(job.status?.lastScheduleTime), lastSuccess: iso(job.status?.lastSuccessfulTime),
    }
    const parent = apps.find(a => a.body.namespace === ns(job) && (name(job) + '-').startsWith(a.workload + '-'))
    if (parent) {
      parent.body.schedules.push(schedule)
      continue
    }
    const body = base(job, system(job))
    body.replicas = { desired: 0, ready: 0 }
    body.schedules.push(schedule)
    if (schedule.suspended) {
      body.status = 'dormant'
      body.statusReason = 'The schedule is suspended.'
    } else if (!job.status?.active?.length && schedule.lastRun && (!schedule.lastSuccess || schedule.lastSuccess < schedule.lastRun)) {
      body.status = 'degraded'
      body.statusReason = 'The latest scheduled run has not reported success.'
    }
    bodies.push(body)
  }
  return { bodies, links, runs }
}
