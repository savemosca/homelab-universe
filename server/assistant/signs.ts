/** The map as whoever answers has to know it: how it works, what each sign means, and what lights each of them up now. */
import type { Body, Universe } from '../../shared/universe.ts'
import { bytes, daysLeft, expiring, fullness, holed, percent, plural, restartedToday } from '../../shared/rules/format.ts'
import { sharesOn } from '../../shared/rules/gpu.ts'
import { group, lenses, type LensId } from '../../shared/rules/lens.ts'
import { birthdays, news, showerOn } from '../../shared/rules/news.ts'
import { beats, flowing, working } from '../../shared/rules/pulse.ts'
import { arrange } from '../../shared/rules/arrange.ts'
import { toursOf } from '../../shared/rules/tour.ts'
import { elders, landmarksOf } from '../../shared/rules/landmarks.ts'
import { themeOf, themes } from '../themes.ts'

/** The same from one question to the next, so that a server may keep what it has read of it. */
export const guide = (voice?: string) => `HOW THE MAP WORKS
- It is called Homelab Universe. It draws the real homelab, read again every 15 seconds: new apps, moves and faults appear by themselves. Nothing moves by chance: each motion is work that is being done, apart from what is called scenery below.
- Choosing something opens a panel with its details, and lights up what it needs and what needs it. Escape, or the names at the top left, lead back. A planet that has been chosen can be turned by dragging it.
- Colours follow one question at a time: ${lenses.map((l) => `${l.name} (${l.text})`).join(' ')}
- A simulation shows what would stop, move or be cut off without something, and how to switch it off well. The bar along the bottom goes back in time. Tours: ${toursOf([]).map((t) => t.name).join(', ')}.
- Appearance holds the themes (${themes.map((t) => t.name).join(', ')}), the old-screen effect, the music, Full or Light drawing, and About.
- A few small things are hidden for those who look around. Asked about one that is not in the legend, say that some are there to be found, and give none away.

LEGEND: WHAT EACH SIGN MEANS, AND WHY IT IS THERE
${themeOf(voice).legend.flatMap((g) => g.signs.map((s) => `- ${s.name}: ${s.text}`)).join('\n')}`

const some = (names: string[], most = 8, list = [...new Set(names)]) => (list.length > most ? `${list.slice(0, most).join(', ')} and ${list.length - most} more` : list.join(', '))

