import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { buildServer } from './index.ts'

let dir: string, app: Awaited<ReturnType<typeof buildServer>>
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'models-')); vi.stubEnv('MODELS_DIR', dir); app = await buildServer(undefined) })
afterEach(async () => { await app.close(); vi.unstubAllEnvs(); vi.restoreAllMocks(); await rm(dir, { recursive: true }) })
const get = (url: string) => app.inject({ url, headers: { host: 'localhost' } })

it('has nothing to replace without files', async () => {
  expect((await get('/api/models')).json()).toEqual({})
  expect((await get('/api/models/keeper')).statusCode).toBe(404)
})
it('gives out a model as soon as its file is there', async () => {
  await writeFile(join(dir, 'keeper.glb'), 'glTF and the rest')
  expect((await get('/api/models')).json()).toEqual({ keeper: expect.any(String) })
  const reply = await get('/api/models/keeper')
  expect(reply.headers['content-type']).toBe('model/gltf-binary'); expect(reply.body).toBe('glTF and the rest')
})
it('gives out no other file', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  await writeFile(join(dir, 'secret.glb'), 'glTF'); await writeFile(join(dir, 'radio.glb'), 'password')
  expect((await get('/api/models')).json()).toEqual({}); expect(warn).toHaveBeenCalled()
  for (const name of ['secret', 'radio', '..%2Funiverse.local', 'constructor']) expect((await get(`/api/models/${name}`)).statusCode, name).toBe(404)
})
