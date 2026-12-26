import type { ServerResponse } from 'node:http'
import { watchFile } from 'node:fs'
import { resolve } from 'node:path'
import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import { configFile, loadConfig } from './config.ts'
import type { Config } from './config.ts'
import { catalogue, snapshots } from './snapshot.ts'
import type { Universe } from '../shared/universe.ts'

const policy = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:", "font-src 'self' data:", "worker-src 'self' blob:", "frame-ancestors 'self'",
  "object-src 'none'", "base-uri 'self'",
].join('; ')

declare module 'fastify' {
  interface FastifyInstance {
    /** Continues with another config, without dropping anyone who is watching. */
    replaceConfig(next: Config): Promise<void>
  }
}

export async function buildServer(config?: Config) {
  const app = Fastify({ exposeHeadRoutes: false, routerOptions: { maxParamLength: 1024 } })
  let store = snapshots(config)
  const clients = new Set<ServerResponse>()
  const event = (value: Universe) => `event: universe\ndata: ${JSON.stringify(value)}\n\n`
  function broadcast(text: string) {
    for (const stream of clients) {
      if (stream.writableNeedDrain) stream.destroy()
      else stream.write(text)
    }
  }

  app.addHook('onRequest', async (request, reply) => {
    reply.header('Content-Security-Policy', policy)
    reply.header('X-Content-Type-Options', 'nosniff')
    if (request.method !== 'GET') return reply.code(405).header('Allow', 'GET').send()
  })
  app.get('/api/universe', async (_, reply) => reply.header('Cache-Control', 'no-store').send(store.current))
  app.get('/api/health', async () => ({ ok: true, mode: store.current.mode }))
  app.get<{ Params: { id: string } }>('/api/icon/:id', async (request, reply) => {
    const image = await store.icons.get(request.params.id)
    if (!image) return reply.code(404).send()
    return reply.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'self'; sandbox")
      .type(image.type).send(image.data)
  })
  app.get('/api/events', (_, reply) => {
    reply.hijack()
    const stream = reply.raw
    stream.writeHead(200, {
      'Content-Security-Policy': policy, 'X-Content-Type-Options': 'nosniff', 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    })
    clients.add(stream)
    stream.once('close', () => clients.delete(stream))
    stream.write(event(store.current))
  })

  if (process.env.NODE_ENV === 'production') {
    await app.register(fastifyStatic, { root: resolve('dist') })
    app.setNotFoundHandler((request, reply) => {
      if (/^\/api(?:[/?]|$)/.test(request.url) || !request.headers.accept?.includes('text/html'))
        return reply.code(404).send()
      return reply.sendFile('index.html')
    })
  }
  const publish = (snapshot: Universe) => broadcast(event(snapshot))
  app.decorate('replaceConfig', async (next: Config) => {
    const fresh = snapshots(next)
    await fresh.start(publish)
    const old = store
    store = fresh
    publish(fresh.current)
    await old.stop()
  })
  let heartbeat: NodeJS.Timeout
  app.addHook('onReady', async () => {
    await store.start(publish)
    heartbeat = setInterval(() => broadcast(': heartbeat\n\n'), 20000)
  })
  app.addHook('preClose', async () => {
    clearInterval(heartbeat)
    for (const stream of clients) stream.end()
    await store.stop()
  })
  return app
}

if (import.meta.main) {
  const config = loadConfig()
  if (config) {
    await catalogue.load()
    setInterval(() => void catalogue.load(), 864e5).unref()
  }
  const app = await buildServer(config)
  const stop = () => { void app.close().catch(error => { console.error(error); process.exitCode = 1 }) }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  try {
    const address = await app.listen({ host: process.env.HOST ?? '127.0.0.1', port: Number(process.env.PORT ?? 8420) })
    console.log(`Listening on ${address}`)
    const file = configFile()
    // Polled: editors replace files, and that ends other kinds of watching.
    if (file) watchFile(file, { interval: 2000, persistent: false }, () => {
      void (async () => {
        const next = loadConfig()
        if (next) { await app.replaceConfig(next); console.log('Config reloaded') }
      })().catch(error => console.error(`Config not reloaded, the previous one stays: ${error instanceof Error ? error.message : error}`))
    })
  } catch (error) {
    await app.close()
    throw error
  }
}
