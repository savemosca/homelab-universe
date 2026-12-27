import type { Body, Link, SourceState, Universe } from '../shared/universe.ts'
import type { Config } from './config.ts'
import { demo } from './demo.ts'
import { inventory } from './collectors/inventory.ts'
import { kubernetesCollector } from './collectors/kubernetes.ts'
import { fileSecrets, mergeMachines, vsphereCollector, type Machine } from './collectors/vsphere.ts'
import { fileKey, mergeUnifi, unifiCollector, type Unifi } from './collectors/unifi.ts'
import { certificates } from './collectors/certificates.ts'
import { mergeMetrics, metricsCollector, type Readings } from './collectors/metrics.ts'
import { mergeBackups, veeamCollector } from './collectors/veeam.ts'
import { renovateCollector, type Update } from './collectors/renovate.ts'
import { openbao } from './openbao.ts'
import { Catalogue, PRODUCTS } from './catalogue.ts'
import { Icons } from './icons.ts'

type Cluster = { bodies: Body[]; links: Link[]; message?: string; scan?: Universe['scan'] }

/** API errors carry whole response bodies: log the status code, not the message. */
function describe(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code
  return code !== undefined ? `code ${String(code)}` : error instanceof Error ? error.message : 'unknown error'
}

/** Shared, so that a new config does not fetch the lists again. */
export const catalogue = new Catalogue()

export function snapshots(config?: Config, collect = config && kubernetesCollector(config)) {
  const icons = new Icons([...config?.iconHosts ?? [], ...[config?.iconBase, config?.unifi && PRODUCTS].flatMap(u => u ? [new URL(u).hostname] : [])], catalogue)
  let last: { time: number; data: Cluster } | undefined
  let pending: Promise<Universe> | undefined
  let current: Universe
  let timer: NodeJS.Timeout | undefined
  let stopped = false

  async function cluster(): Promise<SourceState> {
    const source = { id: 'kubernetes', name: 'Kubernetes' }
    try {
      const data = await collect!(waiting)
      last = { time: Date.now(), data }
      return { ...source, ok: true, message: data.message }
    } catch (error) {
      console.warn(`Kubernetes refresh failed: ${describe(error)}`)
      const age = last ? `Showing data from ${Math.floor((Date.now() - last.time) / 1000)} seconds ago.`
        : 'No successful snapshot yet.'
      return { ...source, ok: false, message: 'Kubernetes refresh failed. ' + age }
    }
  }

  const list = config?.vsphere && vsphereCollector(config.vsphere, config.vsphere.credentialsDir ? fileSecrets : openbao(config.openbao!))
  let machines: Machine[] = [], stores: Universe['stores']
  async function hypervisor(): Promise<SourceState> {
    const source = { id: 'vsphere', name: 'vSphere' }
    try {
      machines = await list!()
      stores = await list!.stores()
      return { ...source, ok: true }
    } catch (error) {
      return { ...source, ok: false, message: error instanceof Error ? error.message : 'unknown error' }
    }
  }

  const ask = config?.unifi && unifiCollector(config.unifi, config.unifi.credentialsDir ? fileKey : openbao(config.openbao!))
  let wires: Unifi | undefined
  async function network(): Promise<SourceState> {
    const [{ data, error }] = await Promise.all([ask!(), catalogue.loadProducts()])
    wires = data
    return { id: 'unifi', name: 'UniFi', ok: !error, message: error?.message }
  }

  const measure = config?.metrics && metricsCollector(config.metrics)
  let readings: Readings = {}
  async function metrics(): Promise<SourceState> {
    const source = { id: 'metrics', name: 'Metrics' }
    // Old numbers would tell of a battery or an attack that is over.
    try { readings = await measure!(); return { ...source, ok: true } } catch (error) { readings = {}; return { ...source, ok: false, message: describe(error) } }
  }

  const copies = config?.veeam && veeamCollector(config.veeam, config.veeam.credentialsDir ? fileSecrets : openbao(config.openbao!))
  const certify = config?.certificates ? certificates() : undefined

  const ships = config?.renovate && renovateCollector(config.renovate, config.renovate.secret ? openbao(config.openbao!) : undefined)
  let waiting: Update[] | undefined
  async function updates(): Promise<SourceState> {
    const { list, error } = await ships!()
    waiting = list
    return { id: 'renovate', name: 'Renovate', ok: !error, message: error?.message }
  }

  async function build(): Promise<Universe> {
    if (!config) return demo()
    const [bodies, state, vsphere, unifi, numbers, saved, coming] = await Promise.all([inventory(config), config.kubernetes?.enabled ? cluster() : undefined, list && hypervisor(), ask && network(), measure && metrics(), copies?.(), ships && updates()])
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
    const extra: Link[] = []
    if (vsphere && config.vsphere) {
      sources.push(vsphere)
      const found = mergeMachines(bodies, machines, config.vsphere)
      for (const b of found.bodies) if (!ids.has(b.id)) { ids.add(b.id); bodies.push(b) }
      extra.push(...found.links)
    }
    if (unifi && config.unifi) {
      sources.push(unifi)
      if (wires) {
        const found = mergeUnifi(bodies, wires, config.unifi, id => catalogue.product(id))
        for (const b of found.bodies) if (!ids.has(b.id)) { ids.add(b.id); bodies.push(b) }
        extra.push(...found.links)
      }
    }
    if (numbers) sources.push(numbers)
    if (saved && config.veeam) {
      sources.push({ id: 'veeam', name: 'Veeam', ok: !saved.error, message: saved.error?.message })
      mergeBackups(bodies, saved.list, config.veeam.maxAgeHours)
    }
    if (coming) sources.push(coming)
    const whole = mergeMetrics(bodies, readings)
    void certify?.(bodies)
    const systems = config.systems.map(({ id, name, tagline, color }) => ({
      id, name, tagline, color, bodies: bodies.filter(b => b.systemId === id),
    })).filter(s => s.bodies.length)
    // What the config says about two bodies wins over what was found.
    const said = new Set(config.links.map(l => `${l.from} ${l.to}`))
    const links = [...[...last?.data.links ?? [], ...extra].filter(l => !(l.found && said.has(`${l.from} ${l.to}`))), ...config.links].filter(l => ids.has(l.from) && ids.has(l.to))
    icons.publish(bodies)
    return { title: config.title, generatedAt: new Date().toISOString(), mode: 'live', systems, links, sources, scan: last?.data.scan, ...(stores?.length && { stores }), ...(config.assistant && { assistant: { deep: !!config.assistant.deepModel } }), ...whole }
  }

  function refresh() {
    pending ??= build().then(value => current = value).finally(() => { pending = undefined })
    return pending
  }

  return {
    icons, refresh, get current() { return current },
    async start(publish: (value: Universe) => void) {
      await refresh()
      if (stopped) return
      timer = setInterval(() => {
        if (!pending) void refresh().then(publish).catch(console.error)
      }, (config?.refreshSeconds ?? 15) * 1000)
    },
    async stop() {
      stopped = true
      clearInterval(timer)
      await pending
    },
  }
}
