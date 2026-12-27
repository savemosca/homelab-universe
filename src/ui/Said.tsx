import { Fragment, memo, useMemo, type ReactNode } from 'react'
import type { Body } from '../../shared/universe.ts'
import type { Finder } from '../../shared/rules/names.ts'
import { useStore } from '../core/store.ts'

const Name = ({ body, children }: { body: Body; children: ReactNode }) => <button className="named" onClick={() => useStore.getState().visit(body.id)} title={`Show ${body.name}`}>{children}</button>

/** The text of a model is never taken as HTML: this knows a few marks, and all else stays as written. */
function line(text: string, find: Finder): ReactNode[] {
  return text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/).map((part, i) => {
    if (i % 2 && part[0] === '`') { const inner = part.slice(1, -1), body = find.by.get(inner); return body ? <Name key={i} body={body}>{inner}</Name> : <code key={i}>{inner}</code> }
    if (i % 2) return <b key={i}>{line(part.slice(2, -2), find)}</b>
    return <Fragment key={i}>{find.test ? part.split(find.test).map((p, j) => (j % 2 ? <Name key={j} body={find.by.get(p)!}>{p}</Name> : p)) : part}</Fragment>
  })
}

export const Said = memo(function Said({ text, find }: { text: string; find: Finder }) {
  const blocks = useMemo(() => {
    const out: { kind: 'p' | 'ul' | 'ol' | 'pre'; lines: string[] }[] = []
    let code = false, gap = true
    for (const raw of text.split('\n')) {
      if (/^\s*```/.test(raw)) { code = !code; if (code) out.push({ kind: 'pre', lines: [] }); gap = true; continue }
      if (code) { out.at(-1)!.lines.push(raw); continue }
      const item = raw.match(/^\s*(?:([-*•])|\d+[.)])\s+(.*)/), kind = item ? (item[1] ? 'ul' : 'ol') : 'p', l = item ? item[2] : raw.replace(/^#+\s*/, '').trim()
      if (!l) { gap = true; continue }
      // Lists go on over an empty line; paragraphs do not.
      if (out.at(-1)?.kind === kind && (kind !== 'p' || !gap)) out.at(-1)!.lines.push(l)
      else out.push({ kind, lines: [l] })
      gap = false
    }
    return out
  }, [text])
  return blocks.map(({ kind, lines }, i) => {
    if (kind === 'pre') return <pre key={i}><code>{lines.join('\n')}</code></pre>
    if (kind === 'p') return <p key={i}>{line(lines.join(' '), find)}</p>
    const List = kind
    return <List key={i}>{lines.map((l, j) => <li key={j}>{line(l, find)}</li>)}</List>
  })
})
