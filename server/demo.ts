import type { Body, BodyKind, Link, System, Universe } from '../shared/universe.ts'

const groups = [
  ['orbit', 'Machine Yard', 'Compute and network', '#61cafa',
    'Juniper,Elm,Maple,Willow,Cedar,Gatehouse,Switchboard,Cold Store,Weather Vane'],
  ['media', 'Lantern', 'The family archive', '#f7ac69',
    'Lantern Cinema,Lightbox,Soundstage,Reel Index,Waveform,Subtitles,Transcoder,Reading Room,Scan Desk'],
  ['home', 'Hearth', 'Rooms and routines', '#72d6a5',
    'Hearth Control,Doorbell,Room Sensors,Greenhouse,Event Bus,Workshop,Energy Ledger,Night Lights,Water Meter'],
  ['tools', 'Workbench', 'Projects and experiments', '#ab96ff',
    'Forge,Build Runner,Notebook,Parcel Registry,Paper Trail,Sketchpad,Timekeeper,Link Shelf,Preview'],
  ['ops', 'Lookout', 'Reliability and backups', '#f084a4',
    'Watchtower,Signal Logs,Pulse,Trace Desk,Alarm Bell,Certificate Keeper,Name Service,Vault Mirror,Nightly Backup'],
] as const

export function demo(now = Date.now()): Universe {
  const ago = (seconds: number) => new Date(now - seconds * 1000).toISOString()
  const links: Link[] = []
  const systems: System[] = groups.map(([id, name, tagline, color, names], group) => {
    const bodies = names.split(',').map((title, i): Body => {
      const slug = title.toLowerCase().replaceAll(' ', '-')
      const kind: BodyKind = group ? 'app' : i < 5 ? 'node' : i < 7 ? 'network' : i === 7 ? 'vm' : 'device'
      const body: Body = {
        id: kind === 'node' ? 'node/' + slug : id + '/' + slug, systemId: id,
        name: title, kind, status: 'healthy', restarts: 0, moons: [], schedules: [], volumes: [],
        createdAt: ago((i + 11 * group + 14) * 86400), facts: [],
      }
      const drift = Math.sin(now / 31000 + i + group) * 0.045
      if (!group) {
        body.facts.push({ label: 'IP', value: '192.0.2.' + (10 + i) })
        if (kind === 'node') {
          body.cpuRatio = 0.17 + i * 0.15 + drift
          body.cpuCores = body.cpuRatio * 16
          body.memoryCapacityBytes = (i === 3 ? 12 : 8) * 2 ** 30
          body.tainted = !i
          body.facts.push({ label: 'Role', value: i ? 'Worker' : 'Control plane' }, { label: 'OS', value: 'Talos Linux' })
        }
        if (i === 8) body.status = 'unknown'
        return body
      }
      body.namespace = id
      body.url = `https://${slug}.example.lan`
      const busy = slug === 'transcoder'
      const waits = slug === 'nightly-backup', desired = slug === 'preview' || waits ? 0 : busy ? 4 : i % 4 === 0 ? 3 : 1
      const ready = slug === 'greenhouse' ? 0 : slug === 'forge' ? 2 : desired
      // A job that waits for its time has no replicas, and is not asleep either.
      if (!waits) body.replicas = { desired, ready }
      if (!desired && !waits) {
        body.status = 'dormant'
        body.statusReason = 'Preview environments are scaled to zero.'
      } else if (ready < desired) {
        body.status = ready ? 'degraded' : 'down'
        body.statusReason = ready ? 'One replica is in CrashLoopBackOff.' : 'The greenhouse controller failed its readiness check.'
      }
      for (let j = 0; j < desired; j++) {
        const nodeId = 'node/' + ['elm', 'maple', 'willow', 'cedar'][(i + group + j) % 4]
        body.moons.push({
          id: body.id + '-' + j, name: slug + '-' + j, nodeId,
          status: j < ready ? 'healthy' : 'down', restarts: j < ready ? i % 3 : 17,
          cpuCores: (busy ? 4.7 : 0.08 + i * 0.023) + drift, memoryBytes: (busy ? 900 : 90 + ((i * 7 + group * 5) % 9) * 70) * 2 ** 20,
        })
        links.push({ from: body.id, to: nodeId, kind: 'runs-on' })
      }
      body.cpuCores = body.moons.reduce((n, m) => n + m.cpuCores!, 0)
      body.memoryBytes = body.moons.reduce((n, m) => n + m.memoryBytes!, 0)
      body.restarts = body.moons.reduce((n, m) => n + m.restarts, 0)
      if (group === 1 && [0, 3, 6].includes(i)) {
        body.volumes.push({ name: 'reels', capacityBytes: 8 * 2 ** 40, shared: true })
        if (i) links.push({ from: 'media/lantern-cinema', to: body.id, kind: 'shares-storage', label: 'reels' })
      } else if (i === 1) body.volumes.push({ name: slug + '-data', capacityBytes: 32 * 2 ** 30, shared: false })
      if (i === 1 || slug === 'nightly-backup') {
        const run = new Date(now)
        run.setUTCHours(2, 15, 0, 0)
        if (+run + 90000 > now) run.setUTCDate(run.getUTCDate() - 1)
        body.schedules.push({ name: slug + '-sync', cron: '15 2 * * *', suspended: false,
          lastRun: run.toISOString(), lastSuccess: new Date(+run + 90000).toISOString() })
      }
      return body
    })
    return { id, name, tagline, color, bodies }
  })
  links.push({ from: 'tools/build-runner', to: 'tools/forge', kind: 'depends-on' })
  // The gateway, what hangs from it, and who is connected where.
  const wires: [string, string, string | undefined, number, number, number][] = [
    ['gateway', 'Drawbridge', undefined, 1, 0, 4.2e6], ['trunk', 'Trunk Switch', 'gateway', 14, 0, 3.6e6], ['attic', 'Attic Switch', 'trunk', 6, 0, 2.4e5],
    ['porch-ap', 'Porch Antenna', 'trunk', 9, 9, 9e4], ['studio-ap', 'Studio Antenna', 'attic', 5, 5, 6.1e5]]
  for (const [slug, name, up, clients, wireless, bytesPerSecond] of wires) {
    systems[0].bodies.push({ id: 'orbit/' + slug, systemId: 'orbit', kind: 'device', name, status: 'healthy', restarts: 0, moons: [], volumes: [], schedules: [], createdAt: ago(40 * 86400),
      facts: [{ label: 'IP', value: '192.0.2.' + (40 + wires.findIndex(w => w[0] === slug)) }], traffic: { clients, wireless, bytesPerSecond: Math.round(bytesPerSecond * (1 + 0.4 * Math.sin(now / 47000 + clients))) } })
    if (up) links.push({ from: 'orbit/' + slug, to: 'orbit/' + up, kind: 'depends-on', label: 'Uplink' })
  }
  systems[0].bodies.filter(b => b.kind === 'network').forEach((b, i) => { b.traffic = { clients: 21 - i * 8, wireless: 14 - i * 14 || 0, bytesPerSecond: 3.1e6 / (1 + i * 9) } })
  links.push({ from: 'home/hearth-control', to: 'home/event-bus', kind: 'depends-on', found: true }, { from: 'ops/watchtower', to: 'ops/pulse', kind: 'depends-on', found: true })
  const yard = systems.flatMap(s => s.bodies)
  for (const node of yard.filter(b => b.kind === 'node')) {
    const pods = yard.flatMap(b => b.moons).filter(m => m.nodeId === node.id)
    node.memoryBytes = (node.tainted ? 3.2 : 0.9) * 2 ** 30 + pods.reduce((n, m) => n + m.memoryBytes!, 0)
    node.memoryRatio = node.memoryBytes / node.memoryCapacityBytes!
    // What apps reserve is more than what they use, as in most homelabs.
    for (const m of pods) m.requestBytes = m.memoryBytes! * 1.6
    node.reservedBytes = Math.min(node.memoryCapacityBytes! * 0.94, 1.6 * node.memoryBytes)
  }
  const the = (id: string) => yard.find(b => b.id === id)!
  // A scanner hangs on one node.
  the('media/scan-desk').hosts = the('media/scan-desk').moons.map(m => m.nodeId!)
  for (const id of ['media/lantern-cinema', 'media/lightbox', 'tools/link-shelf']) the(id).reach = 'internet'
  // One of everything there is to see.
  Object.assign(the('node/willow'), { gpuRatio: 0.35 + 0.3 * Math.sin(now / 40000) })
  the('node/willow').gpu = { cards: 2, shares: 4 }
  the('node/willow').facts.push({ label: 'GPU', value: '2 × Tesla P4, 8 GB, in 4 shares each' })
  yard.filter(b => b.kind === 'app').flatMap(b => b.moons.filter(m => m.nodeId === 'node/willow').slice(0, 1)).slice(0, 5).forEach(m => { m.gpuShares = 1 })
  the('node/maple').cordoned = true
  the('media/lightbox').risk = { exploited: 1, critical: 1, holes: [{ id: 'CVE-2021-44228', pkg: 'log4j-core', installed: '2.14.1', fixed: '2.15.0', severity: 'critical', exploited: true, title: 'Remote code execution through log messages' }] }
  the('media/lantern-cinema').update = '2.0'
  for (const b of yard) if (b.kind === 'app') { b.peakBytes = (b.memoryBytes ?? 0) * 0.7; for (const v of b.volumes) if (!v.source?.startsWith('//') && b.namespace !== 'media') v.unsaved = true }
  the('orbit/cold-store').backup = { at: ago(9 * 86400), failed: true, good: false }
  the('media/lantern-cinema').sendingBytes = 9e6
  for (const v of the('media/lantern-cinema').volumes) v.usedBytes = v.capacityBytes! * 0.94
  for (const b of yard) if (b.url) b.certificateUntil = ago(-(b.id === 'media/lightbox' ? 6 : 61) * 86400)
  for (const b of yard) if (b.kind === 'app') b.version = '1.' + (b.name.length % 7)
  // A power cut of one minute in every ten, an attack every two minutes, and a release every six hours.
  const minute = Math.floor(now / 60000), guard = the('ops/alarm-bell')
  the('tools/notebook').version = '2.' + Math.floor(minute / 360) % 40
  const host = yard.find(b => b.kind === 'device')
  // Every node and virtual machine shares one physical box.
  if (host) for (const b of yard) if (b.kind === 'node' || b.kind === 'vm') links.push({ from: b.id, to: host.id, kind: 'runs-on' })
  return { title: 'Firefly Homelab', mode: 'demo', assistant: { deep: true, listen: true, speak: true }, generatedAt: ago(0), systems, links, streakDays: 47, stores: [{ name: 'fast-disk', capacityBytes: 2e12, freeBytes: 0.22e12 }, { name: 'slow-disk', capacityBytes: 4e12, freeBytes: 2.9e12 }], scan: { at: ago(8 * 3600), images: 41, failed: 0 },
    power: { battery: minute % 10 === 9, low: false, charge: minute % 10 === 9 ? 0.86 : 1, load: 0.31, minutes: 38 },
    shield: { alerts: Math.floor(minute / 2) * 2, banned: 22, known: 15154, bodyId: guard.id },
    sources: [{ id: 'demo', name: 'Simulated inventory', ok: true }] }
}
