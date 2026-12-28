import { mkdtempSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { playingOf, type MusicState, type SpeakersState } from '../shared/music.ts'
import { parseConfig } from './config.ts'
import { buildServer } from './index.ts'

const ends: (() => unknown)[] = []
afterEach(async () => { for (const end of ends.splice(0)) await end(); vi.unstubAllEnvs(); vi.restoreAllMocks() })
const secrets = (files: Record<string, string>) => { const dir = mkdtempSync(join(tmpdir(), 'music-')); for (const [k, v] of Object.entries(files)) writeFileSync(join(dir, k), v); return dir }
async function pretend(answer: (r: IncomingMessage, body: string, reply: ServerResponse) => void) {
  const server = createServer((r, reply) => { let body = ''; r.on('data', (d) => { body += d }); r.on('end', () => answer(r, body, reply)) })
  await new Promise<void>((yes) => { server.listen(0, '127.0.0.1', yes) }); ends.push(() => new Promise((yes) => { server.closeAllConnections(); server.close(yes) }))
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}
const json = (reply: ServerResponse, value: unknown, code = 200) => { reply.writeHead(code, { 'content-type': 'application/json' }); reply.end(JSON.stringify(value)) }

it('passes on playlists and their songs, and nothing else of the library', async () => {
  const asked: URL[] = [], url = await pretend((r, _, reply) => {
    const at = new URL(r.url!, 'http://x'), q = at.searchParams; asked.push(at)
    if (q.get('t') !== createHash('md5').update(`pass${q.get('s')}`).digest('hex')) return json(reply, { 'subsonic-response': { status: 'failed', error: { code: 40 } } })
    if (at.pathname.endsWith('/getPlaylists.view')) return json(reply, { 'subsonic-response': { status: 'ok', playlists: { playlist: [{ id: 'p1', name: 'Deep', songCount: 2 }, { id: 'p2', name: 'Private', songCount: 9 }] } } })
    if (at.pathname.endsWith('/getPlaylist.view')) return json(reply, { 'subsonic-response': { status: 'ok', playlist: { entry: [{ id: 's1', title: 'One', artist: 'A' }, { id: 's2', title: 'Two' }] } } })
    reply.writeHead(200, { 'content-type': 'audio/mpeg' }); reply.end('sound')
  })
  const serve = async (password: string) => { const app = await buildServer(parseConfig(JSON.stringify({ title: 'x', systems: [], music: { stations: [{ name: 'Space', url: 'https://radio.example/a.mp3', theme: 'planets' }], navidrome: { url, credentialsDir: secrets({ username: 'map', password }), playlists: ['Deep'], themes: { aquarium: 'Deep' } } } }))); ends.push(() => app.close()); await app.ready(); return app }
  const app = await serve('pass'), get = (at: string) => app.inject(`/api/${at}`), state = (await get('music')).json<MusicState>()
  expect(state).toMatchObject({ stations: [{ name: 'Space', theme: 'planets' }], playlists: [{ id: 'p1', name: 'Deep', songs: 2, theme: 'aquarium' }], speakers: false })
  expect((await get('health')).headers['content-security-policy']).toContain("media-src 'self' blob: https://radio.example;")
  expect((await get('music/song/s1')).statusCode).toBe(404)
  expect((await get('music/playlist/p2')).statusCode).toBe(404)
  expect((await get('music/playlist/p1')).json<{ id: string }[]>().map((s) => s.id).sort()).toEqual(['s1', 's2'])
  const song = await get('music/song/s1')
  expect([song.statusCode, song.headers['content-type'], song.body]).toEqual([200, 'audio/mpeg', 'sound'])
  // The password itself is never sent, and nothing about the login is told.
  expect(asked.some((a) => a.search.includes('pass'))).toBe(false)
  expect(JSON.stringify(state)).not.toContain('127.0.0.1')
  const wrong = (await (await serve('other')).inject('/api/music')).json<MusicState>()
  expect(wrong).toMatchObject({ playlists: [], trouble: 'Navidrome refused the credentials' })
  expect(playingOf('theme', 'aquarium', state)).toMatchObject({ playlist: { id: 'p1' } })
  expect(playingOf('theme', 'planets', state)).toMatchObject({ station: { name: 'Space' } })
  expect([playingOf('theme', 'blueprint', state), playingOf('app', 'planets', state), playingOf('station:gone', 'planets', state)]).toEqual([undefined, undefined, undefined])
})

it('lets people who logged in play something on the speakers that are shown, and nobody else', async () => {
  const orders: { command: string; args: object }[] = [], url = await pretend((r, body, reply) => {
    if (r.headers.authorization !== 'Bearer tok') return json(reply, { message_id: '1', error_code: 20, details: 'no', data: null }, 401)
    const order = JSON.parse(body) as { command: string; args: object }
    if (order.command === 'players/all') return json(reply, [{ player_id: 'k', name: 'Kitchen', available: true, playback_state: 'playing', volume_level: 30, current_media: { title: 'Song', artist: 'Band' } }, { player_id: 'b', name: 'Bedroom', available: true }])
    if (order.command.endsWith('library_items')) return json(reply, order.command.includes('radios') ? [{ uri: 'library://radio/1', name: 'Drone' }] : [])
    orders.push(order); json(reply, null)
  })
  const host = 'u.example', headers = { host, 'x-forwarded-proto': 'https', origin: `https://${host}` }
  vi.stubEnv('HISTORY_DIR', mkdtempSync(join(tmpdir(), 'speak-'))); vi.stubEnv('ALLOWED_HOSTS', host)
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  const app = await buildServer(parseConfig(JSON.stringify({ title: 'x', systems: [], music: { musicAssistant: { url, credentialsDir: secrets({ token: 'tok' }), players: ['Kitchen'], themes: { aquarium: 'Drone' } } } }))); ends.push(() => app.close()); await app.ready()
  const post = (at: string, payload: object, cookie = '', from = headers.origin) => app.inject({ method: 'POST', url: `/api/${at}`, headers: { ...headers, origin: from, cookie }, payload }), jar = (r: { headers: Record<string, unknown> }) => ([] as string[]).concat((r.headers['set-cookie'] ?? []) as string[]).map((c) => c.split(';')[0]).join('; ')
  const play = { speaker: 'k', act: 'play', uri: 'library://radio/1' }
  // Without a login anybody could.
  expect((await post('music/speakers', play)).statusCode).toBe(404)
  const ada = jar(await post('setup', { code: log.mock.calls.map((c) => String(c[0])).find((l) => l.includes('give this code'))!.split(': ')[1], name: 'Ada', password: 'correct horse battery' }))
  const { link } = (await post('manage/screens', { name: 'Wall', view: 'intro=off' }, ada)).json<{ link: string }>(), wall = jar(await post('login', { kiosk: link.split('kiosk=')[1] }))
  const see = (cookie: string) => app.inject({ url: '/api/music/speakers', headers: { ...headers, cookie } })
  expect((await see(ada)).json<SpeakersState>()).toEqual({ speakers: [{ id: 'k', name: 'Kitchen', playing: true, volume: 30, now: 'Band: Song' }], choices: [{ uri: 'library://radio/1', name: 'Drone', kind: 'radio', theme: 'aquarium' }] })
  expect([(await see(wall)).statusCode, (await post('music/speakers', play, wall)).statusCode, (await post('music/speakers', play, ada, 'https://evil.example')).statusCode]).toEqual([401, 401, 403])
  expect([(await post('music/speakers', play, ada)).statusCode, (await post('music/speakers', { ...play, speaker: 'b' }, ada)).statusCode, (await post('music/speakers', { ...play, uri: 'http://x/y' }, ada)).statusCode, (await post('music/speakers', { speaker: 'k', act: 'volume', volume: 20 }, ada)).statusCode]).toEqual([204, 404, 404, 204])
  expect(orders).toEqual([{ message_id: '1', command: 'player_queues/play_media', args: { queue_id: 'k', media: 'library://radio/1', option: 'replace' } }, { message_id: '1', command: 'players/cmd/volume_set', args: { player_id: 'k', volume_level: 20 } }])
}, 30000)
