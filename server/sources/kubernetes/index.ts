import { AppsV1Api, BatchV1Api, CoreV1Api, CustomObjectsApi, KubeConfig, NetworkingV1Api, createConfiguration } from '@kubernetes/client-node'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import type { Config } from '../../config.ts'
import { Trouble } from '../../trouble.ts'
import { id, source, text } from '../source.ts'
import { mapKubernetes } from './map.ts'
import type { Findings } from '../../../shared/findings.ts'
import type { Lists } from './map.ts'

const schema = z.strictObject({
  enabled: z.boolean().default(true),
  kubeconfig: text.transform(path => path === '~' ? homedir() :
    path.startsWith('~/') ? join(homedir(), path.slice(2)) : path).optional(),
  context: text.optional(), nodesSystem: id.optional(), defaultSystem: id.optional(),
  nodesRunOn: id.optional(),
  storageHosts: z.record(text, id).default({}),
  ignoreNamespaces: z.array(text).default([]),
  publicRoutes: z.array(text.regex(/^[^=\s]+=\S*$/, 'Expected annotation=value')).default([]),
  /** Looks for volumes that nobody copies. Listed as namespace/claim: those that something else copies, and those that may be lost. */
  volumeCopies: z.strictObject({ elsewhere: z.array(text).default([]), disposable: z.array(text).default([]) }).optional(),
  /** ConfigMap, as namespace/name, where server/scan.ts leaves what it finds. */
  findings: text.regex(/^[^/\s]+\/[^/\s]+$/, 'Expected namespace/name').optional(),
  ignoreWorkloads: z.array(text.regex(/^[^/\s]+\/[^/\s]+$/, 'Expected namespace/name')).default([]),
}).superRefine((k, ctx) => {
  if (!k.enabled || k.kubeconfig) return
  if (!process.env.KUBERNETES_SERVICE_HOST) ctx.addIssue({ code: 'custom', path: ['kubeconfig'], message: 'A kubeconfig is required outside a cluster' })
  if (k.context) ctx.addIssue({ code: 'custom', path: ['context'], message: 'A context requires an explicit kubeconfig' })
})
export type KubernetesSettings = z.infer<typeof schema>

function clients(settings: KubernetesSettings) {
  const kc = new KubeConfig()
  if (settings.kubeconfig) {
    kc.loadFromFile(settings.kubeconfig)
    if (settings.context) kc.setCurrentContext(settings.context)
  } else if (process.env.KUBERNETES_SERVICE_HOST) kc.loadFromCluster()
  else throw new Error('An explicit kubeconfig is required outside a cluster')
  return {
    apps: kc.makeApiClient(AppsV1Api), core: kc.makeApiClient(CoreV1Api),
    batch: kc.makeApiClient(BatchV1Api), custom: kc.makeApiClient(CustomObjectsApi), net: kc.makeApiClient(NetworkingV1Api),
  }
}

function collector(settings: KubernetesSettings, config: Config) {
  let api: ReturnType<typeof clients> | undefined
  return async (signal: AbortSignal) => {
    api ??= clients(settings)
    const { apps, core, batch, custom, net } = api
    const { middleware } = createConfiguration({ promiseMiddleware: [{
      async pre(request) {
        request.setSignal(AbortSignal.any([signal, AbortSignal.timeout(12000)]))
        return request
      },
      async post(response) { return response },
    }] })
    const options = { middleware }
    const missing: string[] = []
    const failed: string[] = []
    // Settle all lists before retrying. Client errors may contain private response bodies.
    async function list<T>(label: string, result: Promise<{ items: T[] }>, optional = false): Promise<T[]> {
      try {
        const { items } = await result
        if (!Array.isArray(items)) throw new Error('Invalid list')
        return items
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code
        // Not every cluster has routes, metrics or snapshots, and that is no fault.
        if (optional && code === 404) return []
        ;(optional ? missing : failed).push(code === undefined ? label : `${label} (${String(code)})`)
        return []
      }
    }
    const customList = (group: string, version: string, plural: string) =>
      custom.listClusterCustomObject({ group, version, plural }, options)
    const [deployments, statefulSets, daemonSets, pods, nodes, volumes, services, claims, cronJobs, routes, podMetrics, nodeMetrics, snapshots, ingresses] =
      await Promise.all([
        list('Deployments', apps.listDeploymentForAllNamespaces({}, options)),
        list('StatefulSets', apps.listStatefulSetForAllNamespaces({}, options)),
        list('DaemonSets', apps.listDaemonSetForAllNamespaces({}, options)),
        list('Pods', core.listPodForAllNamespaces({}, options)),
        list('Nodes', core.listNode({}, options)),
        list('PersistentVolumes', core.listPersistentVolume({}, options), true),
        list('Services', core.listServiceForAllNamespaces({}, options)),
        list('PVCs', core.listPersistentVolumeClaimForAllNamespaces({}, options)),
        list('CronJobs', batch.listCronJobForAllNamespaces({}, options), true),
        list<NonNullable<Lists['routes']>[number]>('HTTPRoutes', customList('gateway.networking.k8s.io', 'v1', 'httproutes'), true),
        list<NonNullable<Lists['podMetrics']>[number]>('pod metrics', customList('metrics.k8s.io', 'v1beta1', 'pods'), true),
        list<NonNullable<Lists['nodeMetrics']>[number]>('node metrics', customList('metrics.k8s.io', 'v1beta1', 'nodes'), true),
        settings.volumeCopies ? list<NonNullable<Lists['snapshots']>[number]>('volume snapshots', customList('snapshot.storage.k8s.io', 'v1', 'volumesnapshots'), true) : undefined,
        list('Ingresses', net.listIngressForAllNamespaces({}, options), true),
      ])
    let findings: Findings | undefined
    const [namespace, name] = settings.findings?.split('/') ?? []
    if (name) try {
      const { data } = await core.readNamespacedConfigMap({ namespace, name }, options)
      findings = JSON.parse(data?.['findings.json'] ?? '') as Findings
    } catch { missing.push('scan results') }
    if (failed.length) throw new Trouble(`Could not list ${failed.join(', ')}.`)
    return {
      ...mapKubernetes({ deployments, statefulSets, daemonSets, pods, nodes, volumes, services, claims,
        cronJobs, routes, ingresses, podMetrics, nodeMetrics, snapshots, findings }, config, settings),
      scan: findings && { at: findings.at, images: Object.keys(findings.images).length, failed: findings.failed.length },
      message: missing.length ? `Unavailable: ${missing.join(', ')}.` : undefined,
    }
  }
}

export default source({
  id: 'kubernetes', name: 'Kubernetes', order: 10, schema,
  systems: ({ nodesSystem, defaultSystem }) => ({ nodesSystem, defaultSystem }),
  open(settings, { config }) {
    const collect = collector(settings, config)
    return {
      async read(signal) {
        const { bodies, links, runs, scan, message } = await collect(signal)
        return (draft) => {
          draft.add(bodies)
          draft.link(links)
          for (const [app, what] of runs) draft.runs.set(app, what)
          if (scan) draft.whole.scan = scan
          return message
        }
      },
    }
  },
})
