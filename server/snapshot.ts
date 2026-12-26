import type { Body, Link, SourceState, Universe } from '../shared/universe.ts'
import type { Config } from './config.ts'
import { demo } from './demo.ts'
import { inventory } from './collectors/inventory.ts'
import { kubernetesCollector } from './collectors/kubernetes.ts'
import { Icons } from './icons.ts'

type Cluster = { bodies: Body[]; links: Link[]; message?: string }

/** API errors carry whole response bodies: log the status code, not the message. */
function describe(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code
  return code !== undefined ? `code ${String(code)}` : error instanceof Error ? error.message : 'unknown error'
}

export function snapshots(config?: Config, collect = config && kubernetesCollector(config)) {
  const icons = new Icons(config?.iconHosts)
  let last: { time: number; data: Cluster } | undefined
  let pending: Promise<Universe> | undefined
  let current: Universe
  let timer: NodeJS.Timeout | undefined

  async function cluster(): Promise<SourceState> {
    const source = { id: 'kubernetes', name: 'Kubernetes' }
    try {
      const data = await collect!()
      last = { time: Date.now(), data }
      return { ...source, ok: true, message: data.message }
    } catch (error) {
      console.warn(`Kubernetes refresh failed: ${describe(error)}`)
      const age = last ? `Showing data from ${Math.floor((Date.now() - last.time) / 1000)} seconds ago.`
        : 'No successful snapshot yet.'
      return { ...source, ok: false, message: 'Kubernetes refresh failed. ' + age }
    }
  }

  async function build(): Promise<Universe> {
    if (!config) return demo()
    const [bodies, state] = await Promise.all([inventory(config), config.kubernetes?.enabled ? cluster() : undefined])
    const sources: SourceState[] = []
    if (bodies.length) sources.push({ id: 'inventory', name: 'Inventory', ok: true })
    if (state) sources.push(state)
    const ids = new Set(bodies.map(b => b.id))
    for (const body of last?.data.bodies ?? []) {
      if (ids.has(body.id)) {
        if (state) {
          state.ok = false
          state.message = `Duplicate body ID ${body.id} was skipped.`
        }
        continue
      }
      ids.add(body.id)
      // Publishing replaces the icon URL. Preserve upstream URLs in the last good data.
      bodies.push({ ...body })
    }
    const systems = config.systems.map(({ id, name, tagline, color }) => ({
      id, name, tagline, color, bodies: bodies.filter(b => b.systemId === id),
    })).filter(s => s.bodies.length)
    const links = [...last?.data.links ?? [], ...config.links].filter(l => ids.has(l.from) && ids.has(l.to))
    icons.publish(bodies)
    return { title: config.title, generatedAt: new Date().toISOString(), mode: 'live', systems, links, sources }
  }

  function refresh() {
    pending ??= build().then(value => current = value).finally(() => { pending = undefined })
    return pending
  }

  return {
    icons, refresh, get current() { return current },
    async start(publish: (value: Universe) => void) {
      await refresh()
      timer = setInterval(() => {
        if (!pending) void refresh().then(publish).catch(console.error)
      }, (config?.refreshSeconds ?? 15) * 1000)
    },
    async stop() {
      clearInterval(timer)
      await pending
    },
  }
}