/** What one of them shows now, with the reading behind each sign. The numbers are those that the drawing uses. */
export function signsOn(u: Universe, b: Body, voice?: string, lens: LensId = 'purpose'): string[] {
  const all = u.systems.flatMap((s) => s.bodies), out: (string | false | undefined)[] = [], planets = !!themeOf(voice).sky
  if (b.kind === 'app') out.push(`Colour: ${group(u, lens).of(b).name} (coloured by ${lens})`)
  if (b.status === 'down') out.push(planets ? `Smoke and fire: it is down${b.statusReason ? `, ${b.statusReason}` : ''}` : 'Red: it is down')
  if (b.status === 'degraded') out.push(planets ? `Storm: it is degraded${b.statusReason ? `, ${b.statusReason}` : ''}` : 'Amber: it is degraded')
  if (!planets) return out.filter((x) => !!x) as string[]
  if (b.kind === 'node' && b.status !== 'down') {
    const here = all.filter((x) => x.moons.some((m) => m.nodeId === b.id)), waiting = here.filter((x) => x.update), full = here.flatMap((x) => x.volumes.map((v) => ({ x, v }))).sort((p, q) => fullness(q.v) - fullness(p.v))[0]
    out.push(b.memoryRatio !== undefined && `Ring: ${percent(b.memoryRatio)} of the memory in use, ${b.memoryRatio > 0.85 ? 'amber as it is above 85%' : 'green as it is not above 85%'}`,
      b.cpuRatio !== undefined && `Polar lights, spin and speed of the craft: CPU ${percent(b.cpuRatio)}`,
      b.gpuRatio !== undefined && `Volcano: the GPU is ${percent(b.gpuRatio)} busy${b.gpuRatio < 0.02 ? ', so it sleeps' : ''}`,
      b.gpu && `${plural(b.gpu.cards, 'moon')}: ${plural(b.gpu.cards, 'graphics card')} of ${plural(b.gpu.shares, 'share')}, ${Math.min(sharesOn(all, b.id).length, b.gpu.cards * b.gpu.shares)} taken`,
      b.cordoned && 'Eclipse: closed to new apps by somebody',
      waiting.length > 0 && `Freighter in orbit: updates wait for ${some(waiting.map((x) => x.name))}`,
      full && fullness(full.v) > 0.8 && `High sea, if it has one: the volume ${full.v.name} of ${full.x.name} is ${percent(fullness(full.v))} full`)
  }
  if (b.kind === 'app') for (const s of new Set(landmarksOf({ body: b, pods: b.moons } as unknown as Parameters<typeof landmarksOf>[0]).map((x) => x.kind))) out.push({
    database: 'Stack of discs: it is a database', silo: `${b.volumes.length > 1 ? 'Silos' : 'Silo'}: ${plural(b.volumes.length, 'volume')} of data`, twins: `Twin towers: ${plural(b.moons.length, 'copy', 'copies')}`, crane: 'Crane: it is less than a week old',
    windmill: `Windmill: it has scheduled jobs${working(b) ? '; it turns, as one ran in the last ten minutes' : '; it stands still, as none ran in the last ten minutes'}`, lighthouse: `Lighthouse: it has a page to open${expiring(b) ? `; its lamp is red, as the certificate ends in ${plural(daysLeft(b)!, 'day')}` : ''}`,
  }[s])
  const ruled = b.kind === 'app' ? arrange(u).boards.filter((x) => x.kind === 'node' && elders(x.tiles).some((t) => t.body.id === b.id)) : []
  if (ruled.length) out.push(`Monument: it is one of the oldest apps on ${some(ruled.map((x) => x.name))}`)
  out.push(holed(b) && `Glowing crack: ${b.risk!.exploited ? `${plural(b.risk!.exploited, 'hole')} that attackers use` : `${plural(b.risk!.critical, 'critical hole')} with a fix, and it is open to the internet`}`,
    b.kind === 'app' && restartedToday(b) && 'Meteor: it restarted in the last 24 hours',
    b.backup && (b.backup.good || b.status !== 'dormant') && (b.backup.good ? 'Dome: it has a recent backup' : `Red dome with holes: ${b.backup.failed ? 'the last backup failed' : 'the backup is old'}`),
    (b.sendingBytes ?? 0) > 1e6 && `Curtain of light: it is sending ${bytes(b.sendingBytes)}/s`,
    b.traffic && `Small lights: ${plural(b.traffic.clients, 'client')}, ${b.traffic.wireless} of them wireless. Its light runs at ${percent(flowing(b))} of full speed: ${bytes(b.traffic.bytesPerSecond)}/s`)
  return out.filter((x) => !!x) as string[]
}

