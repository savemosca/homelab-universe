import { expect, it } from 'vitest'
import type { Body } from '../shared/universe.ts'
import { Catalogue } from './catalogue.ts'
import { Icons } from './icons.ts'

const HA = 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/'
const body = (id: string, name: string, extra: Partial<Body> = {}): Body => ({ id, name, systemId: 's', kind: 'app', status: 'healthy', restarts: 0, moons: [], volumes: [], schedules: [], facts: [], namespace: id.split('/')[0], ...extra })
const catalogue = new Catalogue()
catalogue.add(HA, ['jellystat', 'postgresql', 'langfuse', 'victoriametrics', 'metallb', 'argo-cd', 'file', 'bridge', 'microsoft-windows'])
const of = (b: Body) => catalogue.suggest(b)?.split('/').pop()

it('finds the icon of an app, its database, or the product it belongs to', () => {
  expect(of(body('media/jellystat', 'Jellystat'))).toBe('jellystat.png')
  expect(of(body('media/jellystat-postgres', 'Jellystat Postgres'))).toBe('postgresql.png')
  expect(of(body('ai/langfuse-worker', 'Langfuse Worker'))).toBe('langfuse.png')
  expect(of(body('monitoring/victoria-metrics', 'Victoria Metrics'))).toBe('victoriametrics.png')
  expect(of(body('metallb-system/controller', 'Controller'))).toBe('metallb.png')
  expect(of(body('argocd/argocd-repo-server', 'Argocd Repo Server'))).toBe('argo-cd.png')
})
it('does not take ordinary words for products', () => {
  expect(of(body('x/bridge', 'Bridge'))).toBeUndefined()
  expect(of(body('vm1', 'File server', { kind: 'vm' }))).toBeUndefined()
  expect(of(body('vm2', 'CLN', { kind: 'vm', facts: [{ label: 'OS', value: 'Microsoft Windows Server 2022' }] }))).toBe('microsoft-windows.png')
})
it('replaces an icon that does not exist, and keeps one that does', () => {
  const wrong = body('ai/langfuse-web', 'Langfuse', { icon: `${HA}png/langfuse-web.png` }), right = body('media/x', 'X', { icon: `${HA}png/jellystat.png` })
  new Icons([], catalogue).publish([wrong, right])
  expect(wrong.icon).toBe('/api/icon/ai%2Flangfuse-web')
  const none = body('x/nothing', 'Nothing', { icon: `${HA}png/nothing.png` })
  new Icons([], catalogue).publish([none])
  expect(none.icon).toBeUndefined()
  expect(right.icon).toBe('/api/icon/media%2Fx')
})
