/** What whoever looks after the map may see and change. Who that is, `access.ts` decides, before any of this is reached. */
import { randomBytes, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { MOST_SCREENS, VIEW, type Failure, type Management, type Screen } from '../shared/manage.ts'
import { markOf, type Gate } from './access.ts'
import type { History } from './history.ts'
import type { House } from './house.ts'
import { modelStates } from './models.ts'

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }
const DAY = 864e5
const adding = z.strictObject({ name: z.string().trim().min(1).max(60), view: z.string().regex(VIEW).default('tour=wall&clean') })
const removing = z.strictObject({ id: z.string().max(80) })

export interface Watchers { people: number; /** How many pages each screen has open, by the mark of its token. */ screens: Map<string, number> }
interface Parts {
  live: boolean; startedAt: string; house: House; history: History
  gate(): Gate | undefined
  config(): { at: string; trouble?: Failure }
  watchers(): Watchers
  /** Ends the pages of those who may not look any more. */
  expel(): void
  /** Tells a screen to open on something else. */
  show(mark: string, view: string): void
}

/** What an owner should know, worst first. */
export function advise({ live, gate, screens, disk, wrong, freeBytes }: { live: boolean; gate?: Pick<Gate, 'base'>; screens: Pick<Screen, 'name' | 'seen' | 'at' | 'open'>[]; disk: boolean; wrong: number; freeBytes?: number }, now = Date.now()): string[] {
  if (!live) return []
  const old = screens.filter((s) => { const last = s.seen ?? s.at; return !s.open && last && now - Date.parse(last) > 30 * DAY })
  return [
    !gate && 'Nobody has to log in: whoever reaches this address sees the whole homelab. Make a first user under People, unless this is only for your own computer or behind a proxy that asks.',
    gate?.base?.protocol === 'http:' && 'The address in access.publicUrl begins with http: passwords and logins can be read on the way. Use https.',
    gate && !gate.base && 'access.publicUrl is not set, so the map cannot tell whether it is reached over https.',
    wrong >= 8 && `${wrong} wrong passwords in the last day.`,
    freeBytes !== undefined && freeBytes < 100 * 2 ** 20 && 'Less than 100 MB are free where the history is kept.',
    !disk && 'Without HISTORY_DIR the history is forgotten at every restart, and no links for screens can be made here.',
    ...old.map((s) => `${s.name} has not been here for ${Math.floor((now - Date.parse(s.seen ?? s.at!)) / DAY)} days. Remove it if it is gone.`),
  ].filter((x) => typeof x === 'string')
}

export function manageRoutes(app: FastifyInstance, { live, startedAt, house, history, gate, config, watchers, expel, show }: Parts) {
  app.get('/api/manage', async (_, reply): Promise<Management> => {
    const door = gate(), now = watchers(), size = await history.size(), models = await modelStates()
    const screens: Screen[] = [
      ...(door?.fixed ?? []).map((k) => ({ id: k.token, name: k.name, view: k.view, fixed: true, seen: house.seen(k.token), open: now.screens.get(k.token) ?? 0 })),
      ...(door ? house.screens : []).map(({ token, id, name, view, by, at }) => ({ id, name, view, fixed: false, seen: house.seen(token), open: now.screens.get(token) ?? 0, by, at })),
    ]
    reply.header('Cache-Control', 'no-store')
    const wrong = house.log.filter((h) => h.what === 'wrong-password' && Date.now() - Date.parse(h.at) < DAY).length
    return {
      version, startedAt, config: config(), models,
      history: { disk: !!history.dir, readings: history.marks.length, ...(history.marks.length && { since: new Date(history.marks[0].at).toISOString() }), ...(size && { bytes: size.bytes, freeBytes: size.freeBytes }), trouble: history.trouble },
      open: { people: now.people, screens: [...now.screens.values()].reduce((a, b) => a + b, 0) },
      advice: advise({ live, gate: door, screens, disk: !!history.dir, wrong, freeBytes: size?.freeBytes }),
      ...(door && { access: { screens, canAdd: !!house.dir, log: house.log, closedAt: house.closedAt } }),
    }
  })
  const kept = async (work: () => Promise<unknown>) => { try { await work(); return true } catch (error) { console.error(`Not kept: ${(error as NodeJS.ErrnoException).code ?? (error as Error).message}`); return false } }
  app.post('/api/manage/screens', { bodyLimit: 2048 }, async (request, reply) => {
    const door = gate(), asked = adding.safeParse(request.body)
    if (!door || !house.dir) return reply.code(404).send()
    if (!asked.success) return reply.code(400).send()
    if (house.screens.length >= MOST_SCREENS) return reply.code(409).send()
    const token = randomBytes(32).toString('base64url')
    if (!await kept(() => house.add({ ...asked.data, id: randomUUID(), token: markOf(token), by: door.sessionOf(request)!.name }))) return reply.code(500).send()
    // The only time that it is told. The hook has seen that the origin is this very page.
    return reply.header('Cache-Control', 'no-store').send({ link: new URL(`/#kiosk=${token}`, door.base ?? request.headers.origin).href })
  })
  app.post('/api/manage/screens/change', { bodyLimit: 2048 }, async (request, reply) => {
    const asked = z.strictObject({ id: z.string().max(80), name: adding.shape.name, view: z.string().regex(VIEW) }).safeParse(request.body)
    if (!asked.success) return reply.code(400).send()
    const screen = house.screens.find((s) => s.id === asked.data.id)
    if (!gate() || !screen) return reply.code(404).send()
    if (!await kept(() => house.edit(screen.id, asked.data))) return reply.code(500).send()
    show(screen.token, asked.data.view)
    return reply.code(204).send()
  })
  app.post('/api/manage/screens/reload', { bodyLimit: 1024 }, async (request, reply) => {
    const { id } = (request.body ?? {}) as { id?: unknown }
    // One from the config goes by its mark.
    const screen = [...gate()?.fixed ?? []].find((k) => k.token === id) ?? (gate() && house.screens.find((s) => s.id === id))
    if (!screen) return reply.code(404).send()
    show(screen.token, screen.view)
    return reply.code(204).send()
  })
  app.post('/api/manage/screens/remove', { bodyLimit: 1024 }, async (request, reply) => {
    const door = gate(), asked = removing.safeParse(request.body)
    if (!door) return reply.code(404).send()
    if (!asked.success) return reply.code(400).send()
    if (!house.screens.some((s) => s.id === asked.data.id)) return reply.code(404).send()
    if (!await kept(() => house.remove(asked.data.id, door.sessionOf(request)!.name))) return reply.code(500).send()
    expel()
    return reply.code(204).send()
  })
  app.post('/api/manage/close', { bodyLimit: 1024 }, async (request, reply) => {
    const door = gate()
    if (!door) return reply.code(404).send()
    if (!await kept(() => house.closeAll(door.sessionOf(request)!.name))) return reply.code(500).send()
    expel()
    return reply.code(204).send()
  })
}
