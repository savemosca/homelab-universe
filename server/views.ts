/** Views that all share, also the screens on a wall. Whoever manages the map keeps them; others have their own in their browser. */
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { MOST_VIEWS, type ViewsState } from '../shared/views.ts'
import type { Gate } from './access.ts'
import { Kept } from './kept.ts'

const line = (most: number) => z.string().trim().min(1).max(most).regex(/^[^\p{Cc}]+$/u), place = z.string().min(1).max(300)
export const viewsSchema = z.array(z.strictObject({
  id: z.string().regex(/^[\w-]{1,60}$/), name: line(60), note: line(140).optional(), theme: z.string().regex(/^[\w-]{1,40}$/).optional(), lens: z.string().regex(/^[\w-]{1,40}$/).optional(),
  boardId: place.optional(), bodyId: place.optional(), apart: z.boolean().optional(),
})).max(MOST_VIEWS).refine((l) => new Set(l.map((v) => v.id)).size === l.length, 'Each view needs an id of its own')
const file = z.object({ views: viewsSchema.default([]) })

export class Views {
  #kept: Kept<typeof file>
  constructor(dir?: string) { this.#kept = new Kept(dir, 'views.json', file) }
  async load() { await this.#kept.load(); return this }
  get canKeep() { return !!this.#kept.dir }
  get list() { return this.#kept.now.views }
  set(views: z.infer<typeof viewsSchema>) { return this.#kept.change(() => ({ views })) }
}

export function viewRoutes(app: FastifyInstance, { views, gate }: { views: Views; gate(): Gate | undefined }) {
  app.get('/api/views', async (_, reply): Promise<ViewsState> => { reply.header('Cache-Control', 'no-store'); return { views: views.list, canKeep: views.canKeep && !!gate() } })
  // The whole list at once: its order is that of the tour.
  app.post('/api/manage/views', { bodyLimit: 64 * 1024 }, async (request, reply) => {
    const asked = z.strictObject({ views: viewsSchema }).safeParse(request.body)
    if (!gate() || !views.canKeep) return reply.code(404).send()
    if (!asked.success) return reply.code(400).send({ trouble: z.prettifyError(asked.error).replaceAll('✖ ', '').slice(0, 300) })
    try { await views.set(asked.data.views) } catch (error) { console.error(`Views not kept: ${(error as NodeJS.ErrnoException).code ?? 'unknown error'}`); return reply.code(500).send({ trouble: 'That could not be kept. The log of the server says why.' }) }
    return reply.code(204).send()
  })
}
