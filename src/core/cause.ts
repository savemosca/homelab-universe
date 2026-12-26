import type { Body, Universe } from '../../shared/universe.ts'
import { needsAttention } from './format.ts'

/** A fault, and what is in trouble most likely because of it. */
export interface Fault { root: Body; because: Body[] }

/**
 * Groups what is in trouble by where it began: from each body to whatever in trouble it stands on, as far as that goes.
 * What a body only calls counts too, so this is a guess, and is told as one.
 */
export function faultsOf(universe: Universe): Fault[] {
  const bodies = new Map(universe.systems.flatMap((s) => s.bodies.map((b) => [b.id, b] as const)))
  const sick = [...bodies.values()].filter(needsAttention)
  if (!sick.length) return []
  const under = new Map<string, Set<string>>(sick.map((b) => [b.id, new Set<string>()]))
  const stands = (from: string, to?: string) => { const b = to ? bodies.get(to) : undefined; if (b && needsAttention(b) && to !== from) under.get(from)?.add(to!) }
  for (const l of universe.links) if (l.kind !== 'shares-storage' && !(l.kind === 'runs-on' && bodies.get(l.from)?.kind === 'app')) stands(l.from, l.to)
  // One copy on a bad node explains an app only if that copy is the bad one.
  for (const b of sick) for (const m of b.moons) if (m.status !== 'healthy') stands(b.id, m.nodeId)
  const reach = (id: string) => { const seen = new Set<string>(), todo = [id]; for (let at; (at = todo.pop()) !== undefined;) for (const next of under.get(at) ?? []) if (!seen.has(next)) { seen.add(next); todo.push(next) } return seen }
  const below = new Map(sick.map((b) => [b.id, reach(b.id)]))
  // In a circle none is first: the one most others stand on stands for it.
  const weight = (id: string) => sick.filter((b) => below.get(b.id)!.has(id)).length
  const first = (b: Body) => [...below.get(b.id)!, b.id].filter((id) => [...below.get(id)!].every((o) => below.get(o)!.has(id))).sort((x, y) => weight(y) - weight(x) || x.localeCompare(y))[0]
  const faults = new Map<string, Fault>()
  for (const b of sick) {
    const root = bodies.get(first(b))!, fault = faults.get(root.id) ?? { root, because: [] }
    faults.set(root.id, fault)
    if (root !== b) fault.because.push(b)
  }
  return [...faults.values()].sort((a, b) => b.because.length - a.because.length || Number(b.root.status === 'down') - Number(a.root.status === 'down') || a.root.name.localeCompare(b.root.name))
}
