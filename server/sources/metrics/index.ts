import { z } from 'zod'
import type { Body, Universe } from '../../../shared/universe.ts'
import { Trouble } from '../../trouble.ts'
import { address, source } from '../source.ts'

type Sample = { metric: Record<string, string>; value: [number, string] }
/** Everything asked of a Prometheus-compatible store. What it does not know is left out of the picture. */
const queries = {
  flags: 'network_ups_tools_ups_status == 1',
  charge: 'max(network_ups_tools_battery_charge)',
  load: 'max(network_ups_tools_ups_load)',
  runtime: 'max(network_ups_tools_battery_runtime)',
  alerts: 'sum(cs_alerts)',
  bans: 'sum by (origin) (cs_active_decisions)',
  gpu: 'max(nvidia_smi_utilization_gpu_ratio)',
  disks: 'max by (namespace, persistentvolumeclaim) (kubelet_volume_stats_used_bytes)',
  sizes: 'max by (namespace, persistentvolumeclaim) (kubelet_volume_stats_capacity_bytes)',
  sending: 'sum by (namespace, pod) (rate(container_network_transmit_bytes_total[2m]))',
} as const
/** These change slowly and cost more: once an hour. */
const slow = {
  peaks: 'sum by (namespace, pod) (max_over_time(container_memory_working_set_bytes{container!=""}[7d]))',
  growth: '(max by (namespace, persistentvolumeclaim) (kubelet_volume_stats_used_bytes) - max by (namespace, persistentvolumeclaim) (kubelet_volume_stats_used_bytes offset 7d)) / 7',
} as const
export type Readings = Partial<Record<keyof typeof queries | keyof typeof slow, Sample[]>> & { streakDays?: number }

const DAY = 86400
/** Whole days up to yesterday in which the nodes were seen nearly all the time. Today is not over yet. */
export function streak(values: [number, string][], perDay = 288): number {
  let days = 0
  for (const [, seen] of values.toReversed()) { if (Number(seen) < perDay * 0.97) break; days++ }
  return days
}

function collector({ url }: { url: string }) {
  let rare: { at: number; peaks: Sample[]; growth: Sample[] } | undefined
  let long: { day: number; days?: number } | undefined
  async function get(path: string, params: Record<string, string>) {
    const reply = await fetch(new URL(`/api/v1/${path}?${new URLSearchParams(params)}`, url), { redirect: 'error', signal: AbortSignal.timeout(8000) }).catch(() => { throw new Trouble('the metrics store is not answering') })
    if (!reply.ok) throw new Trouble(`the metrics store answered ${reply.status}`)
    return (await reply.json() as { data: { result: unknown[] } }).data.result
  }
  return async (now = Date.now()): Promise<Readings> => {
    const names = Object.keys(queries) as (keyof typeof queries)[]
    const lists = await Promise.all(names.map(n => get('query', { query: queries[n] }) as Promise<Sample[]>))
    const day = Math.floor(now / 1000 / DAY)
    // The past does not change: once a day is enough.
    if (long?.day !== day) {
      const [series] = await get('query_range', { query: 'count_over_time(count(kube_node_spec_unschedulable)[1d:5m])', start: String((day - 100) * DAY), end: String(day * DAY), step: '1d' }) as { values: [number, string][] }[]
      long = { day, days: series && streak(series.values) }
    }
    if (!rare || now - rare.at > 36e5) {
      const [peaks, growth] = await Promise.all([slow.peaks, slow.growth].map(query => get('query', { query }) as Promise<Sample[]>))
      rare = { at: now, peaks, growth }
    }
    return { peaks: rare.peaks, growth: rare.growth, ...Object.fromEntries(names.map((n, i) => [n, lists[i]])), streakDays: long.days }
  }
}

const first = (list?: Sample[]) => { const v = Number(list?.[0]?.value[1]); return list?.length && Number.isFinite(v) ? v : undefined }

/** Writes the readings onto the bodies they are about, and returns what is about the whole. */
export function mergeMetrics(bodies: Body[], r: Readings): Pick<Universe, 'power' | 'shield' | 'streakDays'> {
  const claim = (s: Sample) => `${s.metric.namespace}/${s.metric.persistentvolumeclaim}`, pod = (s: Sample) => `${s.metric.namespace}/${s.metric.pod}`
  const used = new Map(r.disks?.map(s => [claim(s), Number(s.value[1])])), sizes = new Map(r.sizes?.map(s => [claim(s), Number(s.value[1])])), sent = new Map(r.sending?.map(s => [pod(s), Number(s.value[1])]))
  const pace = new Map(r.growth?.map(s => [claim(s), Number(s.value[1])])), peaks = Map.groupBy(r.peaks ?? [], s => s.metric.namespace)
  for (const b of bodies) {
    if (b.kind !== 'app') continue
    b.volumes = b.volumes.map(v => {
      const key = `${b.namespace}/${v.name}`, usedBytes = used.get(key), capacityBytes = sizes.get(key) ?? v.capacityBytes, daily = pace.get(key) ?? 0
      if (usedBytes === undefined) return v
      const days = daily > 0 && capacityBytes ? Math.floor(Math.max(0, capacityBytes - usedBytes) / daily) : Infinity
      return { ...v, usedBytes, capacityBytes, ...(days <= 365 && { fullInDays: days }) }
    })
    // Also pods that are gone: the week is that of the app, not of its latest pod.
    const own = new RegExp(`^${b.id.split('/').at(-1)!.replace(/\.(?:statefulset|daemonset)$/, '').replace(/[.]/g, '\\.')}-(?:[a-z\\d]{6,10}-[a-z\\d]{5}|[a-z\\d]{5}|\\d+)$`)
    const peak = Math.max(0, ...(peaks.get(b.namespace ?? '') ?? []).filter(s => own.test(s.metric.pod)).map(s => Number(s.value[1])))
    if (peak) b.peakBytes = peak
    const out = b.moons.reduce((n, m) => n + (sent.get(`${b.namespace}/${m.name}`) ?? 0), 0)
    if (out) b.sendingBytes = Math.round(out)
  }
  // The exporter does not say on which node the card is; with one such node there is no doubt.
  const gpu = first(r.gpu), nodes = bodies.filter(b => b.kind === 'node' && b.gpu)
  if (gpu !== undefined && nodes.length === 1) nodes[0].gpuRatio = Math.min(1, gpu)
  const flags = r.flags?.map(s => s.metric.flag), charge = first(r.charge), load = first(r.load), runtime = first(r.runtime), alerts = first(r.alerts)
  const bans = (origin: string) => first(r.bans?.filter(s => s.metric.origin === origin)) ?? 0
  return {
    power: flags?.length ? { battery: flags.includes('OB'), low: flags.includes('LB'), charge: charge === undefined ? undefined : charge / 100, load: load === undefined ? undefined : load / 100,
      // Some models always say 0.
      minutes: runtime ? Math.round(runtime / 60) : undefined } : undefined,
    shield: alerts === undefined ? undefined : { alerts, banned: bans('crowdsec'), known: bans('CAPI'), bodyId: bodies.find(b => b.kind === 'app' && b.moons.length > 0 && !b.perNode && /(^|\/)crowdsec$/.test(b.id))?.id },
    streakDays: r.streakDays,
  }
}

export default source({
  id: 'metrics', name: 'Metrics', order: 50, schema: z.strictObject({ url: address }),
  open(settings) {
    const measure = collector(settings)
    // Old numbers would tell of a battery or an attack that is over.
    return { forget: true, async read() { const readings = await measure(); return ({ bodies, whole }) => void Object.assign(whole, mergeMetrics(bodies, readings)) } }
  },
})
