import type { ServerResponse } from 'node:http'
import { watchFile } from 'node:fs'
import { isIP } from 'node:net'
import { resolve } from 'node:path'
import { constants, createGzip, type Gzip } from 'node:zlib'
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify'
import fastifyStatic from '@fastify/static'
import { configFile, fixedIn, loadConfig, withPanel } from './config.ts'
import type { Config } from './config.ts'
import { DAY, EVERY, History, KEEP, unpack } from './history.ts'
import { demo } from './demo.ts'
import { catalogue, snapshots } from './snapshot.ts'
import type { Part } from '../shared/ask.ts'
import type { Universe } from '../shared/universe.ts'
import { carriers, roomOf } from '../shared/rules/machines.ts'
import { accessRoutes, forScreens, gate, type Gate } from './access.ts'
import { chronicle } from './assistant/signs.ts'
import { askSchema, assistant, pretend } from './assistant/index.ts'
import { kindOf, MOST_AUDIO, pretendSpeech, speakSchema, speech, type Speech } from './assistant/speech.ts'
import { House } from './house.ts'
import { manageRoutes } from './manage.ts'
import { modelFile, replaced } from './models.ts'
import { openbao } from './openbao.ts'
import { Settings } from './settings.ts'
import { settingsRoutes } from './settings-routes.ts'
import { musicOf, musicRoutes, soundFrom } from './music.ts'
import { Trouble } from './trouble.ts'
import { viewRoutes, Views } from './views.ts'

const policyWith = (sound: string) => [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:", "font-src 'self' data:", "worker-src 'self' blob:", "frame-ancestors 'self'",
  `media-src ${sound}`, "object-src 'none'", "base-uri 'self'", "form-action 'self'",
].join('; ')

/** Each watcher costs memory, and nobody has this many windows open. */
const MAX_WATCHERS = 100

/**
 * Names this server answers to. Without the check, any web page could point a name of its own at this address and read
 * the inventory through the visitor's browser. An address cannot be faked that way.
 */
