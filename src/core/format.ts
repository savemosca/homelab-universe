import { time } from './clock.ts'
import type { Volume, Body, Status, System, Traffic } from '../../shared/universe.ts'

export function bytes(n: number | undefined): string {
  if (n === undefined) return 'n/a'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  while (n >= 1000 && i < units.length - 1) { n /= 1024; i++ }
  return `${n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)} ${units[i]}`
}

export function cores(n: number | undefined): string {
  if (n === undefined) return 'n/a'
  return n < 1 ? `${Math.round(n * 1000)}m CPU` : `${n.toFixed(1)} cores`
}

export const percent = (n: number | undefined) => (n === undefined ? 'n/a' : `${Math.round(n * 100)}%`)

export function ago(iso: string | undefined, now = time()): string {
  if (!iso) return 'never'
  const s = Math.max(0, (now - Date.parse(iso)) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return `${Math.floor(s / 86400)} d ago`
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export const statusLabel: Record<Status, string> = {
  healthy: 'Healthy', degraded: 'Degraded', down: 'Down', dormant: 'Asleep', unknown: 'Not monitored',
}

export const attention = (n: number) => `${n} ${n === 1 ? 'needs' : 'need'} attention`

export const needsAttention = (b: Body) => b.status === 'down' || b.status === 'degraded'

export const kindLabel: Record<Body['kind'], string> = {
  app: 'app', node: 'node', vm: 'virtual machine', network: 'network', device: 'device',
}

export const clients = (t: Traffic) => (t.clients ? `${plural(t.clients, 'client')}${t.wireless && t.wireless < t.clients ? `, ${t.wireless} wireless` : ''}` : 'No clients')
/** One short fact beside a name. */
export const aside = (b: Body) => (!b.traffic ? b.facts[0]?.value : b.traffic.clients ? plural(b.traffic.clients, 'client') : b.traffic.bytesPerSecond ? `${bytes(b.traffic.bytesPerSecond)}/s` : 'no clients')

export function headline(b: Body): string {
  if (b.status === 'dormant') return b.replicas?.desired === 0 && !b.schedules.length ? 'Asleep, scaled to zero' : 'Asleep'
  if (b.kind === 'node' && b.memoryRatio !== undefined) return `${percent(b.memoryRatio)} memory, ${percent(b.cpuRatio)} CPU`
  if (b.traffic && !needsAttention(b)) return [(b.traffic.clients || !b.traffic.bytesPerSecond) && clients(b.traffic), b.traffic.bytesPerSecond && `${bytes(b.traffic.bytesPerSecond)}/s`].filter(Boolean).join(', ')
  if (b.memoryBytes !== undefined) return `${bytes(b.memoryBytes)} of memory`
  return statusLabel[b.status]
}

export function systemSummary(s: System): string {
  const counts = new Map<Body['kind'], number>()
  for (const b of s.bodies) counts.set(b.kind, (counts.get(b.kind) ?? 0) + 1)
  return [...counts].map(([k, n]) => plural(n, kindLabel[k])).join(', ')
}

/** 0 to 1. A disk nobody measures counts as empty. */
export const fullness = (v: Volume) => (v.usedBytes !== undefined && v.capacityBytes ? Math.min(1, v.usedBytes / v.capacityBytes) : 0)

const DAY = 864e5
/** Days until the certificate of its address runs out; negative when it has. */
export const daysLeft = (b: Body, now = time()) => (b.certificateUntil ? Math.floor((Date.parse(b.certificateUntil) - now) / DAY) : undefined)
/** Two weeks: whatever renews certificates should have done it by then. */
export const expiring = (b: Body) => (daysLeft(b) ?? 99) < 14

/** A hole that wants something done: attackers use it, or it is critical and the app can be reached from the internet. */
export const holed = (b: Body) => !!b.risk && (b.risk.exploited > 0 || (b.risk.critical > 0 && b.reach === 'internet'))

export const restartedToday = (b: Body) => b.moons.some((m) => m.lastRestart && time() - Date.parse(m.lastRestart) < 864e5)
