import type { Body, Link, SourceState, Universe } from '../shared/universe.ts'
import { settingsOf, type Config } from './config.ts'
import { demo } from './demo.ts'
import { inventory } from './inventory.ts'
import { openbao, readSecrets } from './openbao.ts'
import { Catalogue } from './catalogue.ts'
import { Icons } from './icons.ts'
import { sources as shipped } from './sources/index.ts'
import { firstSystem, MACHINES, type Change, type Draft, type Lab, type Source } from './sources/source.ts'
import { wordsOf } from './trouble.ts'

/** Shared, so that a new config does not fetch the lists again. */
export const catalogue = new Catalogue()

/** The map waits this long for a slow source, then shows its last good reading. The reading itself goes on. */
const PATIENCE = 30_000, GIVE_UP = 120_000

/** API errors carry whole response bodies: log the status code, not the message. */
function describe(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code
  return code !== undefined ? `code ${String(code)}` : error instanceof Error ? error.message : 'unknown error'
}

/** Keeps one source at its own pace, and its last good reading for when it fails. */
export function keeper({ id, name, open }: Source, settings: unknown, lab: Lab) {
  const reader = open(settings, lab)
  let good: { at: number; change: Change } | undefined, tried = -Infinity, error: string | undefined, pending: Promise<void> | undefined
  const read = () => (pending ??= (async () => {
    tried = Date.now()
    try { good = { at: Date.now(), change: await reader.read(AbortSignal.timeout(GIVE_UP)) }; error = undefined }
    catch (e) {
      error = wordsOf(e, 'The reading failed')
      console.warn(`${name}: ${describe(e)}`)
      if (reader.forget) good = undefined
    }
  })().finally(() => { pending = undefined }))
  return {
    async refresh() {
      // One that was waited for already is not waited for again.
      if (pending || Date.now() - tried < (reader.every ?? 0)) return
      let timer: NodeJS.Timeout | undefined
      await Promise.race([read(), new Promise<void>((go) => { timer = setTimeout(go, PATIENCE) })])
      clearTimeout(timer)
    },
    write(draft: Draft): SourceState {
      let remark: string | undefined
      // One source that trips must not take the others with it.
      try { remark = good?.change(draft) || undefined } catch (e) { console.warn(`${name}: ${describe(e)}`); return { id, name, ok: false, message: 'What it sent was not understood.' } }
      const late = !error && pending ? 'It is taking long to answer' : error
      if (!late) return { id, name, ok: true, message: remark }
      const age = good ? `Showing data from ${Math.floor((Date.now() - good.at) / 1000)} seconds ago.` : 'No successful reading yet.'
      return { id, name, ok: false, message: `${late.replace(/^./, (c) => c.toUpperCase()).replace(/\.$/, '')}. ${age}` }
    },
  }
}

const palette = ['#e9ab67', '#73d9a2', '#f084a4', '#b795ff', '#ffd75e', '#5fd3e0', '#ff8a66', '#a5d64c']
/** Where the config names no systems, the namespaces and Compose projects do: the largest have a colour of their own. */
export function grouped(bodies: Body[]): Universe['systems'] {
  const by = [...Map.groupBy(bodies.filter((b) => b.kind === 'app' && b.namespace), (b) => b.namespace!)].sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b)), own = by.slice(0, by.length > palette.length ? palette.length - 1 : palette.length)
  // In the order of their names, so that a new app does not change every colour.
  const large = own.sort(([a], [b]) => a.localeCompare(b)).map(([name, list], i) => ({ id: name, name: name.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase()), tagline: '', color: palette[i], bodies: list }))
  const taken = new Set(large.flatMap((s) => s.bodies)), rest = bodies.filter((b) => !taken.has(b)), apps = rest.filter((b) => b.kind === 'app'), machines = rest.filter((b) => b.kind !== 'app')
  const systems = [{ id: MACHINES, name: 'Machines and networks', tagline: '', color: '#7db8ff', bodies: machines }, ...large, { id: '_apps', name: 'Other apps', tagline: '', color: '#9fb0c3', bodies: apps }].filter((s) => s.bodies.length)
  for (const s of systems) for (const b of s.bodies) b.systemId = s.id
  return systems
}

/** Two sources may say the same thing. The last one to say it, the config, chooses the words. */
const once = (links: Link[]) => [...new Map(links.map((l) => [l.kind === 'runs-on' ? `${l.from} ${l.to}` : `${l.from} ${l.to} ${l.kind} ${l.label}`, l])).values()]

