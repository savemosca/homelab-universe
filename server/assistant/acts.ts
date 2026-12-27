import type { Act } from '../../shared/ask.ts'
import type { Body, Universe } from '../../shared/universe.ts'
import { lenses } from '../../shared/rules/lens.ts'
import { toursOf } from '../../shared/rules/tour.ts'
import { named } from './names.ts'
import { themes } from '../themes.ts'

/** Words that ask for something to be done. Without one of them an answer cannot move the map, whatever the model writes. */
const asks = /\b(apr[ei]\w*|mostr\w+|fa(mmi|cci|i)|va[id]\w*|port[ai]\w*|selezion\w+|inquadr\w+|zoom\w*|evidenzi\w*|illumin\w+|simul\w+|torn\w+|chiud\w+|esc[io]|ferm\w+|interromp\w+|termin\w+|annull\w+|color\w+|avvi\w*|mett\w+|togli\w*|attiv\w+|disattiv\w+|accend\w+|spegn\w+|cambi\w*|pass[ai]\w*|impost\w+|us[ai]|tour|giro|vista|puoi|voglio|vorrei|open|show|go|take me|select|focus|bring|highlight|light up|simulate|simulation|back|close|leave|end|stop|cancel|colou?r|start|play|put|turn|switch|change|set|use|can you|i want|overview)\b/i
export const wantsAct = (question: string) => asks.test(question)

/** By its name or its ID. */
const themeNamed = (what: string) => themes.find((t) => t.id === what || (!!what && t.name.toLowerCase().includes(what)))
const tours = toursOf([]), plainNames = (some: { id: string }[]) => some.map((x) => x.id).join(', ')
export const actRules = `You can handle the map for the reader, only when asked to. Then, and only then, the answer begins with a line like these, alone. One is almost always enough:
>>open NAME (go to a machine, an app or a device)
>>light NAME, NAME (light up some of them)
>>simulate NAME (show what happens without it)
>>overview (back to the whole map)
>>end (leave a simulation, a tour or the past)
>>colour WAY (one of: ${lenses.map((l) => `${l.id} = ${l.text}`).join('; ')})
>>tour WHICH (one of: ${plainNames(tours)}; or the name of a group)
>>past HOURS (the map as it was so many hours ago, as a number; a bar along the bottom then leads back to the present)
>>theme WHICH (one of: ${themes.map((t) => t.name).join(', ')})
>>crt on, >>crt off, >>music on, >>music off, >>legend
NAME is written exactly as in the facts: choose what fits the description. These lines come before all else, never later in the answer, and the reader does not see them: do not mention or explain them. After them say in one or two sentences what is to be seen. Without the line nothing happens, so never say that you did something and leave it out.
The homelab itself you cannot touch: asked to stop, start, restart, update, change or delete something for real, say so, and offer the simulation if it helps.`

