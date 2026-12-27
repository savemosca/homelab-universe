import { Socket } from 'node:net'
import type { Body } from '../shared/universe.ts'
import type { Config } from './config.ts'
import { iconUrl } from './icons.ts'

function probe(host: string, port: number): Promise<boolean> {
  return new Promise(resolve => {
    const socket = new Socket()
    const finish = (ok: boolean) => {
      clearTimeout(timer)
      socket.destroy()
      resolve(ok)
    }
    const timer = setTimeout(() => finish(false), 2000)
    socket.once('error', () => finish(false))
    socket.connect(port, host, () => finish(true))
  })
}

export async function inventory(config: Config) {
  const entries = config.systems.flatMap(s => s.bodies.map(item => ({ systemId: s.id, item })))
  const bodies: Body[] = entries.map(({ systemId, item }) => ({
    systemId, id: item.id, name: item.name, kind: item.kind, description: item.description,
    url: item.url, icon: item.icon && iconUrl(item.icon), cpuCores: item.cpuCores,
    memoryBytes: item.memoryGb === undefined ? undefined : item.memoryGb * 1024 ** 3,
    // One copy, so that an app has a place on the map even if nobody says which.
    moons: item.kind === 'app' ? [{ id: item.id, name: item.name, status: 'unknown', nodeId: item.runsOn, restarts: 0 }] : [],
    status: 'unknown', restarts: 0, schedules: [], volumes: [],
    facts: Object.entries(item.facts ?? {}).map(([label, value]) => ({ label, value: String(value) })),
  }))
  const queue = entries.entries()
  async function worker() {
    for (const [i, { item }] of queue) {
      if (!item.probe) continue
      const { host, port } = item.probe
      // One lost packet is not an outage: a failure needs a second opinion.
      const ok = await probe(host, port) || await probe(host, port)
      bodies[i].status = ok ? 'healthy' : 'down'
      for (const m of bodies[i].moons) m.status = bodies[i].status
      if (!ok) bodies[i].statusReason = `TCP connection to ${host} on port ${port} failed or timed out.`
    }
  }
  await Promise.all(Array.from({ length: Math.min(12, entries.length) }, worker))
  return bodies
}
