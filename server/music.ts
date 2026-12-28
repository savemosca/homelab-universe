/**
 * Music from elsewhere: stations that the browser opens itself, playlists of a Navidrome that this server passes on, so that its
 * login never leaves here, and speakers of the house through Music Assistant.
 */
import { createHash, randomBytes } from 'node:crypto'
import { Readable } from 'node:stream'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { Choice, MusicState, Playlist, Song, SpeakersState } from '../shared/music.ts'
import type { Config } from './config.ts'
import { openbao, readSecrets } from './openbao.ts'
import { Trouble, wordsOf } from './trouble.ts'

type Settings = NonNullable<Config['music']>
const WAIT = 10000, MOST_SONGS = 300
const idOf = (text: string) => createHash('sha256').update(text).digest('base64url').slice(0, 12)
const themeFor = (themes: Record<string, string> | undefined, ...names: string[]) => Object.entries(themes ?? {}).find(([, name]) => names.includes(name))?.[0]

/** Where the browser may fetch sound from, besides this server: the stations of the config and nothing else. */
export const soundFrom = (music?: Settings) => ["'self'", 'blob:', ...new Set((music?.stations ?? []).map((s) => new URL(s.url).origin))].join(' ')

type Reply = { status?: string; error?: { code?: number }; playlists?: { playlist?: { id: string; name: string; songCount?: number }[] }; playlist?: { entry?: { id: string; title: string; artist?: string; isVideo?: boolean }[] } }
function subsonic(settings: NonNullable<Settings['navidrome']>, read: ReturnType<typeof readSecrets>) {
  /** Only what a list has named can be asked for: a visitor gets the playlists, not the whole library. */
  const named = new Set<string>()
  let lists: { at: number; value: Playlist[] } | undefined
  async function address(method: string, query: Record<string, string>) {
    const { data } = await read(settings, 'username', 'password'), s = randomBytes(8).toString('hex')
    const url = new URL(`rest/${method}.view`, settings.url.replace(/\/*$/, '/'))
    url.search = new URLSearchParams({ u: data.username, s, t: createHash('md5').update(data.password + s).digest('hex'), v: '1.16.1', c: 'homelab-universe', f: 'json', ...query }).toString()
    return url
  }
  async function call(method: string, query: Record<string, string> = {}): Promise<Reply> {
    const reply = await fetch(await address(method, query), { redirect: 'error', signal: AbortSignal.timeout(WAIT) }).catch((error) => { throw error instanceof Trouble ? error : new Trouble('Navidrome is not answering') })
    const told = reply.ok ? (await reply.json().catch(() => undefined) as { 'subsonic-response'?: Reply } | undefined)?.['subsonic-response'] : undefined
    if (!told) throw new Trouble('Navidrome gave no answer that can be read: is there a login page in front of it?')
    if (told.status !== 'ok') throw new Trouble(told.error?.code === 40 || told.error?.code === 41 ? 'Navidrome refused the credentials' : 'Navidrome refused')
    return told
  }
  return {
    async playlists(): Promise<Playlist[]> {
      if (lists && Date.now() - lists.at < 5 * 60000) return lists.value
      const all = (await call('getPlaylists')).playlists?.playlist ?? []
      const value = all.filter((p) => p.songCount && (!settings.playlists || settings.playlists.includes(p.name) || themeFor(settings.themes, p.name))).slice(0, 100)
        .map((p) => { const theme = themeFor(settings.themes, p.name); return { id: p.id, name: p.name, songs: p.songCount!, ...(theme && { theme }) } })
      lists = { at: Date.now(), value }
      return value
    },
    async songs(id: string): Promise<Song[] | undefined> {
      if (!(await this.playlists()).some((p) => p.id === id)) return
      const all = ((await call('getPlaylist', { id })).playlist?.entry ?? []).filter((e) => !e.isVideo)
      // In another order each time, and not more than can be heard in a day.
      for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]] }
      const songs = all.slice(0, MOST_SONGS).map(({ id, title, artist }) => ({ id, title, ...(artist && { artist }) }))
      if (named.size > 20000) named.clear()
      for (const s of songs) named.add(s.id)
      return songs
    },
    async stream(id: string, gone: AbortSignal) {
      if (!named.has(id)) return
      const reply = await fetch(await address('stream', { id, format: 'mp3', maxBitRate: '192' }), { redirect: 'error', signal: gone }).catch(() => { throw new Trouble('Navidrome is not answering') })
      const type = reply.headers.get('content-type') ?? ''
      if (!reply.ok || !reply.body || !type.startsWith('audio/')) { await reply.body?.cancel(); throw new Trouble('Navidrome did not send the song') }
      return { type, body: reply.body }
    },
  }
}

type Player = { player_id: string; name?: string; display_name?: string; available?: boolean; enabled?: boolean; hide_in_ui?: boolean; playback_state?: string; state?: string; volume_level?: number | null; group_volume?: number | null; current_media?: { title?: string | null; artist?: string | null } | null }
type Item = { uri?: string; name?: string }
function assistantOf(settings: NonNullable<Settings['musicAssistant']>, read: ReturnType<typeof readSecrets>) {
  async function call<T>(command: string, args: object = {}): Promise<T> {
    const { data } = await read(settings, 'token')
    const reply = await fetch(new URL('api', settings.url.replace(/\/*$/, '/')), { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(WAIT), headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.token}` }, body: JSON.stringify({ message_id: '1', command, args }) })
      .catch(() => { throw new Trouble('Music Assistant is not answering') })
    const told = await reply.json().catch(() => undefined) as T & { error_code?: number } | undefined
    if (reply.status === 401 || reply.status === 403) throw new Trouble('Music Assistant refused the token')
    if (!reply.ok || (told && typeof told === 'object' && 'error_code' in told)) throw new Trouble('Music Assistant could not do that')
    return told as T
  }
  const speakers = async () => (await call<Player[]>('players/all')).filter((p) => p.available !== false && p.enabled !== false && !p.hide_in_ui && (!settings.players || settings.players.includes(p.display_name ?? p.name ?? '')))
    .map((p) => ({ id: p.player_id, name: p.display_name ?? p.name ?? p.player_id, playing: (p.playback_state ?? p.state) === 'playing', ...(typeof (p.group_volume ?? p.volume_level) === 'number' && { volume: (p.group_volume ?? p.volume_level)! }), ...(p.current_media?.title && { now: [p.current_media.artist, p.current_media.title].filter(Boolean).join(': ') }) }))
  let known: { at: number; value: Choice[] } | undefined
  const choices = async () => {
    if (known && Date.now() - known.at < 5 * 60000) return known.value
    const take = async (command: string, kind: Choice['kind']) => (await call<Item[]>(command, { limit: 100 })).flatMap((i): Choice[] => { const theme = i.uri && themeFor(settings.themes, i.uri, i.name ?? ''); return i.uri && i.name ? [{ uri: i.uri, name: i.name, kind, ...(theme && { theme }) }] : [] })
    const value = (await Promise.all([take('music/radios/library_items', 'radio'), take('music/playlists/library_items', 'playlist')])).flat()
    known = { at: Date.now(), value }
    return value
  }
  return {
    async state(): Promise<SpeakersState> { const [s, c] = await Promise.all([speakers(), choices()]); return { speakers: s, choices: c } },
    async order({ speaker, act, uri, volume }: z.infer<typeof ordering>) {
      // Only a speaker and a thing that are shown here.
      if (!(await speakers()).some((s) => s.id === speaker)) return false
      if (act === 'play') { if (!(await choices()).some((c) => c.uri === uri)) return false; await call('player_queues/play_media', { queue_id: speaker, media: uri, option: 'replace' }) }
      else if (act === 'pause') await call('players/cmd/play_pause', { player_id: speaker })
      else if (act === 'next') await call('player_queues/next', { queue_id: speaker })
      else await call('players/cmd/volume_set', { player_id: speaker, volume_level: volume ?? 0 })
      return true
    },
  }
}
const ordering = z.strictObject({ speaker: z.string().min(1).max(200), act: z.enum(['play', 'pause', 'next', 'volume']), uri: z.string().max(500).optional(), volume: z.int().min(0).max(100).optional() })

export function musicOf(config?: Config) {
  const music = config?.music, read = readSecrets(config?.openbao && openbao(config.openbao))
  return {
    stations: (music?.stations ?? []).map((s) => ({ id: idOf(s.url), ...s })),
    library: music?.navidrome && subsonic(music.navidrome, read), speakers: music?.musicAssistant && assistantOf(music.musicAssistant, read),
  }
}

/** `mayOrder`: somebody has logged in, and is no screen on a wall. Speakers are heard by the whole house. */
export function musicRoutes(app: FastifyInstance, { music, mayOrder }: { music(): ReturnType<typeof musicOf>; mayOrder(r: FastifyRequest): boolean }) {
  const failed = (reply: FastifyReply, error: unknown) => { if (!(error instanceof Trouble)) console.error('Music failed:', error instanceof Error ? error.message : error); return reply.code(502).send({ trouble: wordsOf(error, 'Something went wrong here. Try again.') }) }
  app.get('/api/music', async (request, reply): Promise<MusicState> => {
    const { stations, library, speakers } = music()
    let playlists: Playlist[] = [], trouble: string | undefined
    try { playlists = await library?.playlists() ?? [] } catch (error) { trouble = wordsOf(error, 'The playlists could not be read') }
    reply.header('Cache-Control', 'no-store')
    return { stations, playlists, speakers: !!speakers && mayOrder(request), ...(trouble && { trouble }) }
  })
  app.get<{ Params: { id: string } }>('/api/music/playlist/:id', async (request, reply) => {
    try { const songs = await music().library?.songs(request.params.id); return songs ? await reply.header('Cache-Control', 'no-store').send(songs) : await reply.code(404).send() } catch (error) { return failed(reply, error) }
  })
  app.get<{ Params: { id: string } }>('/api/music/song/:id', async (request, reply) => {
    const gone = new AbortController()
    reply.raw.once('close', () => gone.abort())
    try {
      const song = await music().library?.stream(request.params.id, gone.signal)
      if (!song) return await reply.code(404).send()
      const body = Readable.fromWeb(song.body as Parameters<typeof Readable.fromWeb>[0])
      // Whoever goes on to the next song ends this one halfway.
      body.on('error', () => {})
      return await reply.header('Cache-Control', 'no-store').type(song.type).send(body)
    } catch (error) { return failed(reply, error) }
  })
  app.get('/api/music/speakers', async (request, reply) => {
    const { speakers } = music()
    if (!speakers || !mayOrder(request)) return reply.code(404).send()
    try { return await reply.header('Cache-Control', 'no-store').send(await speakers.state()) } catch (error) { return failed(reply, error) }
  })
  app.post('/api/music/speakers', { bodyLimit: 2048 }, async (request, reply) => {
    const { speakers } = music(), asked = ordering.safeParse(request.body)
    if (!speakers || !mayOrder(request)) return reply.code(404).send()
    if (!asked.success) return reply.code(400).send()
    try { return await reply.code(await speakers.order(asked.data) ? 204 : 404).send() } catch (error) { return failed(reply, error) }
  })
}
