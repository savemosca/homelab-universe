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
import { planetWords, type SkyWords } from '../../shared/rules/words.ts'
import { themeOf, themes } from '../themes.ts'

/** The same from one question to the next, so that a server may keep what it has read of it. */
export const guide = (voice?: string) => `HOW THE MAP WORKS
- It is called Homelab Universe. It draws the real homelab, read again every 15 seconds: new apps, moves and faults appear by themselves. Nothing moves by chance: each motion is work that is being done, apart from what is called scenery below.
- Choosing something opens a panel with its details, and lights up what it needs and what needs it. Escape, or the names at the top left, lead back. A planet that has been chosen can be turned by dragging it.
- Colours follow one question at a time: ${lenses.map((l) => `${l.name} (${l.text})`).join(' ')}
- A simulation shows what would stop, move or be cut off without something, and how to switch it off well. The bar along the bottom goes back in time. Tours: ${toursOf([]).map((t) => t.name).join(', ')}.
- Settings, Appearance holds the themes (${themes.map((t) => t.name).join(', ')}), the old-screen effect and the quality of the drawing. The other sections of Settings hold the music, the account, users, single sign-on, wall screens and About.
- A few small things are hidden for those who look around. Asked about one that is not in the legend, say that some are there to be found, and give none away.

LEGEND: WHAT EACH SIGN MEANS, AND WHY IT IS THERE
${themeOf(voice).legend.flatMap((g) => g.signs.map((s) => `- ${s.name}: ${s.text}`)).join('\n')}`

const wordsOf = (voice?: string) => themeOf(voice).words ?? planetWords
const some = (names: string[], most = 8, list = [...new Set(names)]) => (list.length > most ? `${list.slice(0, most).join(', ')} and ${list.length - most} more` : list.join(', '))

