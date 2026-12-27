import { expect, it } from 'vitest'
import { mapDocker, memoryOf, statusOf, type Container } from './map.ts'

const container = (name: string, labels: Record<string, string> = {}, extra: Partial<Container> = {}): Container => ({ Id: `${name}-0123456789ab`, Names: [`/${name}`], Image: `ghcr.io/lab/${name}:1.2`, State: 'running', Status: 'Up 3 days', Labels: labels, ...extra })
const service = (project: string, name: string, extra: Record<string, string> = {}) => ({ 'com.docker.compose.project': project, 'com.docker.compose.service': name, ...extra })
const map = (list: Container[], ignore: string[] = []) => mapDocker(list, { host: 'attic', machine: 'box', system: (p) => p ?? 'loose', ignore, load: new Map([['photos-1-0123456789ab', { memoryBytes: 10, cpuCores: 1 }], ['photos-2-0123456789ab', { memoryBytes: 20 }]]) })

it('makes one app of the copies of a service, on its machine, with what it needs', () => {
  const { bodies, links, runs } = map([
    container('photos-1', service('album', 'photos', { 'com.docker.compose.depends_on': 'db:service_healthy:false', 'traefik.http.routers.p.rule': 'Host(`photos.example.lan`)' }), { Mounts: [{ Type: 'volume', Name: 'album_data', Destination: '/data' }, { Type: 'bind', Source: '/etc/localtime', Destination: '/etc/localtime' }] }),
    container('photos-2', service('album', 'photos')), container('db', service('album', 'db'), { Mounts: [{ Type: 'volume', Name: 'album_data', Destination: '/x' }] }),
    container('alone', { 'homepage.name': 'On its own', 'homepage.href': 'javascript:alert(1)' }), container('noise'), container('run', service('album', 'photos', { 'com.docker.compose.oneoff': 'True' })),
  ], ['noise'])
  expect(bodies.map((b) => [b.id, b.name, b.systemId, b.moons.length, b.status])).toEqual([['attic/album/photos', 'Photos', 'album', 2, 'healthy'], ['attic/album/db', 'Db', 'album', 1, 'healthy'], ['attic/alone', 'On its own', 'loose', 1, 'healthy']])
  expect(bodies[0]).toMatchObject({ url: 'https://photos.example.lan', memoryBytes: 30, cpuCores: 1, version: '1.2', volumes: [{ name: 'album_data', shared: true }] })
  expect(bodies[2].url).toBeUndefined()
  expect(bodies.every((b) => b.moons.every((m) => m.nodeId === 'box'))).toBe(true)
  expect(links.filter((l) => l.kind !== 'runs-on').map((l) => `${l.from} ${l.kind} ${l.to}`)).toEqual(['attic/album/photos depends-on attic/album/db', 'attic/album/photos shares-storage attic/album/db'])
  expect(runs.get('attic/album/db')?.images).toEqual(['ghcr.io/lab/db:1.2'])
})
it('tells broken from stopped', () => {
  const is = (State: string, Status = '') => statusOf(container('x', {}, { State, Status })).status
  expect([is('running', 'Up 1 hour (unhealthy)'), is('restarting'), is('exited', 'Exited (0) 2 days ago'), is('exited', 'Exited (143) 1 hour ago'), is('exited', 'Exited (1) 1 hour ago'), is('dead')]).toEqual(['degraded', 'degraded', 'dormant', 'dormant', 'down', 'down'])
  expect(statusOf(container('x', {}, { State: 'exited', Status: 'Exited (137) 1 hour ago', killed: true })).status).toBe('down')
  expect(map([container('off', {}, { State: 'exited', Status: 'Exited (0) 1 day ago' })]).bodies[0]).toMatchObject({ status: 'dormant', moons: [] })
})
it('counts memory without what files hold for a while', () => {
  expect(memoryOf({ memory_stats: { usage: 100, stats: { inactive_file: 40 } } })).toBe(60)
  expect(memoryOf({})).toBeUndefined()
})
