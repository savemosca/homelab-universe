import { AppsV1Api, BatchV1Api, CoreV1Api, CustomObjectsApi, KubeConfig, createConfiguration } from '@kubernetes/client-node'
import type { Config, KubernetesConfig } from '../config.ts'
import { mapKubernetes } from './kubernetes-map.ts'
import type { Findings } from '../../shared/findings.ts'
import type { Update } from './renovate.ts'
import type { Lists } from './kubernetes-map.ts'

function clients(settings: KubernetesConfig) {
  const kc = new KubeConfig()
  if (settings.kubeconfig) {
    kc.loadFromFile(settings.kubeconfig)
    if (settings.context) kc.setCurrentContext(settings.context)
  } else if (process.env.KUBERNETES_SERVICE_HOST) kc.loadFromCluster()
  else throw new Error('An explicit kubeconfig is required outside a cluster')
  return {
    apps: kc.makeApiClient(AppsV1Api), core: kc.makeApiClient(CoreV1Api),
    batch: kc.makeApiClient(BatchV1Api), custom: kc.makeApiClient(CustomObjectsApi),
  }
}

export function kubernetesCollector(config: Config) {
  let api: ReturnType<typeof clients> | undefined
  return async (updates?: Update[]) => {
    api ??= clients(config.kubernetes!)
    const { apps, core, batch, custom } = api
    const { middleware } = createConfiguration({ promiseMiddleware: [{
      async pre(request) {
        request.setSignal(AbortSignal.timeout(12000))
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
        ;(optional ? missing : failed).push(code === undefined ? label : `${label} (${String(code)})`)
        return []
      }
    }
    const customList = (group: string, version: string, plural: string) =>
      custom.listClusterCustomObject({ group, version, plural }, options)
    const [deployments, statefulSets, daemonSets, pods, nodes, volumes, services, claims, cronJobs, routes, podMetrics, nodeMetrics, snapshots] =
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
        config.kubernetes!.volumeCopies ? list<NonNullable<Lists['snapshots']>[number]>('volume snapshots', customList('snapshot.storage.k8s.io', 'v1', 'volumesnapshots'), true) : undefined,
      ])
    let findings: Findings | undefined
    const [namespace, name] = config.kubernetes!.findings?.split('/') ?? []
    if (name) try {
      const { data } = await core.readNamespacedConfigMap({ namespace, name }, options)
      findings = JSON.parse(data?.['findings.json'] ?? '') as Findings
    } catch { missing.push('scan results') }
    if (failed.length) throw new Error(`Could not list ${failed.join(', ')}.`)
    return {
      ...mapKubernetes({ deployments, statefulSets, daemonSets, pods, nodes, volumes, services, claims,
        cronJobs, routes, podMetrics, nodeMetrics, snapshots, findings, updates }, config),
      scan: findings && { at: findings.at, images: Object.keys(findings.images).length, failed: findings.failed.length },
      message: missing.length ? `Unavailable: ${missing.join(', ')}.` : undefined,
    }
  }
}