/** The signs that stand out over the whole map, and whose they are. */
export function signsNow(u: Universe, voice?: string, now = new Date()): string[] {
  const all = u.systems.flatMap((s) => s.bodies), apps = all.filter((b) => b.kind === 'app'), out: string[] = []
  const add = (sign: string, list: Body[]) => { if (list.length) out.push(`${sign}: ${some(list.map((b) => b.name))}`) }
  const planets = !!themeOf(voice).sky
  add(planets ? 'Smoke and fire (down)' : 'Red (down)', all.filter((b) => b.status === 'down')); add(planets ? 'Storm (degraded)' : 'Amber (degraded)', all.filter((b) => b.status === 'degraded'))
  if (!planets) return out
  // Told apart here: who answers would mix them up.
  add('Glowing crack, as attackers use the hole', apps.filter((b) => holed(b) && b.risk!.exploited)); add('Glowing crack, as the hole is critical and the app open to the internet; attackers are not known to use it', apps.filter((b) => holed(b) && !b.risk!.exploited))
  add('Meteors (restarted in the last 24 hours)', apps.filter(restartedToday)); add('Turning windmill (a job in the last ten minutes)', apps.filter((b) => working(b)))
  add('Curtain of light (more than 1 MB/s sent)', all.filter((b) => (b.sendingBytes ?? 0) > 1e6)); add('Red dome (no good backup)', all.filter((b) => b.backup && !b.backup.good && b.status !== 'dormant')); add('Red lighthouse (certificate nearly over)', apps.filter((b) => b.url && expiring(b)))
  add('Eclipse (takes no new apps)', all.filter((b) => b.kind === 'node' && b.cordoned)); add('Amber ring (memory above 85%)', all.filter((b) => b.kind === 'node' && (b.memoryRatio ?? 0) > 0.85))
  const stars = Math.min(10, Math.floor((u.streakDays ?? 0) / 10)), shower = showerOn(now), old = birthdays(u, now)
  for (const b of all) if (b.gpuRatio !== undefined) out.push(`Volcano and moon, on ${b.name}: its GPU is ${percent(b.gpuRatio)} busy`)
  if (u.power?.battery) out.push('Red, slow star: the mains are out')
  out.push(`Constellation: ${plural(stars, 'star')}, for ${plural(u.streakDays ?? 0, 'day')} without a break in the readings`)
  if (shower) out.push(`Many shooting stars tonight: the ${shower}`)
  for (const { body, years } of old.slice(0, 3)) out.push(`Pink nova today: ${body.name} is ${plural(years, 'year')} old`)
  return out
}

const signs = { ward: 'Meteors burning on the air', cargo: 'Freighter landing', nova: 'Nova', comet: 'Comet', note: 'Word on the screen' } as Record<string, string>
/** What has just been seen, and why: a wonder lasts seconds, and the question about it comes later. Kept in memory only. */
export function chronicle(most = 30, keep = 6 * 36e5) {
  let before: Universe | undefined, seen: { at: number; text: string }[] = []
  return {
    add(now: Universe, at = Date.now()) {
      const was = before
      before = now
      if (!was || !was.systems.length || was.generatedAt === now.generatedAt) return
      const old = new Map(was.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const))), by = new Map(now.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const))), lines = news(was, now).map((e) => `${signs[e.kind] ?? e.kind}: ${e.text}`)
      for (const { bodyId, kind } of beats(was, now)) lines.push(kind === 'job' ? `Rocket: a scheduled job of ${by.get(bodyId)!.name} has finished` : `Geyser: ${by.get(bodyId)!.name} suddenly used much more CPU`)
      for (const b of by.values()) {
        const o = old.get(b.id), from = o?.moons.length === 1 && o.moons[0].nodeId, to = b.moons.length === 1 && b.moons[0].nodeId
        if (from && to && from !== to) lines.push(`Flight between planets: ${b.name} moved from ${by.get(from)?.name ?? from} to ${by.get(to)?.name ?? to}`)
        if (o && o.status !== b.status && (b.status === 'down' || b.status === 'degraded')) lines.push(`${b.status === 'down' ? 'Smoke and fire' : 'Storm'}: ${b.name}${b.statusReason ? `, ${b.statusReason}` : ''}`)
      }
      seen = [...seen, ...lines.map((text) => ({ at, text }))].filter((x) => at - x.at < keep).slice(-most)
    },
    /** Latest first. */
    lately: (now = Date.now()) => [...seen].reverse().map((x) => { const m = Math.round((now - x.at) / 6e4); return `${m < 1 ? 'just now' : m < 60 ? `${plural(m, 'minute')} ago` : `${plural(Math.round(m / 60), 'hour')} ago`}, ${x.text}` }),
  }
}