export function knownHost(header: string | undefined, allowed = process.env.ALLOWED_HOSTS ?? '') {
  const host = (header ?? '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase()
  return host === 'localhost' || isIP(host) > 0 || allowed.toLowerCase().split(',').some((name) => !!name.trim() && name.trim() === host)
}

declare module 'fastify' {
  interface FastifyInstance {
    /** Continues with another config, without dropping anyone who is watching. */
    replaceConfig(next: Config): Promise<void>
    /** A new config was refused: whoever looks after the map gets to know. */
    refusedConfig(why: string): void
    /** Somebody has to log in. */
    locked(): boolean
  }
}

/** A few numbers for a card on another dashboard, counted as the main page counts them. */
export function summary({ systems, sources }: Universe) {
  const all = systems.flatMap(s => s.bodies), rooms = carriers(all).filter(b => !b.tainted).map(b => roomOf(b, all))
  const trouble = all.filter(b => b.status === 'down' || b.status === 'degraded').length + sources.filter(s => !s.ok).length
  const unseen = all.filter(b => b.status === 'unknown').length
  return {
    apps: all.filter(b => b.kind === 'app' && !b.perNode && b.moons.length > 0).length,
    status: trouble ? `${trouble} to look at` : unseen === all.length ? 'Nothing is checked' : unseen ? `No trouble, ${unseen} not checked` : 'All healthy',
    // Left out where no machine tells it: nought, or all of it, would be wrong.
    ...(rooms.some(r => r.capacity) && { freeMemoryBytes: Math.round(rooms.reduce((n, r) => n + Math.max(0, (r.capacity ?? 0) - (r.used ?? 0)), 0)) }),
    clients: all.filter(b => b.kind === 'network').reduce((n, b) => n + (b.traffic?.clients ?? 0), 0),
  }
}

/** What was different then: who had not come yet, who lived elsewhere, and what was older. */
function past(u: Universe, before: (days: number) => boolean) {
  const absent = new Set(Object.entries({ 'home/water-meter': 26, 'media/reading-room': 21, 'tools/sketchpad': 12, 'ops/trace-desk': 5 }).flatMap(([id, days]) => before(days) ? [id] : []))
  for (const s of u.systems) s.bodies = s.bodies.filter(b => !absent.has(b.id))
  u.links = u.links.filter(l => !absent.has(l.from) && !absent.has(l.to))
  const move = (id: string, days: number, nodeId: string) => { if (before(days)) for (const b of u.systems.flatMap(s => s.bodies)) if (b.id === id) for (const m of b.moons) m.nodeId = nodeId }
  move('media/soundstage', 24, 'node/elm'); move('tools/timekeeper', 9, 'node/juniper')
  for (const [id, days, version] of [['media/lightbox', 18, '0.9'], ['tools/forge', 7, '1.4']] as const) if (before(days)) for (const b of u.systems.flatMap(s => s.bodies)) if (b.id === id) b.version = version
}

/** A month for the demo, with a bad moment in it now and then. */
async function invent(history: History, now = Date.now()) {
  const before = (t: number, days: number) => t < now - days * DAY
  for (let t = now - 29 * DAY; t <= now; t += now - t > DAY ? EVERY * 12 : EVERY) {
    const u = demo(t), hours = (now - t) / 3600000
    if (hours % 100 > 9 && hours % 100 < 10.2) for (const b of u.systems.flatMap(s => s.bodies)) if (b.id === 'home/room-sensors') { b.status = 'down'; b.statusReason = '0 of 1 replicas ready' }
    past(u, (days) => before(t, days))
    // One power cut in the month. The one that comes every ten minutes is for whoever watches now.
    const { power } = u
    if (power) { power.battery = hours > 130 && hours < 131.1; power.charge = power.battery ? 0.86 : 1 }
    await history.add(u, t)
  }
}

export async function buildServer(file?: Config) {
  const app = Fastify({ exposeHeadRoutes: false, routerOptions: { maxParamLength: 1024 } })
  const startedAt = new Date().toISOString(), dir = file && process.env.HISTORY_DIR, house = await new House(dir).load(), settings = await new Settings(dir).load(), views = await new Views(dir).load()
  /** What the file says, and under it what was set in the app. */
  const whole = (c: Config, { general, provider, users } = settings.now) => withPanel(c, { general, provider, users: users.length > 0 })
  settings.check = (next) => { if (file) whole(file, next) }
  let config = file && whole(file)
  let read: { at: string; trouble?: { at: string; text: string } } = { at: startedAt }
  const gateOf = (c?: Config) => gate(c?.access, c?.openbao && openbao(c.openbao), house, dir ? settings : undefined, !!c?.access?.oidc && !fixedIn(c).includes('oidc'))
  let music = musicOf(config), policy = policyWith(soundFrom(config?.music))
  let store = snapshots(config), access: Gate | undefined = await gateOf(config)
  const history = config ? new History(process.env.HISTORY_DIR) : new History(undefined, KEEP)
  const clients = new Map<ServerResponse, Gzip | undefined>(), screens = new Set<ServerResponse>(), asker = new Map<ServerResponse, FastifyRequest>()
  const event = (value: Universe) => `event: universe\ndata: ${JSON.stringify(value)}\n\n`
  function send(stream: ServerResponse, zip: Gzip | undefined, text: string) {
    if (stream.writableNeedDrain || zip?.writableNeedDrain) return void stream.destroy()
    if (!zip) return void stream.write(text)
    zip.write(text)
    zip.flush()
  }
  /** Ends it, and sends nothing more there: a stream may take a while to close. */
  function finish(stream: ServerResponse) {
    const zip = clients.get(stream)
    clients.delete(stream); screens.delete(stream); asker.delete(stream);
    (zip ?? stream).end()
  }
  function broadcast(text: string, forScreen = text) {
    for (const [stream, zip] of clients) send(stream, zip, screens.has(stream) ? forScreen : text)
  }

  app.addHook('onRequest', async (request, reply) => {
    reply.header('Content-Security-Policy', policy)
    reply.header('X-Content-Type-Options', 'nosniff')
    reply.header('Referrer-Policy', 'no-referrer')
    reply.header('Cross-Origin-Opener-Policy', 'same-origin')
    // Only once the owner has said that the address is https, and only for this one name.
    if (access?.base?.protocol === 'https:') reply.header('Strict-Transport-Security', 'max-age=31536000')
    if (!knownHost(request.headers.host, [process.env.ALLOWED_HOSTS, access?.host].filter(Boolean).join())) return reply.code(421).send()
    if (access && !access.passes(request)) return reply.code(401).header('Cache-Control', 'no-store').send()
    const at = request.routeOptions.url ?? '', managing = ['/api/manage/', '/api/settings/', '/api/setup', '/api/me/', '/api/music/'].some((p) => at.startsWith(p))
    if (request.method === 'POST' && (managing || ['/api/ask', '/api/listen', '/api/speak', '/api/login', '/api/logout'].includes(at))) {
      // Only this page may: another site would spend the time of the model, or try passwords.
      const { origin } = request.headers
      if (origin ? URL.parse(origin)?.host !== request.headers.host : managing) return reply.code(403).send()
      return
    }
    if (request.method !== 'GET') return reply.code(405).header('Allow', 'GET').send()
  })
  accessRoutes(app, () => access)
  const expel = () => { for (const [stream, request] of [...asker]) if (access && !access.sessionOf(request)) finish(stream) }
  manageRoutes(app, {
    live: !!config, startedAt, house, history, gate: () => access, config: () => read,
    watchers: () => {
      const at = new Map<string, number>()
      for (const stream of screens) { const mark = access?.sessionOf(asker.get(stream)!)?.kiosk; if (mark) at.set(mark, (at.get(mark) ?? 0) + 1) }
      return { people: clients.size - screens.size, screens: at }
    },
    expel, show: (mark, view) => { for (const [stream, request] of asker) if (access?.sessionOf(request)?.kiosk === mark) send(stream, clients.get(stream), `event: view\ndata: ${JSON.stringify(view)}\n\n`) },
  })
  musicRoutes(app, { music: () => music, mayOrder: (r) => !!access && !access.isScreen(r) })
  viewRoutes(app, { views, gate: () => access })
  settingsRoutes(app, {
    settings, house, gate: () => access, config: () => config,
    apply: async (all) => {
      const next = whole(file!)
      if (all) return void await app.replaceConfig(file!)
      if (access && !next.access) throw new Error('nobody would have to log in any more')
      const door = await gateOf(next)
      config = next; access = door
      expel()
    },
  })
  app.get('/api/universe', async (request, reply) => reply.header('Cache-Control', 'no-store').send(access?.isScreen(request) ? forScreens(store.current) : store.current))
  app.get('/api/summary', async (_, reply) => reply.header('Cache-Control', 'no-store').send(summary(store.current)))
  let invented: Promise<void> | undefined
  app.get('/api/history', async (_, reply) => {
    // Once, also for those who ask while it is being made.
    if (!config) await (invented ??= invent(history))
    return reply.header('Cache-Control', 'no-store').send(history.marks)
  })
  app.get<{ Params: { at: string } }>('/api/history/:at', async (request, reply) => {
    const data = await history.get(Number(request.params.at))
    if (!data) return reply.code(404).send()
    // With a login, whoever comes next to this browser may be somebody else.
    reply.header('Cache-Control', access ? 'no-store' : 'private, max-age=86400').header('Vary', 'Accept-Encoding').type('application/json')
    return /\bgzip\b/.test(String(request.headers['accept-encoding'] ?? '')) ? reply.header('Content-Encoding', 'gzip').send(data) : reply.send(await unpack(data))
  })
  const log = chronicle()
  const answering = (c?: Config) => (!c ? pretend : c.assistant && assistant(c.assistant, c.assistant.secret ? openbao(c.openbao!) : undefined))
  let answer = answering(config)
  const voiceOf = (c?: Config): Speech => (!c ? pretendSpeech : c.assistant ? speech(c.assistant, c.openbao && openbao(c.openbao)) : {})
  let voice = voiceOf(config)
  app.post('/api/ask', { bodyLimit: 64 * 1024 }, async (request, reply) => {
    if (!answer) return reply.code(404).send()
    const ask = askSchema.safeParse(request.body)
    if (!ask.success) return reply.code(400).send()
    reply.hijack()
    const stream = reply.raw, gone = new AbortController(), say = (part: Part) => { if (!stream.destroyed) stream.write(`${JSON.stringify(part)}\n`) }
    stream.once('close', () => gone.abort())
    stream.writeHead(200, { 'Content-Security-Policy': policy, 'X-Content-Type-Options': 'nosniff', 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' })
    // Something now and then, or a proxy may take the wait of a long thought for a dead line.
    const alive = setInterval(() => say({}), 15000)
    try {
      for await (const part of answer(() => store.current, ask.data, gone.signal, (voice) => log.lately(Date.now(), voice))) say(part)
      say({ done: true })
    } catch (error) {
      if (!(error instanceof Trouble)) console.error('Question not answered:', error instanceof Error ? error.message : error)
      say({ trouble: error instanceof Trouble ? error.message : 'Something went wrong here. Try again.' })
    } finally { clearInterval(alive); stream.end() }
  })
  app.addContentTypeParser(/^audio\//, { parseAs: 'buffer' }, (_, body, done) => done(null, body))
  /** Ends the work for somebody who has left, and tells the others what went wrong. */
  async function voiced<T>(reply: FastifyReply, work: (gone: AbortSignal) => Promise<T>) {
    const gone = new AbortController()
    reply.raw.once('close', () => gone.abort())
    reply.header('Cache-Control', 'no-store')
    try { return await work(gone.signal) } catch (error) {
      if (!(error instanceof Trouble)) console.error('Voice failed:', error instanceof Error ? error.message : error)
      return reply.code(502).send({ trouble: error instanceof Trouble ? error.message : 'Something went wrong here. Try again.' })
    }
  }
  app.post('/api/listen', { bodyLimit: MOST_AUDIO }, async (request, reply) => {
    const { listen } = voice, { body } = request, type = request.headers['content-type']
    if (!listen) return reply.code(404).send()
    if (!kindOf(type) || !Buffer.isBuffer(body) || !body.length) return reply.code(400).send()
    return voiced(reply, async (gone) => ({ text: await listen(body, type!, store.current, gone) }))
  })
  app.post('/api/speak', { bodyLimit: 8 * 1024 }, async (request, reply) => {
    const { speak } = voice, asked = speakSchema.safeParse(request.body)
    if (!speak) return reply.code(404).send()
    if (!asked.success) return reply.code(400).send()
    return voiced(reply, async (gone) => { const { type, audio } = await speak(asked.data.text, gone, asked.data.theme); return reply.type(type).send(audio) })
  })
  app.get('/api/health', async () => ({ ok: true, mode: store.current.mode }))
  app.get<{ Params: { id: string } }>('/api/icon/:id', async (request, reply) => {
    const image = await store.icons.get(request.params.id)
    if (!image) return reply.code(404).send()
    return reply.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'self'; sandbox")
      .type(image.type).send(image.data)
  })
  app.get('/api/models', async (_, reply) => reply.header('Cache-Control', 'no-store').send(await replaced()))
  app.get<{ Params: { name: string } }>('/api/models/:name', async (request, reply) => {
    const data = await modelFile(request.params.name)
    if (!data) return reply.code(404).send()
    // The page asks with the version in the address. With a login, nothing stays behind in the browser.
    return reply.header('Cache-Control', access ? 'no-store' : 'private, max-age=31536000, immutable').type('model/gltf-binary').send(data)
  })
  app.get('/api/events', (request, reply) => {
    if (clients.size >= MAX_WATCHERS) return void reply.code(503).header('Retry-After', '30').send()
    reply.hijack()
    const stream = reply.raw, packed = /\bgzip\b/.test(String(request.headers['accept-encoding'] ?? ''))
    stream.writeHead(200, {
      'Content-Security-Policy': policy, 'X-Content-Type-Options': 'nosniff', 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no', Vary: 'Accept-Encoding', ...packed && { 'Content-Encoding': 'gzip' },
    })
    // A reading is ten times smaller packed. Flushed each time, so that it arrives at once.
    const zip = packed ? createGzip({ level: 5, finishFlush: constants.Z_SYNC_FLUSH }) : undefined
    zip?.pipe(stream)
    clients.set(stream, zip); asker.set(stream, request)
    const mark = access?.sessionOf(request)?.kiosk, screen = !!mark
    if (mark) { screens.add(stream); house.visit(mark) }
    // A login that ends also ends what it had opened.
    const left = access?.sessionOf(request)?.until, end = left && setTimeout(() => finish(stream), Math.min(left - Date.now(), 2 ** 31 - 1))
    stream.once('close', () => { clients.delete(stream); screens.delete(stream); asker.delete(stream); zip?.destroy(); if (mark && access?.sessionOf(request)) house.visit(mark); if (end) clearTimeout(end) })
    send(stream, zip, event(screen ? forScreens(store.current) : store.current))
  })

  if (process.env.NODE_ENV === 'production') {
    await app.register(fastifyStatic, {
      root: resolve('dist'), preCompressed: true, cacheControl: false,
      // Names in assets/ carry a hash of what is inside; everything else is asked for again.
      setHeaders: (reply, path) => reply.header('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'),
    })
    app.setNotFoundHandler((request, reply) => {
      if (/^\/api(?:[/?]|$)/.test(request.url) || !request.headers.accept?.includes('text/html'))
        return reply.code(404).send()
      return reply.sendFile('index.html')
    })
  }
  const publish = (snapshot: Universe) => {
    broadcast(event(snapshot), screens.size ? event(forScreens(snapshot)) : undefined)
    log.add(snapshot)
    if (config) void history.add(snapshot)
  }
  // In turn: a slow start of an older config must not end after a newer one.
  let turn: Promise<unknown> = Promise.resolve()
  app.decorate('replaceConfig', (next: Config) => {
    const done = turn.then(() => replace(next))
    turn = done.catch(() => {})
    return done
  })
  app.decorate('refusedConfig', (why: string) => { read = { ...read, trouble: { at: new Date().toISOString(), text: why.split('\n\n')[0].slice(0, 500) } } })
  app.decorate('locked', () => !!access)
  async function replace(from: Config) {
    const next = whole(from)
    // Whoever wants that has to mean it.
    if (access && !next.access) throw new Error('it has no `access` any more, which would let everybody in. Restart the server if that is meant')
    const door = await gateOf(next), fresh = snapshots(next)
    await fresh.start(publish)
    // Whoever is watching has to show the login again: it may not be enough any more.
    if (access || door) for (const stream of [...clients.keys()]) finish(stream)
    access = door; file = from; config = next
    // Stopped before anything is sent, so that a late reading of the old config is dropped.
    const over = store.stop()
    store = fresh
    answer = answering(next)
    voice = voiceOf(next)
    music = musicOf(next); policy = policyWith(soundFrom(next.music))
    read = { at: new Date().toISOString() }
    publish(fresh.current)
    await over
  }
  let heartbeat: NodeJS.Timeout
  app.addHook('onReady', async () => {
    if (config && settings.canKeep && !settings.users.length && !access?.spare && !access?.fromProvider) console.log(`To make the first user, open Settings in the app and give this code: ${settings.code}`)
    // The past may take a moment to read, and the present does not wait for it.
    if (config) void history.load()
    await store.start(publish)
    heartbeat = setInterval(() => broadcast(': heartbeat\n\n'), 20000)
  })
  app.addHook('preClose', async () => {
    clearInterval(heartbeat)
    for (const stream of [...clients.keys()]) finish(stream)
    await store.stop()
  })
  return app
}

if (import.meta.main) {
  const config = loadConfig()
  if (config?.remoteIcons) {
    // The map does not wait for its pictures.
    void catalogue.load()
    setInterval(() => void catalogue.load(), 864e5).unref()
  }
  const app = await buildServer(config)
  const stop = () => { void app.close().catch(error => { console.error(error); process.exitCode = 1 }) }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  try {
    const address = await app.listen({ host: process.env.HOST ?? '127.0.0.1', port: Number(process.env.PORT ?? 8420) })
    console.log(`Listening on ${address}`)
    if (config && !app.locked() && !/^(127\.|localhost|::1)/.test(process.env.HOST ?? '127.0.0.1')) console.warn('No login is set: whoever reaches this address sees the whole homelab. Make a first user in the app, add `access` to the config, or keep a proxy that asks for a login in front.')
    const file = configFile()
    // Polled: editors replace files, and that ends other kinds of watching.
    if (file) watchFile(file, { interval: 2000, persistent: false }, () => {
      void (async () => {
        const next = loadConfig()
        if (next) { await app.replaceConfig(next); console.log('Config reloaded') }
      })().catch(error => { const why = error instanceof Error ? error.message : String(error); app.refusedConfig(why); console.error(`Config not reloaded, the previous one stays: ${why}`) })
    })
  } catch (error) {
    await app.close()
    throw error
  }
}