const everything = (u: Universe) => u.systems.flatMap((s) => s.bodies), clean = (s: string) => s.trim().replace(/^["'`*]+|["'`*.]+$/g, '').toLowerCase()
function find(u: Universe, name: string): Body | undefined {
  const all = everything(u), plain = clean(name)
  if (!plain) return
  return all.find((b) => b.name.toLowerCase() === plain) ?? all.find((b) => b.id.toLowerCase() === plain) ?? named(all, name)[0]
}
/** One line of a model, if it is an order that the map knows. */
export function actOf(u: Universe, line: string): Act | undefined {
  const [, word, rest = ''] = line.match(/^\s*>>\s*([a-z]+)\b:?\s*(.*)$/i) ?? []
  const kind = word?.toLowerCase().replace('color', 'colour'), what = clean(rest)
  if (kind === 'overview' || kind === 'end' || kind === 'legend') return { kind }
  if (kind === 'open' || kind === 'simulate') { const body = find(u, rest); return body && { kind, id: body.id } }
  if (kind === 'light') { const ids = [...new Set(rest.split(',').flatMap((n) => find(u, n)?.id ?? []))].slice(0, 60); return ids.length ? { kind, ids } : undefined }
  if (kind === 'crt' || kind === 'music') return /^(on|off)$/.test(what) ? { kind, on: what === 'on' } : undefined
  if (kind === 'past') { const hours = parseFloat(what); return hours > 0 ? { kind, hours: Math.min(hours, 24 * 366) } : undefined }
  if (kind === 'colour') return lenses.some((l) => l.id === what) ? { kind, to: what } : undefined
  if (kind === 'theme') { const to = themeNamed(what); return to && { kind, to: to.id } }
  if (kind === 'tour') {
    const group = u.systems.find((s) => s.name.toLowerCase() === what || s.id === what)
    return tours.some((t) => t.id === what) ? { kind, to: what } : group && { kind, to: `purpose:${group.id}` }
  }
}
const order = /^\s*(?:(apri|aprimi|mostrami|mostra|vai|portami|seleziona|inquadra|open|show|show me|go to|take me to|select|focus on)|(simula|simulate))\s/i
/** "Open Jellyfin" needs no model: an order, one name, and nothing that matters besides. */
export function plainAct(u: Universe, question: string): Act | undefined {
  const [, , sim] = question.match(order) ?? [], found = order.test(question) ? named(everything(u), question) : []
  if (found.length !== 1) return
  const known = `${found[0].name} ${found[0].id}`.toLowerCase()
  const left = question.replace(order, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w && !known.includes(w) && !/^(me|to|on|the|map|app|node|planet|a|al|alla|allo|su|sul|sulla|in|il|lo|la|l|di|del|dello|della|stop|of|mappa|pianeta|nodo|server|per|favore|please)$/.test(w))
  return left.length ? undefined : { kind: sim ? 'simulate' : 'open', id: found[0].id }
}
const settings: Act['kind'][] = ['end', 'theme', 'crt', 'music', 'colour']
/** Of several orders: the settings first, as some of them clear the view, and then one view, the last that was asked for. */
export const inOrder = (acts: Act[]) => [...acts.filter((a) => settings.includes(a.kind)), ...acts.filter((a) => !settings.includes(a.kind)).slice(-1)]
/** What is said when the act is all there is to say. */
export function done(u: Universe, act: Act, question: string) {
  const it = /\b(apri|mostra|vai|porta|seleziona|inquadra|fammi|simula|torna|chiudi|metti|togli|avvia|accendi|spegni|cambia|colora|evidenzia|illumina|fai|puoi|il|lo|di|del|con|che)\w*\b/i.test(question)
  const name = 'id' in act ? everything(u).find((b) => b.id === act.id)?.name : ''
  return act.kind === 'open' ? (it ? `Ecco ${name}.` : `Here is ${name}.`) : act.kind === 'simulate' ? (it ? `Ecco cosa succede senza ${name}.` : `This is what happens without ${name}.`) : it ? 'Fatto.' : 'Done.'
}
/** Lets a text through as it comes, except for lines that are orders. */
export function sieve(order: (line: string) => void) {
  let held = '', fresh = true
  return (piece: string, end = false): string => {
    held += piece
    let out = ''
    while (held) {
      const at = held.indexOf('\n')
      if (fresh && /^\s*(>|$)/.test(at < 0 ? held : held.slice(0, at)) && (at < 0 || /^\s*>/.test(held))) {
        if (at < 0 && !end) return out
        if (/^\s*>>/.test(held)) order(at < 0 ? held : held.slice(0, at)); else out += at < 0 ? held : held.slice(0, at + 1)
        held = at < 0 ? '' : held.slice(at + 1)
        continue
      }
      out += at < 0 ? held : held.slice(0, at + 1)
      fresh = at >= 0
      held = at < 0 ? '' : held.slice(at + 1)
    }
    return out
  }
}
