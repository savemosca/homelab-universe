import type { V1Pod } from '@kubernetes/client-node'
import { expect, it } from 'vitest'
import { mapKubernetes } from './collectors/kubernetes-map.ts'
import { plainImage, waiting } from './collectors/renovate.ts'
import { parseConfig } from './config.ts'
import { counts, imagesOf, worst } from './scan.ts'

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
  const { bodies } = mapKubernetes({ deployments: [deployment('one', 'docker.io/x/one:1'), deployment('two', 'two:1', 'grafana-15.0.1'), deployment('three', 'three:1')],
    findings: { at: '', failed: [], images: { 'docker.io/x/one:1': { exploited: 0, critical: 1, holes: [hole] }, 'two:1': { exploited: 0, critical: 0, holes: [] } } }, updates: [{ title: '', names: ['x/one'], to: 'v2' }, { title: '', names: ['grafana'] }] }, config)
  const waits = deployment('four', 'four:1')
  Object.assign(waits.spec.template.spec, { initContainers: [{ name: 'wait', image: 'x/one:1' }] })
  expect(mapKubernetes({ deployments: [waits], updates: [{ title: '', names: ['x/one'] }] }, config).bodies[0].update).toBeUndefined()
  expect(bodies.map(b => [b.risk?.holes[0].id, b.update])).toEqual([['CVE-1', 'v2'], [undefined, 'a newer version'], [undefined, undefined]])
})