/** What one of them shows now, with the reading behind each sign. The numbers are those that the drawing uses. */
export function signsOn(u: Universe, b: Body, voice?: string, lens: LensId = 'purpose'): string[] {
  const all = u.systems.flatMap((s) => s.bodies), out: (string | false | undefined)[] = [], sky = !!themeOf(voice).sky, w: SkyWords = wordsOf(voice)
  if (b.kind === 'app') out.push(`Colour: ${group(u, lens).of(b).name} (coloured by ${lens})`)
  if (b.status === 'down') out.push(sky ? `${w.down}: it is down${b.statusReason ? `, ${b.statusReason}` : ''}` : 'Red: it is down')
  if (b.status === 'degraded') out.push(sky ? `${w.degraded}: it is degraded${b.statusReason ? `, ${b.statusReason}` : ''}` : 'Amber: it is degraded')
  if (!sky) return out.filter((x) => !!x) as string[]
  if (b.kind === 'node' && b.status !== 'down') {
    const here = all.filter((x) => x.moons.some((m) => m.nodeId === b.id)), waiting = here.filter((x) => x.update), full = here.flatMap((x) => x.volumes.map((v) => ({ x, v }))).sort((p, q) => fullness(q.v) - fullness(p.v))[0]
    out.push(b.memoryRatio !== undefined && `${w.ring}: ${percent(b.memoryRatio)} of the memory in use, ${b.memoryRatio > 0.85 ? 'amber as it is above 85%' : 'green as it is not above 85%'}`,
      b.cpuRatio !== undefined && `${w.cpu}: CPU ${percent(b.cpuRatio)}`,
      b.gpuRatio !== undefined && `${w.gpu}: the GPU is ${percent(b.gpuRatio)} busy${b.gpuRatio < 0.02 ? ', so it sleeps' : ''}`,
      b.gpu && `${plural(b.gpu.cards, w.card)}: ${plural(b.gpu.cards, 'graphics card')} of ${plural(b.gpu.shares, 'share')}, ${Math.min(sharesOn(all, b.id).length, b.gpu.cards * b.gpu.shares)} taken`,
      b.cordoned && `${w.closed}: closed to new apps by somebody`,
      waiting.length > 0 && `${w.waiting}: updates wait for ${some(waiting.map((x) => x.name))}`,
      full && fullness(full.v) > 0.8 && `${w.full}: the volume ${full.v.name} of ${full.x.name} is ${percent(fullness(full.v))} full`)
  }
  if (b.kind === 'app') for (const s of new Set(landmarksOf({ body: b, pods: b.moons } as unknown as Parameters<typeof landmarksOf>[0]).map((x) => x.kind))) out.push({
    database: `${w.database}: it is a database`, silo: `${b.volumes.length > 1 ? w.volumes : w.volume}: ${plural(b.volumes.length, 'volume')} of data`, twins: `${w.copies}: ${plural(b.moons.length, 'copy', 'copies')}`, crane: `${w.young}: it is less than a week old`,
    windmill: `${w.jobs}: it has scheduled jobs; ${working(b) ? `${w.turns}, as one` : `${w.still}, as none`} ran in the last ten minutes`, lighthouse: `${w.page}: it has a page to open${expiring(b) ? `; ${w.lamp}, as the certificate ends in ${plural(daysLeft(b)!, 'day')}` : ''}`,
  }[s])
  const ruled = w.eldest && b.kind === 'app' ? arrange(u).boards.filter((x) => x.kind === 'node' && elders(x.tiles).some((t) => t.body.id === b.id)) : []
  if (ruled.length) out.push(`${w.eldest}: it is one of the oldest apps on ${some(ruled.map((x) => x.name))}`)
  out.push(holed(b) && `${w.hole}: ${b.risk!.exploited ? `${plural(b.risk!.exploited, 'hole')} that attackers use` : `${plural(b.risk!.critical, 'critical hole')} with a fix, and it is open to the internet`}`,
    b.kind === 'app' && restartedToday(b) && `${w.restarted}: it restarted in the last 24 hours`,
    b.backup && (b.backup.good || b.status !== 'dormant') && (b.backup.good ? `${w.backup}: it has a recent backup` : `${w.noBackup}: ${b.backup.failed ? 'the last backup failed' : 'the backup is old'}`),
    (b.sendingBytes ?? 0) > 1e6 && `${w.sending}: it is sending ${bytes(b.sendingBytes)}/s`,
    b.traffic && `${w.clients}: ${plural(b.traffic.clients, 'client')}, ${b.traffic.wireless} of them wireless. ${w.flow} at ${percent(flowing(b))} of full speed: ${bytes(b.traffic.bytesPerSecond)}/s`)
  return out.filter((x) => !!x) as string[]
}

