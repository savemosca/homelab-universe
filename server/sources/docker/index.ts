import { z } from 'zod'
import { address, getJson, id, makeBody, source, text } from '../source.ts'
import { mapDocker, memoryOf, type Container, type Load, type Stats } from './map.ts'

const host = z.strictObject({
  /** Short, and never the same twice: the IDs of its apps begin with it. */
  name: text.regex(/^[\w.-]+$/, 'Expected letters, digits, dots and dashes'),
  /** Of a proxy that lets only reading through, never the socket of Docker itself: whoever may write there owns the machine. */
  url: address,
  /** Body ID of the machine, if it is on the map already. Without it the machine is added. */
  runsOn: id.optional(), system: id.optional(),
  /** Names of containers and of Compose projects. */
  ignore: z.array(text).default([]),
})
type Host = z.infer<typeof host>

/** Docker counts nanoseconds of processor since the start: two readings make a rate. */
function meter() {
  const before = new Map<string, { at: number; used: number }>()
  return (id: string, s: Stats, now = Date.now()): Load => {
    const used = s.cpu_stats?.cpu_usage?.total_usage, old = before.get(id)
    if (used !== undefined) before.set(id, { at: now, used })
    return { memoryBytes: memoryOf(s), cpuCores: old && used !== undefined && used >= old.used && now > old.at ? (used - old.used) / ((now - old.at) * 1e6) : undefined }
  }
}

function reader({ name, url }: Host) {
  const measure = meter()
  return async (signal: AbortSignal) => {
    const get = <T>(path: string) => getJson<T>(`Docker on ${name}`, new URL(`${url.replace(/\/$/, '')}${path}`), { signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]) })
    const [containers, info] = await Promise.all([get<Container[]>('/containers/json?all=1'), get<{ NCPU?: number; MemTotal?: number; OperatingSystem?: string; ServerVersion?: string }>('/info').catch(() => undefined)])
    const load = new Map<string, Load>(), left = containers.filter((c) => c.State === 'running').map((c) => c.Id)
    // Without these the map is still right, only without sizes.
    await Promise.all(Array.from({ length: 6 }, async () => { for (let id; (id = left.pop());) { const s = await get<Stats>(`/containers/${encodeURIComponent(id)}/stats?stream=false&one-shot=true`).catch(() => undefined); if (s) load.set(id, measure(id, s)) } }))
    await Promise.all(containers.filter((c) => c.State === 'exited' && c.Status.includes('(137)')).slice(0, 20).map(async (c) => { c.killed = (await get<{ State?: { OOMKilled?: boolean } }>(`/containers/${encodeURIComponent(c.Id)}/json`).catch(() => undefined))?.State?.OOMKilled }))
    return { containers, info, load }
  }
}

export default source({
  id: 'docker', name: 'Docker', order: 30,
  schema: z.strictObject({ hosts: z.array(host).min(1).refine((all) => new Set(all.map((h) => h.name)).size === all.length, 'Each host needs a name of its own') }),
  systems: ({ hosts }) => Object.fromEntries(hosts.map((h, i) => [`hosts.${i}.system`, h.system])),
  open({ hosts }, lab) {
    const all = hosts.map((h) => ({ h, read: reader(h), last: undefined as Awaited<ReturnType<ReturnType<typeof reader>>> | undefined }))
    return {
      async read(signal) {
        // One that is off does not hide the others.
        const silent = (await Promise.allSettled(all.map(async (x) => { x.last = await x.read(signal) }))).flatMap((r, i) => (r.status === 'rejected' ? [{ name: all[i].h.name, reason: r.reason as unknown }] : []))
        if (silent.length === all.length) throw silent[0].reason
        const seen = all.flatMap(({ h, last }) => (last ? [{ h, ...last }] : []))
        return (draft) => {
          for (const { h, containers, info, load } of seen) {
            const machine = h.runsOn ?? `docker/${h.name}`, on = draft.find(machine), system = h.system ?? lab.place()
            if (!h.runsOn) draft.add([makeBody({ id: machine, systemId: system, kind: 'device', name: h.name, status: silent.some((s) => s.name === h.name) ? 'down' : 'healthy', memoryCapacityBytes: info?.MemTotal, facts: [['System', info?.OperatingSystem], ['CPU threads', info?.NCPU], ['Docker', info?.ServerVersion]].flatMap(([label, value]) => (value ? [{ label: String(label), value: String(value) }] : [])) })])
            else if (on) on.memoryCapacityBytes ??= info?.MemTotal
            const { bodies, links, runs } = mapDocker(containers, { host: h.name, machine, system: (project) => h.system ?? lab.place(project), ignore: h.ignore, load })
            draft.add(bodies)
            draft.link(links)
            for (const [app, what] of runs) draft.runs.set(app, what)
          }
          const words = [silent.length && `Not answering: ${silent.map((s) => s.name).join(', ')}.`, ...hosts.flatMap((h) => (h.runsOn && !draft.find(h.runsOn) ? [`${h.name} runs on ${h.runsOn}, which is not on the map.`] : []))].filter(Boolean)
          return words.join(' ') || undefined
        }
      },
    }
  },
})
