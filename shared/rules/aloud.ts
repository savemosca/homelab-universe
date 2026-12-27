/** Turns an answer on its way into sentences to read out: without marks, and without blocks of code, which nobody wants to hear. */
export function aloud(most = 600) {
  let rest = '', code = false
  const plain = (line: string) => line.replace(/^\s*(?:#+|[-*•])\s+/, '').replace(/\*\*|`/g, '')
    // A dash is a pause, and a hyphen inside a name is nothing that is heard.
    .replace(/\s+[—–-]\s+/g, ', ').replace(/(?<=\p{L})-(?=\p{L})/gu, ' ').replace(/\s+/g, ' ').trim()
  return (piece: string, end = false): string[] => {
    rest += piece
    const out: string[] = []
    let from = 0
    const take = (sentence: string) => {
      // A fence may stand anywhere, and may close on the line that opened it.
      const heard = sentence.split('```').filter((_, i) => { if (i) code = !code; return !code }).join(' '), text = plain(heard)
      if (/[\p{L}\p{N}]/u.test(text)) out.push(...text.match(new RegExp(`.{1,${most}}(?:\\s|$)|.{${most}}`, 'g'))!.map((t) => t.trim()))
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
