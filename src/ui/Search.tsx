import { useMemo, useState } from 'react'
import { needsAttention, statusLabel } from '../../shared/rules/format.ts'
import { useStore } from '../core/store.ts'
import { Icon, Sheet, StatusDot } from './bits.tsx'

export function Search() {
  const bodies = useStore((s) => s.bodies)
  const systems = useStore((s) => s.universe!.systems)
  const { visit } = useStore.getState()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const results = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    const purpose = new Map(systems.map((s) => [s.id, s.name]))
    return [...bodies.values()].map((b) => {
      const names = [...new Set(b.moons.flatMap((m) => bodies.get(m.nodeId ?? '')?.name ?? []))]
      const place = b.perNode ? 'every node' : names.join(', ')
      const text = `${b.name} ${b.namespace ?? ''} ${b.kind} ${b.description ?? ''} ${b.url ?? ''} ${purpose.get(b.systemId)} ${place} ${statusLabel[b.status]} ${b.volumes.map((v) => v.source).join(' ')} ${b.facts.map((f) => f.value).join(' ')}`.toLowerCase()
      return { body: b, place: place ? `on ${place}` : purpose.get(b.systemId), hit: words.every((w) => text.includes(w)), rank: (words.length && b.name.toLowerCase().startsWith(words[0]) ? 0 : 2) + (needsAttention(b) ? 0 : 1) }
    }).filter((r) => r.hit).sort((a, b) => a.rank - b.rank || a.body.name.localeCompare(b.body.name)).slice(0, 60)
  }, [bodies, systems, query])
  const go = (i: number) => { const r = results[i]; if (r) visit(r.body.id) }
  return (
    <Sheet title="Find">
      <input
        type="search" value={query} placeholder="Name, node, share, address or status" aria-label="Search" role="combobox" aria-expanded aria-autocomplete="list" aria-controls="results" aria-activedescendant={results.length ? `result-${index}` : undefined}
        onChange={(e) => { setQuery(e.target.value); setIndex(0) }}
        onKeyDown={(e) => {
          const move = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
          if (move) {
            e.preventDefault()
            const next = Math.max(0, Math.min(results.length - 1, index + move))
            setIndex(next); document.getElementById(`result-${next}`)?.scrollIntoView({ block: 'nearest' })
          } else if (e.key === 'Enter') go(index)
        }}
      />
      <ul id="results" className="results" role="listbox" aria-label="Results">
        {results.map(({ body, place }, i) => (
          <li key={body.id} role="presentation"><button id={`result-${i}`} role="option" aria-selected={i === index} tabIndex={-1} data-on={i === index} onClick={() => go(i)} onPointerMove={() => setIndex(i)}><Icon body={body} /><span className="grow">{body.name}<small>{place}</small></span><StatusDot status={body.status} /><small>{statusLabel[body.status]}</small></button></li>
        ))}
        {!results.length && <li className="empty">{query.trim() === '42' ? 'That is the answer. What was the question?' : `Nothing matches “${query}”.`}</li>}
      </ul>
    </Sheet>
  )
}