/** A map that sources write on in turn. */
function drafting(first: Body[]) {
  const all = new Map<string, Body>(), links: Link[] = [], twice: string[] = []
  const draft: Draft = {
    bodies: [], whole: {}, runs: new Map(),
    add(bodies) {
      for (const b of bodies) {
        if (all.has(b.id)) { twice.push(b.id); continue }
        // A copy: later sources and the icons write on it, and the reading behind it is used again.
        const own = { ...b, facts: [...b.facts], volumes: [...b.volumes] }
        all.set(b.id, own)
        draft.bodies.push(own)
      }
    },
    link(more) { links.push(...more) },
    find: (id) => all.get(id),
  }
  draft.add(first)
  return { draft, links, /** IDs that were taken, since the last call. */ taken: () => twice.splice(0) }
}

export function snapshots(config?: Config, known: Source[] = shipped) {
  const used = config ? known.flatMap((source) => { const settings = settingsOf(config, source); return settings === undefined ? [] : [{ source, settings }] }) : []
  const icons = new Icons([...config?.iconHosts ?? [], ...config?.iconBase ? [new URL(config.iconBase).hostname] : [], ...used.flatMap(({ source }) => source.iconHosts ?? [])], catalogue, config?.remoteIcons)
  const vault = config?.openbao && openbao(config.openbao)
  const claimed = new Map(config?.systems.flatMap((s) => s.namespaces.map((n) => [n, s.id] as const)))
  const lab: Lab | undefined = config && { config, catalogue, secrets: readSecrets(vault), renew: () => void vault?.renew(), place: (namespace) => claimed.get(namespace ?? '') ?? firstSystem(config) }
  const keepers = used.map(({ source, settings }) => keeper(source, settings, lab!))
  let pending: Promise<Universe> | undefined
  let current: Universe
  let timer: NodeJS.Timeout | undefined
  let stopped = false

  async function build(): Promise<Universe> {
    if (!config) return demo()
    const [first] = await Promise.all([inventory(config), ...keepers.map((k) => k.refresh())])
    const { draft, links, taken } = drafting(first), states: SourceState[] = []
    const written: SourceState | undefined = first.length || config.links.length ? { id: 'inventory', name: 'Inventory', ok: true } : undefined
    if (written) states.push(written)
    for (const k of keepers) {
      const state = k.write(draft), twice = taken()
      if (twice.length) Object.assign(state, { ok: false, message: [state.message, `Left out, because the ID is taken: ${twice.slice(0, 3).join(', ')}${twice.length > 3 ? ` and ${twice.length - 3} more` : ''}.`].filter(Boolean).join(' ') })
      states.push(state)
    }
    const { bodies, find, whole } = draft
    // What the config says about two bodies wins over what was found.
    const said = new Set(config.links.map((l) => `${l.from} ${l.to}`)), exists = (l: Link) => !!find(l.from) && !!find(l.to)
    // While a source is away its bodies may be missing, and nobody has to correct the config for that.
    const wrong = states.every((s) => s.ok) ? config.links.filter((l) => !exists(l)).map((l) => (find(l.from) ? l.to : l.from)) : []
    if (written && wrong.length) written.message = `Links to what is not on the map: ${[...new Set(wrong)].slice(0, 3).join(', ')}.`
    const systems = config.systems.length ? config.systems.map(({ id, name, tagline, color }) => ({ id, name, tagline, color, bodies: bodies.filter((b) => b.systemId === id) })).filter((s) => s.bodies.length) : grouped(bodies)
    icons.publish(bodies)
    return {
      schemaVersion: 1, title: config.title, generatedAt: new Date().toISOString(), mode: 'live', systems, sources: states,
      links: once([...links.filter((l) => !(l.found && said.has(`${l.from} ${l.to}`))), ...config.links]).filter(exists),
      ...config.assistant && { assistant: { deep: !!config.assistant.deepModel, listen: !!config.assistant.speech?.listen, speak: !!config.assistant.speech?.speak } }, ...whole,
    }
  }

  function refresh() {
    pending ??= build().then((value) => (current = value)).finally(() => { pending = undefined })
    return pending
  }

  return {
    icons, refresh, get current() { return current },
    async start(publish: (value: Universe) => void) {
      await refresh()
      if (stopped) return
      timer = setInterval(() => {
        if (!pending) void refresh().then((value) => { if (!stopped) publish(value) }).catch(console.error)
      }, (config?.refreshSeconds ?? 15) * 1000)
    },
    async stop() {
      stopped = true
      clearInterval(timer)
      await pending
    },
  }
}