/** The signs that stand out over the whole map, and whose they are. */
export function signsNow(u: Universe, voice?: string, now = new Date()): string[] {
  const all = u.systems.flatMap((s) => s.bodies), apps = all.filter((b) => b.kind === 'app'), out: string[] = []
  const add = (sign: string, list: Body[]) => { if (list.length) out.push(`${sign}: ${some(list.map((b) => b.name))}`) }
  const sky = !!themeOf(voice).sky, w = wordsOf(voice)
  add(sky ? `${w.down} (down)` : 'Red (down)', all.filter((b) => b.status === 'down')); add(sky ? `${w.degraded} (degraded)` : 'Amber (degraded)', all.filter((b) => b.status === 'degraded'))
  if (!sky) return out
  // Told apart here: who answers would mix them up.
  add(`${w.hole}, as attackers use the hole`, apps.filter((b) => holed(b) && b.risk!.exploited)); add(`${w.hole}, as the hole is critical and the app open to the internet; attackers are not known to use it`, apps.filter((b) => holed(b) && !b.risk!.exploited))
  add(`${w.restartedMany} (restarted in the last 24 hours)`, apps.filter(restartedToday)); add(`${w.turning} (a job in the last ten minutes)`, apps.filter((b) => working(b)))
  add(`${w.sending} (more than 1 MB/s sent)`, all.filter((b) => (b.sendingBytes ?? 0) > 1e6)); add(`${w.noBackupMany} (no good backup)`, all.filter((b) => b.backup && !b.backup.good && b.status !== 'dormant')); add(`${w.certificate} (certificate nearly over)`, apps.filter((b) => b.url && expiring(b)))
  add(`${w.closed} (takes no new apps)`, all.filter((b) => b.kind === 'node' && b.cordoned)); add(`${w.ringHigh} (memory above 85%)`, all.filter((b) => b.kind === 'node' && (b.memoryRatio ?? 0) > 0.85))
  const stars = Math.min(10, Math.floor((u.streakDays ?? 0) / 10)), shower = showerOn(now), old = birthdays(u, now)
  for (const b of all) if (b.gpuRatio !== undefined) out.push(`${w.gpuNow}, on ${b.name}: its GPU is ${percent(b.gpuRatio)} busy`)
  if (u.power?.battery) out.push(`${w.battery}: the mains are out`)
  out.push(`${w.streak}: ${plural(stars, w.streakOne)}, for ${plural(u.streakDays ?? 0, 'day')} without a break in the readings`)
  if (shower) out.push(`${w.shower}: the ${shower}`)
  for (const { body, years } of old.slice(0, 3)) out.push(`${w.birthday}: ${body.name} is ${plural(years, 'year')} old`)
  return out
}

/** What has just been seen, and why: a wonder lasts seconds, and the question about it comes later. Kept in memory only. */
export function chronicle(most = 30, keep = 6 * 36e5) {
  let before: Universe | undefined, seen: { at: number; /** In the words of each theme. */ text: Record<string, string> }[] = []
  const speakers = themes.filter((t) => t.sky)
  return {
    add(now: Universe, at = Date.now()) {
      const was = before
      before = now
      if (!was || !was.systems.length || was.generatedAt === now.generatedAt) return
      const old = new Map(was.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const))), by = new Map(now.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const))), told = beats(was, now)
      const tell = (w: SkyWords) => {
        const lines = news(was, now, w).map((e) => `${w[e.kind as keyof SkyWords] ?? e.kind}: ${e.text}`)
        for (const { bodyId, kind } of told) lines.push(kind === 'job' ? `${w.job}: a scheduled job of ${by.get(bodyId)!.name} has finished` : `${w.burst}: ${by.get(bodyId)!.name} suddenly used much more CPU`)
        for (const b of by.values()) {
          const o = old.get(b.id), from = o?.moons.length === 1 && o.moons[0].nodeId, to = b.moons.length === 1 && b.moons[0].nodeId
          if (from && to && from !== to) lines.push(`${w.moved}: ${b.name} moved from ${by.get(from)?.name ?? from} to ${by.get(to)?.name ?? to}`)
          if (o && o.status !== b.status && (b.status === 'down' || b.status === 'degraded')) lines.push(`${b.status === 'down' ? w.down : w.degraded}: ${b.name}${b.statusReason ? `, ${b.statusReason}` : ''}`)
        }
        return lines
      }
      const all = speakers.map((t) => ({ id: t.id, lines: tell(t.words ?? planetWords) }))
      seen = [...seen, ...all[0].lines.map((_, i) => ({ at, text: Object.fromEntries(all.map(({ id, lines }) => [id, lines[i]])) }))].filter((x) => at - x.at < keep).slice(-most)
    },
    /** Latest first. */
    lately: (now = Date.now(), voice?: string) => [...seen].reverse().map((x) => { const m = Math.round((now - x.at) / 6e4); return `${m < 1 ? 'just now' : m < 60 ? `${plural(m, 'minute')} ago` : `${plural(Math.round(m / 60), 'hour')} ago`}, ${x.text[themeOf(voice).id] ?? x.text[speakers[0].id]}` }),
  }
}
