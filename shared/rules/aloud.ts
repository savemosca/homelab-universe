/** Turns an answer on its way into sentences to read out: without marks, and without blocks of code, which nobody wants to hear. */
export function aloud(most = 600) {
  let rest = '', code = false
  const plain = (line: string) => line.replace(/^\s*(?:#+|[-*•])\s+/, '').replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim()
  return (piece: string, end = false): string[] => {
    rest += piece
    const out: string[] = []
    let from = 0
    const take = (sentence: string) => {
      if (/^\s*```/.test(sentence)) { code = !code; return }
      const text = plain(sentence)
      if (!code && /[\p{L}\p{N}]/u.test(text)) out.push(...text.match(new RegExp(`.{1,${most}}(?:\\s|$)|.{${most}}`, 'g'))!.map((t) => t.trim()))
    }
    for (const m of rest.matchAll(/\n+|[.!?…][*`"'”»)]*\s+/g)) {
      const until = m.index + m[0].length, sentence = rest.slice(from, until)
      // The number of a list item is no sentence.
      if (!m[0].includes('\n') && /^\s*\d+\.\s+$/.test(sentence)) continue
      take(sentence)
      from = until
    }
    rest = rest.slice(from)
    if (end) { take(rest); rest = '' }
    return out
  }
}
