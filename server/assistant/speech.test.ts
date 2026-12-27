import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { parseConfig } from '../config.ts'
import { demo } from '../demo.ts'
import { buildServer } from '../index.ts'
import { kindOf, namesFor, speech } from './speech.ts'

let other: Server | undefined
afterEach(() => { other?.closeAllConnections(); other?.close(); other = undefined })
/** A speech server that gives this answer, and keeps what it was sent. */
async function fake(answer: string, type = 'application/json', status = 200) {
  const seen: { url?: string; key?: string; body: string }[] = []
  other = createServer((req, res) => {
    let body = ''
    req.on('data', (d) => { body += d }).on('end', () => { seen.push({ url: req.url, key: req.headers.authorization, body }); res.writeHead(status, { 'Content-Type': type }).end(answer) })
  })
  await new Promise<void>((done) => other!.listen(0, '127.0.0.1', done))
  return { url: `http://127.0.0.1:${(other.address() as AddressInfo).port}/v1`, seen }
}
const u = demo(), here = new AbortController().signal, chat = { url: 'http://192.0.2.1/v1', model: 'm' }

it('sends the recording with the names on the map', async () => {
  const { url, seen } = await fake('{"text":" Come sta Gatus? "}')
  expect(await speech({ ...chat, speech: { url, listen: 'ears', language: 'it' } }).listen!(Buffer.from('sound'), 'audio/webm;codecs=opus', u, here)).toBe('Come sta Gatus?')
  expect(seen[0].url).toBe('/v1/audio/transcriptions')
  for (const part of ['question.webm', 'sound', 'ears', 'name="language"\r\n\r\nit', namesFor(u)]) expect(seen[0].body).toContain(part)
  expect(namesFor(u, 40).length).toBeLessThanOrEqual(40)
})
it('sends each key only to its own server', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'universe-'))
  try {
    await writeFile(join(dir, 'key'), 'chat-key')
    const { url, seen } = await fake('sound', 'audio/mpeg')
    const own = { speak: 'mouth', voice: 'v' }
    expect((await speech({ ...chat, credentialsDir: dir, speech: { url, ...own } }).speak!('Hello.', here)).audio.toString()).toBe('sound')
    await speech({ ...chat, url, credentialsDir: dir, speech: own }).speak!('Hello.', here)
    expect(seen.map((s) => s.key)).toEqual([undefined, 'Bearer chat-key'])
    expect(JSON.parse(seen[0].body)).toEqual({ model: 'mouth', voice: 'v', input: 'Hello.', response_format: 'mp3' })
  } finally { await rm(dir, { recursive: true }) }
})
it('does not pass on what the other side says when it fails', async () => {
  const { url } = await fake('secret address', 'text/plain', 500)
  const { listen, speak } = speech({ ...chat, speech: { url, listen: 'ears', speak: 'mouth', voice: 'v' } })
  await expect(speak!('Hello.', here)).rejects.toThrow('The speech model is not answering')
  await expect(listen!(Buffer.from('x'), 'audio/mp4', u, here)).rejects.toThrow('The speech model is not answering')
})
it('knows what browsers record, and a config that makes sense', () => {
  expect(kindOf('audio/mp4')?.file).toBe('question.m4a')
  expect(kindOf('audio/constructor')).toBeUndefined()
  const config = (s: string) => () => parseConfig(`assistant: { url: "http://192.0.2.1/v1", model: m, speech: ${s} }`)
  expect(config('{ listen: a }')().assistant?.speech?.listen).toBe('a')
  for (const wrong of ['{}', '{ speak: a }', '{ listen: a, credentialsDir: /run/x }', '{ listen: a, language: Italian }']) expect(config(wrong)).toThrow('speech')
})
it('answers this page only, and only sound of a fair size', async () => {
  const app = await buildServer(), headers = { 'content-type': 'audio/webm', host: 'localhost' }, url = '/api/listen'
  try {
    expect((await app.inject({ method: 'POST', url, headers, payload: Buffer.from('x') })).json().text).toMatch(/\?$/)
    expect((await app.inject({ method: 'POST', url, headers: { ...headers, origin: 'http://elsewhere.example' }, payload: Buffer.from('x') })).statusCode).toBe(403)
    expect((await app.inject({ method: 'POST', url, headers: { ...headers, 'content-type': 'audio/other' }, payload: Buffer.from('x') })).statusCode).toBe(400)
    expect((await app.inject({ method: 'POST', url, headers, payload: Buffer.alloc(5e6) })).statusCode).toBe(413)
    const spoken = await app.inject({ method: 'POST', url: '/api/speak', headers: { host: 'localhost' }, payload: { text: 'Hello there.' } })
    expect([spoken.headers['content-type'], spoken.rawPayload.subarray(0, 4).toString()]).toEqual(['audio/wav', 'RIFF'])
    expect((await app.inject({ method: 'POST', url: '/api/speak', headers: { host: 'localhost' }, payload: { text: 'x'.repeat(701) } })).statusCode).toBe(400)
  } finally { await app.close() }
})
