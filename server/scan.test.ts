import type { V1Pod } from '@kubernetes/client-node'
import { expect, it } from 'vitest'
import { mapKubernetes } from './sources/kubernetes/map.ts'
import { plainImage, updateFor, waiting } from './sources/renovate/index.ts'
import type { KubernetesSettings } from './sources/kubernetes/index.ts'
import { parseConfig } from './config.ts'
import { placesOf, publish, reportOf } from './scan/reports.ts'
import { both, imagesOf, worst } from './scan/images.ts'
import { counts } from './scan.ts'

const D = (c: string) => 'sha256:' + c.repeat(64)
it('lists each image once, by content, and skips what has not started', () => {
  const pod = (image: string, imageID?: string, phase = 'Running'): V1Pod => ({ spec: { containers: [{ name: 'c', image }] }, status: { phase, containerStatuses: imageID === undefined ? [] : [{ name: 'c', imageID, image, ready: true, restartCount: 0 }] } })
  const found = imagesOf([pod('a:1', `docker.io/library/a@${D('1')}`), pod('docker.io/a:1', `docker-pullable://docker.io/library/a@${D('1')}`), pod('b:1'), pod('c:1', D('3')), pod('d:1', `x.io/d@${D('4')}`, 'Succeeded'), pod('e:1', `--config=/x@${D('5')}`)])
  expect([...found.values()].map(i => [i.ref, [...i.names]])).toEqual([[`docker.io/library/a@${D('1')}`, ['a:1', 'docker.io/a:1']]])
})
it('keeps holes that attackers use, and critical ones with a fix', () => {
  const v = (VulnerabilityID: string, Severity: string, FixedVersion?: string) => ({ VulnerabilityID, PkgName: 'p', InstalledVersion: '1', Severity, FixedVersion })
  const r = worst({ Results: [{ Vulnerabilities: [v('CVE-1', 'CRITICAL', '2'), v('CVE-2', 'CRITICAL'), v('CVE-3', 'HIGH', '2'), v('CVE-4', 'LOW')] }, { Vulnerabilities: [v('CVE-1', 'CRITICAL', '2')] }, {}] }, new Set(['CVE-4']))
  expect([r.exploited, r.critical, r.holes.map(h => h.id)]).toEqual([1, 1, ['CVE-4', 'CVE-1']])
  expect(worst({ Results: [{ Vulnerabilities: [{ ...v('CVE-4', 'CRITICAL', '2'), PkgName: 'linux-libc-dev' }] }] }, new Set(['CVE-4'])).holes).toEqual([])
  expect(counts({ at: '', images: { a: r }, failed: ['b'] })).toContain('homelab_images_vulnerable{kind="exploited"} 1\n')
})
it('keeps the holes of both images while an app is updated', () => {
  const hole = { id: 'CVE-1', pkg: 'p', installed: '1', severity: 'critical', fixed: '2' }, clean = { exploited: 0, critical: 0, holes: [] }
  expect(both({ exploited: 0, critical: 1, holes: [hole] }, clean)).toEqual({ exploited: 0, critical: 1, holes: [hole] })
  expect(both(undefined, clean)).toBe(clean)
})
it('reads the dashboard of Renovate', () => {
  const list = waiting(`## Pending
 - [ ] <!-- unpend-branch=renovate/routine -->chore(deps): update apps: routine updates (\`ghcr.io/a/b\`, \`public.ecr.aws/x/postgres\`)
 - [ ] <!-- unpend-branch=renovate/grafana -->chore(deps): update helm release grafana to v15.7.0
 - [ ] <!-- rebase-branch=renovate/lib -->[chore(deps): update docker.io/linuxserver/lib docker tag to v430](../pull/12)
 - [ ] <!-- recreate-branch=renovate/no -->[chore(deps): update helm release refused to v2](../pull/3)
 - [ ] <!-- create-config-migration-pr --> Select this
## Detected Dependencies
 - [ ] <!-- x-branch=y -->chore(deps): update z to v1`)
  expect(list.map(u => [u.names, u.to])).toEqual([[['ghcr.io/a/b', 'public.ecr.aws/x/postgres'], undefined], [['grafana'], 'v15.7.0'], [['docker.io/linuxserver/lib'], 'v430']])
  expect(['index.docker.io/library/redis:8@sha256:1', 'localhost:5000/x', 'docker.io/a/b:v1'].map(plainImage)).toEqual(['redis', 'localhost:5000/x', 'a/b'])
})
it('puts holes and updates on the apps they are about', () => {
  const config = parseConfig('title: T\nsystems: [{id: s, name: S, tagline: t, color: "#ffffff"}]\nkubernetes: {nodesSystem: s, defaultSystem: s, kubeconfig: /x}')
  const deployment = (name: string, image: string, chart = '') => ({ metadata: { name, namespace: 'n', labels: { 'helm.sh/chart': chart } }, spec: { selector: { matchLabels: { a: name } }, template: { metadata: { labels: { a: name } }, spec: { containers: [{ name: 'c', image }] } } } })
  const hole = { id: 'CVE-1', pkg: 'p', installed: '1', severity: 'critical', fixed: '2' }
  const k = config.kubernetes as KubernetesSettings
  const { bodies, runs } = mapKubernetes({ deployments: [deployment('one', 'docker.io/x/one:1'), deployment('two', 'two:1', 'grafana-15.0.1'), deployment('three', 'three:1')],
    findings: { at: '', failed: [], images: { 'docker.io/x/one:1': { exploited: 0, critical: 1, holes: [hole] }, 'two:1': { exploited: 0, critical: 0, holes: [] } } } }, config, k)
  const updates = [{ title: '', names: ['x/one'], to: 'v2' }, { title: '', names: ['grafana'] }]
  const waits = deployment('four', 'four:1')
  Object.assign(waits.spec.template.spec, { initContainers: [{ name: 'wait', image: 'x/one:1' }] })
  expect(updateFor(updates, mapKubernetes({ deployments: [waits] }, config, k).runs.get('n/four')!)).toBeUndefined()
  expect(bodies.map(b => [b.risk?.holes[0].id, updateFor(updates, runs.get(b.id)!)])).toEqual([['CVE-1', 'v2'], [undefined, 'a newer version'], [undefined, undefined]])
})
it('tells an image that was not scanned from a clean one', () => {
  const config = parseConfig('title: T\nsystems: [{id: s, name: S, tagline: t, color: "#ffffff"}]\nkubernetes: {nodesSystem: s, defaultSystem: s, kubeconfig: /x}')
  const deployment = (name: string, replicas = 1) => ({ metadata: { name, namespace: 'n' }, spec: { replicas, selector: { matchLabels: { a: name } }, template: { metadata: { labels: { a: name } }, spec: { containers: [{ name: 'c', image: `${name}:1` }] } } } })
  const lists = { deployments: [deployment('clean'), deployment('new'), deployment('unread'), deployment('off', 0)] }, k = config.kubernetes as KubernetesSettings
  const seen = (l: Parameters<typeof mapKubernetes>[0]) => mapKubernetes(l, config, k).bodies.map(b => b.unscanned)
  expect(seen({ ...lists, findings: { at: '', failed: ['unread:1'], images: { 'clean:1': { exploited: 0, critical: 0, holes: [] } } } })).toEqual([undefined, 'new', 'failed', undefined])
  expect(seen(lists)).toEqual([undefined, undefined, undefined, undefined])
})
it('writes one report for each image in a namespace, small, and only when it changes', async () => {
  const pod = (kind: string, owner: string, image: string, d: string, labels = {}, helper = false): V1Pod => {
    const c = { name: 'c', image }, state = { name: 'c', imageID: `docker.io/x@${D(d)}`, image, ready: true, restartCount: 0 }
    return { metadata: { name: 'p', namespace: 'n', labels, ownerReferences: [{ kind, name: owner, controller: true, apiVersion: '', uid: '' }] }, spec: helper ? { containers: [], initContainers: [c] } : { containers: [c] }, status: { phase: 'Running', containerStatuses: [state] } }
  }
  const places = placesOf([pod('DaemonSet', 'a', 'x/y:1', '1', {}, true), pod('ReplicaSet', 'web-5d9', 'x/y:1', '1', { 'pod-template-hash': '5d9' }), pod('Job', 'scan-29000000', 'r.io:5000/z:2@sha256:0', '2')])
  expect(places.map(p => p.name)).toEqual(['deployment-web-c', 'cronjob-scan-c'])
  const v = (n: number, Severity: string) => ({ VulnerabilityID: `CVE-${n}`, PkgName: 'p', InstalledVersion: '1', Severity, Title: 'long '.repeat(40) })
  const many = { Results: [{ Vulnerabilities: [...Array.from({ length: 3000 }, (_, i) => v(i, 'HIGH')), v(9001, 'LOW'), v(9002, 'CRITICAL')] }] }
  const { report, metadata } = reportOf(places[1], many, '1')
  expect([report.registry.server, report.artifact.repository, report.artifact.tag]).toEqual(['r.io:5000', 'z', '2'])
  expect(report.summary).toMatchObject({ criticalCount: 1, highCount: 3000, lowCount: 1 })
  expect([report.vulnerabilities[0].vulnerabilityID, report.vulnerabilities.some(h => h.severity === 'LOW')]).toEqual(['CVE-9002', false])
  expect(JSON.stringify(report).length).toBeLessThan(510_000)
  const fixes = reportOf({ ...places[0], image: `x/y@${D('1')}` }, { Results: [{ Target: '/scan/sbom/1.json (debian 13.7)', Vulnerabilities: [v(1, 'HIGH'), { ...v(2, 'HIGH'), FixedVersion: '2' }, v(3, 'CRITICAL'), v(4, 'LOW'), v(5, 'LOW')] }] }, '1', new Set(['CVE-4'])).report
  expect(fixes.vulnerabilities.map(h => [h.vulnerabilityID, h.target])).toEqual([['CVE-4', 'debian 13.7'], ['CVE-3', 'debian 13.7'], ['CVE-2', 'debian 13.7'], ['CVE-1', 'debian 13.7']])
  expect(fixes.vulnerabilities.map(h => h.title.startsWith('[Exploited] long'))).toEqual([true, false, false, false])
  expect(fixes.artifact).toEqual({ repository: 'x/y', digest: D('1') })
  // The version comes from another container with the same content, but not from another name for it.
  const versions = placesOf([pod('DaemonSet', 'a', `x/y@${D('1')}`, '1'), pod('DaemonSet', 'b', 'x/y:3', '1'), pod('DaemonSet', 'c', `x/z@${D('2')}`, '2'), pod('DaemonSet', 'd', 'mirror.io/x/z:4', '2')])
  expect(versions.map(p => [p.name, p.image])).toEqual([['daemonset-a-c', 'x/y:3'], ['daemonset-c-c', `x/z@${D('2')}`]])
  expect(metadata.labels).toMatchObject({ 'trivy-operator.resource.kind': 'CronJob', 'trivy-operator.resource.name': 'scan', 'trivy-operator.container.name': 'c' })
  let at = new Date().toISOString()
  const calls: string[] = [], call = (what: string, reply = {}) => async (o: { name?: string }) => { calls.push(`${what} ${o.name ?? ''}`.trim()); return reply }
  const kc = { makeApiClient: () => ({
    listCustomObjectForAllNamespaces: call('list', { items: [{ metadata: { name: 'cronjob-scan-c', namespace: 'n', annotations: metadata.annotations }, report: { updateTimestamp: at } }, { metadata: { name: 'gone', namespace: 'n' } }] }),
    createNamespacedCustomObject: call('create'), replaceNamespacedCustomObject: call('replace'), deleteNamespacedCustomObject: call('delete') }) } as unknown as Parameters<typeof publish>[0]
  expect(await publish(kc, places, async () => many, '1')).toMatchObject({ written: 1, same: 1, removed: 1, failed: 0 })
  expect(calls).toEqual(['list', 'create', 'delete gone'])
  // A day later the same content is written again, for its date.
  at = new Date(Date.now() - 86400_000).toISOString()
  expect(await publish(kc, places, async () => many, '1')).toMatchObject({ written: 2, same: 0 })
  expect((await publish(kc, places, async () => many, '1', undefined, 100_000)).bytes).toBeLessThan(110_000)
})
