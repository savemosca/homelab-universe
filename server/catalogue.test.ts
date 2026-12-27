import { expect, it, vi } from 'vitest'
import type { Body } from '../shared/universe.ts'
import { Catalogue } from './catalogue.ts'
import { mergeUnifi } from './sources/unifi/index.ts'
import { systemName } from './sources/vsphere/index.ts'
import { Icons, iconUrl } from './icons.ts'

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
  catalogue.add(HA, ['jellystat', 'postgresql', 'langfuse', 'victoriametrics', 'metallb', 'argo-cd', 'file', 'bridge', 'microsoft-windows', 'redhat-linux'])
  expect(of(body('vm3', 'Archive', { kind: 'vm', facts: [{ label: 'System', value: 'Red Hat Enterprise Linux 10 (64-bit)' }] }))).toBe('redhat-linux.png')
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
it('takes icons written as a path from Homepage, and shares them with the parts of a product', () => {
  const at = 'https://home.example.com'
  expect(iconUrl('/icons/thing.svg', at)).toBe(`${at}/icons/thing.svg`)
  for (const bad of ['//evil.example.com/x.png', '/icons/../../x', '/a?b=c']) expect(iconUrl(bad, at) ?? at).toMatch(/^https:\/\/home\.example\.com/)
  expect(iconUrl('/icons/thing.svg')).toBeUndefined()
  const whole = body('net/thing-frontend', 'Thing', { icon: `${at}/icons/thing.svg` }), part = body('net/thing-worker', 'Thing Worker'), other = body('net/nothing', 'Nothing'), far = body('x/thing-api', 'Thing Api')
  new Icons(['home.example.com'], catalogue).publish([part, whole, other, far])
  expect([part.icon, other.icon, far.icon]).toEqual(['/api/icon/net%2Fthing-worker', undefined, undefined])
})
it('gives a picture to ordinary tasks', () => {
  const windows = [{ label: 'System', value: 'Microsoft Windows Server 2025 (64-bit)' }], vm = (name: string) => body(`vm/${name}`, name, { kind: 'vm', facts: windows })
  const all = [vm('File server'), vm('Primary domain controller'), vm('Certification authority'), vm('CLN'), body('x/groups', 'Groups'), body('u/homelab-universe', 'Homelab Universe')]
  new Icons([], catalogue).publish(all)
  expect(all.map((b) => b.icon)).toEqual(['/icons/files.svg', '/icons/directory.svg', '/icons/certificate.svg', '/api/icon/vm%2FCLN', undefined, '/apple-touch-icon.png'])
})
it('keeps an icon when it cannot be fetched again', async () => {
  vi.useFakeTimers()
  const answers = [() => new Response('ok', { headers: { 'content-type': 'image/png' } }), () => { throw new Error('timeout') }, () => new Response('', { status: 503 })]
  vi.stubGlobal('fetch', vi.fn(async () => answers.shift()!()))
  const icons = new Icons([], catalogue), one = () => { const b = body('media/x', 'X', { icon: `${HA}png/jellystat.png` }); icons.publish([b]); return b.icon }
  one()
  for (let i = 0; i < 3; i++) { expect((await icons.get('media/x'))?.data.toString()).toBe('ok'); expect(one()).toBe('/api/icon/media%2Fx'); vi.advanceTimersByTime(3700000) }
  expect(answers).toHaveLength(0)
  vi.unstubAllGlobals(); vi.useRealTimers()
})
it('marks the parts of a product by what they do', () => {
  const parts = ['worker', 'api', 'beat', 'redis'].map((p) => body(`ddi/jellystat-${p}`, `Jellystat ${p}`))
  const whole = body('ddi/jellystat', 'Jellystat', { url: 'https://example.com' })
  const alone = body('x/unheardof-worker', 'Unheardof worker')
  const icons = new Icons([], catalogue)
  icons.publish([...parts, whole, alone])
  expect(parts.slice(0, 3).map((b) => b.badge)).toEqual(['/icons/parts/worker.svg', '/icons/parts/api.svg', '/icons/parts/schedule.svg'])
  expect(parts.every((b) => b.icon === `/api/icon/${encodeURIComponent(b.id)}`)).toBe(true)
  expect([whole.badge, alone.badge]).toEqual([undefined, undefined])
})
it('knows UniFi products by the number of their board', () => {
  const c = new Catalogue()
  c.addProducts([{ sysids: ['a6a9'], product: { name: 'Access Point U7 Pro XG' }, icon: { id: 'abc-1', resolutions: [[128, 128], [257, 257]] } }, { sysids: ['a6aa'], product: { name: 'Bad' }, icon: { id: '../x' } }])
  expect(c.product(42665)).toEqual({ name: 'Access Point U7 Pro XG', icon: 'https://static.ui.com/fingerprint/ui/icons/abc-1_257x257.png' })
  expect([c.product(42666), c.product(undefined)]).toEqual([undefined, undefined])
  const { bodies: [ap] } = mergeUnifi([], { devices: [{ mac: 'aa', type: 'uap', model: 'UAPA6A9', sysid: 42665, state: 1 }], clients: [], networks: [] }, { system: 'n' }, id => c.product(id))
  expect(ap).toMatchObject({ description: 'Access point, U7 Pro XG.', icon: 'https://static.ui.com/fingerprint/ui/icons/abc-1_257x257.png' })
})
it('writes the systems of vCenter as people do', () => {
  expect(['WINDOWS_SERVER_2025', 'RHEL_9_64', 'OTHER_LINUX_64', undefined].map(systemName)).toEqual(['Windows Server 2025', 'Red Hat 9', undefined, undefined])
})
