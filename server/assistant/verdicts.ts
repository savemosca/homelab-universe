/**
 * Comparisons and what may be said of them. A small model tells facts well and judges badly, so that the judging is done
 * here: every "worst", "safest" or "fullest" is worked out from the readings, and a sentence of the model that compares
 * is held against them before it is shown. What has no ground is replaced with what has, or left out.
 */
import type { Body, Universe } from '../../shared/universe.ts'
import { ago, bytes, cores, daysLeft, fullness, percent, plural } from '../../shared/rules/format.ts'
import { spareReserve, todosOf } from '../../shared/rules/todo.ts'

export type Language = 'it' | 'en'
/** `topic`: words that show what a sentence compares. `names`: who or what comes out first. Without `it` and `en`, it only allows a sentence. */
export interface Verdict { subject: string; topic: RegExp; names: string[]; it?: string; en?: string }

const count = (s: string, words: RegExp) => s.toLowerCase().match(words)?.length ?? 0
/** For other languages nothing is checked, as nothing could be replaced. */
export function languageOf(...texts: string[]): Language | undefined {
  for (const t of texts) {
    const it = count(t, /(?<!\p{L})(il|lo|la|i|gli|le|l|un|una|di|del|della|dei|che|chi|è|e|sono|cosa|come|qual|quale|quali|dove|quando|perché|perche|con|per|su|mi|ci|si|se|non|più|piu|ha|apri|mostra|mostrami|ciao)(?!\p{L})/gu)
    const en = count(t, /(?<!\p{L})(the|a|an|is|are|what|which|who|where|when|why|how|of|to|in|on|with|and|if|does|do|my|me|it|has|show|open|hello)(?!\p{L})/gu)
    if (it || en) return it >= en ? 'it' : 'en'
  }
}

const falle = (n: number) => (n === 1 ? '1 falla' : `${n} falle`), app = (n: number) => `${n} app`
const most = <T>(some: T[], by: (x: T) => number | undefined): T | undefined => some.filter((x) => (by(x) ?? 0) > 0).sort((x, y) => by(y)! - by(x)!)[0]

/** The apps with holes that matter: what the internet reaches first, then what attackers use, then the critical ones. */
export const weakApps = (all: Body[]) => all.filter((b) => b.risk && (b.risk.exploited || b.risk.critical))
  .sort((x, y) => Number(!!y.reach) - Number(!!x.reach) || y.risk!.exploited - x.risk!.exploited || y.risk!.critical - x.risk!.critical)
/** Safest first: an app with a hole that attackers use weighs more than any number of others. */
export function nodesBySafety(all: Body[]) {
  const weak = weakApps(all)
  return all.filter((b) => b.kind === 'node').map((node) => { const here = weak.filter((b) => b.moons.some((m) => m.nodeId === node.id)); return { node, here, used: here.filter((b) => b.risk!.exploited) } })
    .sort((x, y) => x.used.length - y.used.length || x.here.length - y.here.length)
}

const security = /fall[ae]|vulnerab|sicur|rischi|espost|attacc|perico|critic|cve|\bhol[ey]|secur|\bsafe|risk|expos|danger|attack|weak/i, memory = /memori|\bram\b|\bgb\b|\bmb\b|pesant|carico|caric[ah]|memory|heav|load/i, processor = /cpu|process|carico|caric[ah]|occupat|busy|load/i
const disk = /disc|disk|spazio|volum|share|datastore|riemp|pien|\bfull|space|fill/i, copies = /backup|copi[ae]|cop(?:y|ies)|vecchi|recent|old/i

