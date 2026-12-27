import type { Body, Link, Moon } from '../../../shared/universe.ts'
import { iconUrl } from '../../icons.ts'
import { makeBody } from '../source.ts'

/** Only what is used of the long answers of Docker. */
export interface Container {
  Id: string; Names?: string[]; Image: string; State: string; Status: string; Created?: number; Labels?: Record<string, string>
  /** Asked for when it ended with 137, which may mean two things. */
  killed?: boolean
  Mounts?: { Type: string; Name?: string; Source?: string; Destination: string }[]
}
export interface Stats { cpu_stats?: { cpu_usage?: { total_usage?: number } }; memory_stats?: { usage?: number; stats?: Record<string, number> } }
export interface Load { cpuCores?: number; memoryBytes?: number }

const compose = (c: Container, what: string) => c.Labels?.[`com.docker.compose.${what}`]
const nameOf = (c: Container) => c.Names?.[0]?.replace(/^\//, '') ?? c.Id.slice(0, 12)
const tidy = (s: string) => s.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase())
const slug = (s: string) => s.replace(/[^\w.-]+/g, '-')

/** What Docker itself counts: without the pages of files, which it gives back when they are wanted. */
export const memoryOf = ({ memory_stats: m }: Stats) => (m?.usage === undefined ? undefined : Math.max(0, m.usage - (m.stats?.total_inactive_file ?? m.stats?.inactive_file ?? 0)))

/** Stopped by somebody, or done with its work, is not the same as broken. */
export function statusOf(c: Container): Pick<Moon, 'status'> & { why?: string } {
  if (c.State === 'running') return /\(unhealthy\)/.test(c.Status) ? { status: 'degraded', why: 'Its own health check fails.' } : { status: 'healthy' }
  if (c.State === 'restarting') return { status: 'degraded', why: 'It keeps restarting.' }
  if (c.State === 'paused') return { status: 'dormant', why: 'It is paused.' }
  if (c.killed) return { status: 'down', why: 'It ran out of memory.' }
  const code = Number(c.Status.match(/\((\d+)\)/)?.[1] ?? 0)
  // 137 and 143 are what is left behind by `docker stop`.
  return c.State === 'dead' || ![0, 137, 143].includes(code) ? { status: 'down', why: `It stopped with code ${code}.` } : { status: 'dormant', why: 'It is stopped.' }
}

const address = (labels: Record<string, string>) => {
  if (URL.canParse(labels['homepage.href'] ?? '') && /^https?:/.test(labels['homepage.href'])) return labels['homepage.href']
  for (const [k, rule] of Object.entries(labels)) {
    const host = /^traefik\.http\.routers\.[^.]+\.rule$/.test(k) && rule.match(/Host\(\s*[`"']([\w.-]+)[`"']/)?.[1]
    if (host) return `https://${host}`
  }
}

/** One app for each service of a Compose project, with its containers as copies, and one for each container that stands alone. */
export function mapDocker(containers: Container[], { host, machine, system, ignore, load }: { host: string; /** Body ID. */ machine: string; system: (project?: string) => string; ignore: string[]; load: Map<string, Load> }) {
  const bodies: Body[] = [], links: Link[] = [], runs = new Map<string, { images: string[]; names: string[] }>(), holds = new Map<string, Body[]>()
  const idOf = (project: string | undefined, name: string) => [host, project, name].flatMap((s) => (s ? slug(s) : [])).join('/')
  // What `docker compose run` leaves behind belongs to nobody.
  const lasting = containers.filter((c) => compose(c, 'oneoff') !== 'True' && !ignore.includes(nameOf(c)) && !ignore.includes(compose(c, 'project') ?? ''))
  for (const [id, copies] of Map.groupBy(lasting, (c) => idOf(compose(c, 'project'), compose(c, 'service') ?? nameOf(c)))) {
    const [first] = copies, labels = first.Labels ?? {}, project = compose(first, 'project'), service = compose(first, 'service') ?? nameOf(first)
    const states = copies.map(statusOf), ready = states.filter((s) => s.status === 'healthy').length, bad = states.find((s) => s.status === 'down' || s.status === 'degraded')
    const status = bad ? (ready || bad.status === 'degraded' ? 'degraded' : 'down') : ready ? 'healthy' : 'dormant'
    const moons = copies.flatMap((c, i): Moon[] => (states[i].status === 'dormant' ? [] : [{ id: c.Id.slice(0, 12), name: nameOf(c), status: states[i].status, nodeId: machine, restarts: 0, ...load.get(c.Id) }]))
    const sum = (of: (m: Moon) => number | undefined) => { const list = moons.flatMap((m) => of(m) ?? []); return list.length ? list.reduce((a, b) => a + b, 0) : undefined }
    const body = makeBody({
      id, systemId: system(project), kind: 'app', namespace: project, name: labels['homepage.name']?.slice(0, 100) || tidy(service), description: labels['homepage.description']?.slice(0, 400), icon: iconUrl(labels['homepage.icon'] || service),
      url: address(labels), status, statusReason: status === 'healthy' ? undefined : (bad ?? states[0]).why, replicas: { ready, desired: moons.length }, moons, cpuCores: sum((m) => m.cpuCores), memoryBytes: sum((m) => m.memoryBytes),
      version: first.Image.split('@')[0].split('/').at(-1)?.split(':')[1], createdAt: first.Created ? new Date(first.Created * 1000).toISOString() : undefined, facts: [{ label: 'Docker host', value: host }],
    })
    for (const m of first.Mounts ?? []) {
      // Single files and sockets are settings, not data.
      if (m.Type !== 'volume' && !(m.Type === 'bind' && !/\.\w+$|^\/(etc|dev|proc|sys|run|var\/run)(\/|$)/.test(m.Source ?? ''))) continue
      const key = m.Name ?? m.Source!, with_ = holds.get(key) ?? []
      body.volumes.push({ name: m.Type === 'volume' ? m.Name! : m.Destination, source: m.Type === 'volume' ? 'Docker volume' : m.Source, shared: with_.length > 0 })
      for (const o of with_) { for (const v of o.volumes) if (v.name === m.Name || v.source === m.Source) v.shared = true; links.push({ from: o.id, to: id, kind: 'shares-storage', label: m.Name ?? m.Destination }) }
      holds.set(key, [...with_, body])
    }
    if (moons.length) links.push({ from: id, to: machine, kind: 'runs-on' })
    for (const other of compose(first, 'depends_on')?.split(',') ?? []) if (other) links.push({ from: id, to: idOf(project, other.split(':')[0]), kind: 'depends-on' })
    runs.set(id, { images: [...new Set(copies.map((c) => c.Image))], names: [service] })
    bodies.push(body)
  }
  return { bodies, links, runs }
}