export function verdictsOf(u: Universe): Verdict[] {
  const all = u.systems.flatMap((s) => s.bodies), out: Verdict[] = [], nodes = all.filter((b) => b.kind === 'node'), apps = all.filter((b) => b.kind === 'app' && b.moons.length > 0)
  const add = (subject: string, topic: RegExp, who: { name: string } | undefined, it: string, en: string) => { if (who) out.push({ subject, topic, names: [who.name], it: `${who.name} ${it}`, en: `${who.name} ${en}` }) }
  const worst = weakApps(all)[0], ranked = nodesBySafety(all), safe = ranked[0], unsafe = ranked.at(-1)
  if (worst) add('security', security, worst, `è l'app più a rischio: ${worst.reach ? 'è aperta a internet, con ' : ''}${falle(worst.risk!.exploited)} che gli attaccanti usano e ${worst.risk!.critical} critiche con una correzione.`,
    `is the app most at risk: ${worst.reach ? 'open to the internet, with ' : ''}${plural(worst.risk!.exploited, 'hole')} that attackers use and ${worst.risk!.critical} critical with a fix.`)
  if (ranked.length > 1 && unsafe!.here.length) {
    const it = (x: typeof safe) => `${app(x.here.length)} con falle, ${x.used.length ? `${x.used.length} delle quali con falle che gli attaccanti usano` : 'nessuna usata dagli attaccanti'}`, en = (x: typeof safe) => `${plural(x.here.length, 'app')} with holes, ${x.used.length ? `${x.used.length} of them with holes that attackers use` : 'none used by attackers'}`
    add('security', security, unsafe!.node, `è il nodo meno sicuro: ${it(unsafe!)}.`, `is the least safe node: ${en(unsafe!)}.`)
    add('security', security, safe.node, `è il nodo più sicuro: ${it(safe)}.`, `is the safest node: ${en(safe)}.`)
  }
  const full = most(nodes, (b) => b.memoryRatio), busy = most(nodes, (b) => b.cpuRatio), eater = most(apps, (b) => b.memoryBytes), worker = most(apps, (b) => b.cpuCores), waste = most(apps, spareReserve)
  add('memory', memory, full, `è il nodo con la memoria più piena: ${percent(full?.memoryRatio)}.`, `is the node with the fullest memory: ${percent(full?.memoryRatio)}.`)
  add('memory', memory, eater, `è l'app che usa più memoria: ${bytes(eater?.memoryBytes)}.`, `is the app that uses the most memory: ${bytes(eater?.memoryBytes)}.`)
  add('memory', /riserv|sprec|reserv|wast/i, waste, `è l'app che riserva più memoria senza usarla: ${bytes(waste && spareReserve(waste))}.`, `is the app that reserves the most memory without using it: ${bytes(waste && spareReserve(waste))}.`)
  add('cpu', processor, busy, `è il nodo con la CPU più occupata: ${percent(busy?.cpuRatio)}.`, `is the node with the busiest CPU: ${percent(busy?.cpuRatio)}.`)
  add('cpu', processor, worker, `è l'app che usa più CPU: ${cores(worker?.cpuCores)}.`, `is the app that uses the most CPU: ${cores(worker?.cpuCores)}.`)
  const vol = all.flatMap((b) => b.volumes.map((v) => ({ v, share: v.source?.match(/^\/\/([^/.]+)/)?.[1] }))), next = vol.filter(({ v }) => v.fullInDays !== undefined).sort((x, y) => x.v.fullInDays! - y.v.fullInDays!)[0], fullest = most(vol, ({ v }) => (v.usedBytes === undefined ? 0 : fullness(v)))
  const called = (x: typeof next) => x.share ?? x.v.name
  if (next) out.push({ subject: 'disks', topic: disk, names: [called(next)], it: `Il primo a riempirsi è ${called(next)}, tra circa ${next.v.fullInDays} giorni.`, en: `The first to fill up is ${called(next)}, in about ${plural(next.v.fullInDays!, 'day')}.` })
  if (fullest) out.push({ subject: 'disks', topic: disk, names: [called(fullest)], it: `Il più pieno è ${called(fullest)}: ${percent(fullness(fullest.v))}.`, en: `The fullest is ${called(fullest)}: ${percent(fullness(fullest.v))}.` })
  const old = all.filter((b) => b.backup?.at && b.status !== 'dormant').sort((x, y) => x.backup!.at!.localeCompare(y.backup!.at!))[0]
  if (old) { const days = Math.floor((Date.parse(u.generatedAt) - Date.parse(old.backup!.at!)) / 864e5); add('backups', copies, old, `ha il backup più vecchio: ${days === 1 ? '1 giorno' : `${days} giorni`} fa.`, `has the oldest backup: ${ago(old.backup!.at)}.`) }
  const shaky = most(apps, (b) => b.restarts)
  add('restarts', /riavvi|restart|instab|unstab|crash/i, shaky, `è l'app con più riavvii: ${shaky?.restarts}.`, `is the app with the most restarts: ${shaky?.restarts}.`)
  const ends = all.filter((b) => b.certificateUntil).sort((x, y) => x.certificateUntil!.localeCompare(y.certificateUntil!))[0]
  if (ends) add('certificates', /certific|scad|expir|ends/i, ends, `ha il certificato che scade prima: tra ${daysLeft(ends)} giorni.`, `has the certificate that ends first: in ${plural(daysLeft(ends)!, 'day')}.`)
  // What is urgent is told in the words of the list, which are the model's to translate.
  for (const t of todosOf(u).slice(0, 2)) out.push({ subject: 'todo', topic: /urgen|prim[ao]|priorit|importan|first|subito|prior/i, names: t.ids.flatMap((id) => all.find((b) => b.id === id)?.name ?? []) })
  return out
}

/** Phrases with the same words that compare nothing. */
const harmless = /\bnon\s+(?:\S+\s+){1,3}più\b|\bnon più\b|\bpiù (?:di|o meno|volte|tardi|avanti)\b|\b(?:in|di|per lo|mai|sempre) più\b|\bmaggior parte\b|\b(?:at|for the) (?:most|best|least)\b|\bmost (?:of|likely)\b|\bbest to\b|\bthe only thing\b|\bpiù (?:recente|vicin\w+)\b|\bmost recent\b/giu
const compares: Record<Language, RegExp> = {
  it: /(?<!\p{L})(?:(?:(?:il|lo|la|i|gli|le|del|dello|della|dei|degli|delle|al|allo|alla|ai|agli|alle|nel|nella|un|una)\s+(?:\p{L}+\s+)?|(?:l|un|dell|all|nell)['’](?:\p{L}+\s+)?)(?:più|meno)|peggior\p{L}*|miglior[ei]|maggior[ei]?|massim[oaei]|unic[oaie]|pessim\p{L}*)(?!\p{L})/iu,
  en: /(?<!\p{L})(?:worst|best|safest|riskiest|fullest|largest|biggest|highest|lowest|smallest|heaviest|busiest|oldest|weakest|strongest|most|least|only (?:one|node|app|machine|planet)|(?:more|less) \p{L}+ than)(?!\p{L})/iu,
}
/** "The more it works, the faster it turns" tells how a sign works, and ranks nothing. */
const explains = /(?<!\p{L})(?:più|meno)(?!\p{L})[^.]*,\s*(?:e\s+)?(?:più|meno)(?!\p{L})/iu
export const judges = (sentence: string, language: Language) => { const s = sentence.replace(harmless, ' '); return compares[language].test(s) && !(language === 'it' && explains.test(s) && !/(?<!\p{L})(?:il|la|i|le)\s+più/iu.test(s)) }
const has = (text: string, name: string) => new RegExp(`(?<![\\p{L}\\p{N}-])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}]|-[\\p{L}\\p{N}])`, 'iu').test(text)

const figures = (s: string) => (s.match(/CVE-\d{4}-\d+|\d+(?:[.,]\d+)*/gi) ?? []).map((x) => (/^cve/i.test(x) ? x.toUpperCase() : x.replace(',', '.')))
/** A whole sentence, or a line. The dot of "1. First" or of "1.7 GB" ends nothing. */
const ends = /(?<!^\s*\d{1,2})[.!?](?=\s)[^\S\n]*|\n/mu

/**
 * Lets an answer through sentence by sentence. `facts`: everything that the model was told. Numbers that are not in it
 * are not removed, as they may have been counted rightly, but are reported in `unsure`.
 */
export function guard(verdicts: Verdict[], language: Language | undefined, facts: string) {
  const known = new Set(figures(facts)), told = new Set<Verdict>(), unsure = new Set<string>()
  let held = '', left = '', shown = false
  function look(unit: string): string {
    if (!language || unit.includes('`') || !unit.trim()) return unit
    for (const n of figures(unit)) {
      const list = (unit.match(/,/g)?.length ?? 0) + 1, rest = Number(n)
      // Small ones are counted on the page, and "and 51 more" is what is left of a list.
      if (known.has(n) || rest <= 12 || (list > 2 && [0, 1, 2].some((k) => known.has(String(rest + list - k))))) continue
      unsure.add(n)
    }
    if (!judges(unit, language)) return unit
    const [, mark, space] = unit.match(/^(\s*(?:[-*•]\s+|\d{1,2}[.)]\s+)?)[^]*?(\s*)$/)!
    const fits = verdicts.filter((v) => v.topic.test(unit) && v.names.some((n) => has(unit, n)))
    if (fits.some((v) => !v[language])) return unit
    if (fits.length) {
      const fresh = fits.filter((v) => !told.has(v)).slice(0, 2)
      fresh.forEach((v) => told.add(v))
      return fresh.length ? `${mark}${fresh.map((v) => v[language]).join(' ')}${space}` : ''
    }
    // "When it is red, the last copy ..." tells what a sign means. Cut in two it would say nothing.
    if (/^\s*(?:[-*•]\s+)?(?:quando|se|when|if)(?!\p{L})/iu.test(unit) && !verdicts.some((v) => v.names.some((n) => has(unit, n)))) return unit
    // Only the part that compares goes, if what comes before it stands by itself.
    const [head, ...more] = unit.trimEnd().split(/(?<=[,;:])\s+|\s+[—–]\s+/), end = unit.trimEnd().match(/[.!?]$/)?.[0] ?? '.'
    const good = more.filter((p) => !judges(p, language))
    if (!judges(head, language) && more.length) return `${[head, ...good].join(' ').replace(/[,;:.!?]+$/, '')}${end}${space}`
    left ||= unit
    return ''
  }
  return {
    unsure,
    pass(piece: string, end = false): string {
      held += piece
      let out = ''
      for (;;) {
        const m = held.match(ends)
        if (!m) break
        const at = m.index! + m[0].length
        // The spaces after a dot may still be coming.
        if (m[0] !== '\n' && at === held.length && !end) break
        out += look(held.slice(0, at)); held = held.slice(at)
      }
      if (end) { out += look(held); held = '' }
      if (out.trim()) shown = true
      // Everything it said was a judgement without ground: then the right ones, or its own words for what they are worth.
      if (end && !shown && left && language) { const same = verdicts.filter((v) => v[language] && v.topic.test(left)); out = same.length ? same.map((v) => `- ${v[language]}`).join('\n') : left; if (!same.length) unsure.add('') }
      return out
    },
  }
}
