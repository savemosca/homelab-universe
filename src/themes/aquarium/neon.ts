import type { Solid } from './solid.ts'
import * as THREE from 'three'

/** Letters as a glass-blower bends them: strokes on a grid of 2 by 4, from the lower left. */
export const GLYPHS: Record<string, string> = {
  A: '00 03 14 23 20|02 22', B: '00 04 14 23 12 02|12 21 10 00', C: '23 14 03 01 10 21', D: '00 04 14 23 21 10 00', E: '24 04 00 20|02 12', F: '24 04 00|02 12',
  G: '23 14 03 01 10 21 22 12', H: '00 04|20 24|02 22', I: '10 14', J: '24 21 10 01', K: '00 04|24 02 20', L: '04 00 20', M: '00 04 12 24 20', N: '00 04 20 24',
  O: '01 03 14 23 21 10 01', P: '00 04 14 23 12 02', Q: '01 03 14 23 21 10 01|11 20', R: '00 04 14 23 12 02|12 20', S: '23 14 03 21 10 01', T: '04 24|14 10', U: '04 01 10 21 24',
  V: '04 10 24', W: '04 00 12 20 24', X: '00 24|04 20', Y: '04 12 24|12 10', Z: '04 24 00 20', 0: '01 03 14 23 21 10 01', 1: '03 14 10', 2: '03 14 23 00 20', 3: '04 24 12 21 10 01',
  4: '10 14 01 21', 5: '24 04 02 12 21 10 01', 6: '23 14 03 01 10 21 12 02', 7: '04 24 10', 8: '12 03 14 23 01 10 21 12', 9: '01 10 21 23 14 03 12 22',
}
/** Side by side or one under the other: how far from one letter to the next, and how large each is. */
export const WIDE = 1.02, TALL = 1.24, LETTER = { w: 0.62, h: 0.94 }

/** What fits on a sign: the first word that says something, in letters that can be bent. */
export const wordOf = (name: string) => wordsIn(name)[0]
/** All words of a name that could be on its sign, the best one first. */
function wordsIn(name: string, most = 9): string[] {
  const words = name.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean), good = words.filter((w) => w.length > 2 && w !== 'THE' && w !== 'AND')
  return (good.length ? good : words.slice(0, 1)).map((w) => w.slice(0, most))
}
/** A word for each name. Names that begin alike, as Media Server and Media Tools, are told apart by a word that only one of them has. */
export function wordsOf(names: string[]): (string | undefined)[] {
  const all = names.map((n) => wordsIn(n)), has = (word: string) => all.filter((words) => words.includes(word)).length
  return all.map((words) => (all.filter(([first]) => first === words[0]).length > 1 ? words.find((w) => has(w) === 1) : undefined) ?? words[0])
}

export interface Sign { text: string; color: string; x: number; /** Of the middle. */ y: number; z: number; /** Of a letter. */ size: number; upright: boolean }
export const extent = (n: number, size: number, upright: boolean) => (upright ? { w: 1.15 * size, h: (n * TALL + 0.3) * size } : { w: (n * WIDE + 0.3) * size, h: 1.5 * size })

/** One sign: a dark board, `back`, and in `glow` its letters with a tube of another colour around them. */
export function hang({ text, color, x, y, z, size, upright }: Sign, back: Solid, glow: Solid, frame: string) {
  const { w, h } = extent(text.length, size, upright), wire = 0.125 * size
  const bar = (a: [number, number], b: [number, number], thick: number, hex: string, front: number) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy)
    glow.add(new THREE.BoxGeometry(long + thick * 0.8, thick, thick).rotateZ(Math.atan2(dy, dx)).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z + front), [hex, 0])
  }
  back.add(new THREE.BoxGeometry(w + 0.16 * size, h + 0.16 * size, 0.16 * size).translate(x, y, z), ['#0c1f27', 0])
  const l = x - w / 2, r = x + w / 2, d = y - h / 2, u = y + h / 2
  for (const [a, b] of [[[l, d], [r, d]], [[l, u], [r, u]], [[l, d], [l, u]], [[r, d], [r, u]]] as [[number, number], [number, number]][]) bar(a, b, wire * 0.6, frame, 0.11 * size)
  // A blade has a cap in steps, with a tube over it, as the towers have theirs.
  if (upright) for (const [k, wide, high] of [[0, 0.78, 0.2], [1, 0.5, 0.2], [2, 0.24, 0.5]]) back.add(new THREE.BoxGeometry(w * wide, high * size, 0.14 * size).translate(x, u + (0.18 + k * 0.2 + (k === 2 ? 0.15 : 0)) * size, z), ['#16323b', 0])
  if (upright) { const t = u + 1.05 * size; bar([x - w * 0.12, u + 0.5 * size], [x - w * 0.12, t], wire * 0.6, frame, 0.11 * size); bar([x + w * 0.12, u + 0.5 * size], [x + w * 0.12, t], wire * 0.6, frame, 0.11 * size); bar([x - w * 0.12, t], [x + w * 0.12, t], wire * 0.6, frame, 0.11 * size) }
  // One that lies on a ledge stands on two feet, and has a line of light under it that runs out to both sides.
  else for (const q of [0, 1]) bar([l - (0.5 - q * 0.25) * size, d - (0.14 + q * 0.15) * size], [r + (0.5 - q * 0.25) * size, d - (0.14 + q * 0.15) * size], wire * 0.5, frame, 0.05 * size)
  ;[...text].forEach((letter, i) => {
    const k = i - (text.length - 1) / 2, cx = x + (upright ? 0 : k * WIDE * size), cy = y - (upright ? k * TALL * size : 0)
    const at = (p: string): [number, number] => [cx + (Number(p[0]) / 2 - 0.5) * LETTER.w * size, cy + (Number(p[1]) / 4 - 0.5) * LETTER.h * size]
    for (const line of (GLYPHS[letter] ?? '').split('|')) { const points = line.split(' ').filter(Boolean).map(at); for (let n = 1; n < points.length; n++) bar(points[n - 1], points[n], wire, color, 0.15 * size) }
  })
}

/** What a tube can draw besides letters, in lines about two across. A second colour begins at `1`. */
const PICTURES: { color: string; other: string; lines: (1 | [number, number][])[] }[] = (() => {
  const arc = (x: number, y: number, r: number, from = 0, to = 2, n = 10, flat = 1): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const a = (from + ((to - from) * i) / n) * Math.PI; return [x + Math.cos(a) * r, y + Math.sin(a) * r * flat] })
  return [
    // The sun as it rises out of the sea.
    { color: '#ffb84a', other: '#6fe8ff', lines: [arc(0, -0.35, 0.62, 0, 1, 8), ...[0.1, 0.3, 0.5, 0.7, 0.9].map((a): [number, number][] => [[Math.cos(a * Math.PI) * 0.82, -0.35 + Math.sin(a * Math.PI) * 0.82], [Math.cos(a * Math.PI) * 1.25, -0.35 + Math.sin(a * Math.PI) * 1.25]]), 1, [[-1.1, -0.35], [1.1, -0.35]], [[-0.7, -0.62], [0.7, -0.62]], [[-0.35, -0.89], [0.35, -0.89]]] },
    // A shell.
    { color: '#ffc45a', other: '#ff8a4c', lines: [arc(0, -0.75, 1.55, 0.16, 0.84, 9), ...[0.16, 0.33, 0.5, 0.67, 0.84].map((a): [number, number][] => [[0, -0.75], [Math.cos(a * Math.PI) * 1.55, -0.75 + Math.sin(a * Math.PI) * 1.55]]), 1, [[-0.4, -0.95], [0.4, -0.95]]] },
    // Three waves.
    { color: '#58f0ff', other: '#ffd25a', lines: [0.55, 0, -0.55].map((y, k) => Array.from({ length: 13 }, (_, i): [number, number] => [-1.05 + i * 0.16 + k * 0.09, y + Math.sin(i * 1.05) * 0.2])) },
    // A leaf of clover.
    { color: '#6dffa0', other: '#ff5fa0', lines: [arc(0, 0.5, 0.4, -0.3, 1.3, 7), arc(-0.45, -0.15, 0.4, 0.2, 1.85, 7), arc(0.45, -0.15, 0.4, -0.85, 0.8, 7), [[0, 0.1], [-0.15, -0.95], [0.2, -0.95]]] },
  ]
})()
export const PICTURED = PICTURES.length
/** A picture in tubes, `size` from its middle to its edge. */
export function picture(nth: number, x: number, y: number, z: number, size: number, glow: Solid) {
  const { color, other, lines } = PICTURES[nth % PICTURES.length]
  let hex = color
  for (const line of lines) {
    if (line === 1) { hex = other; continue }
    for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], dx = b[0] - a[0], dy = b[1] - a[1]; glow.add(new THREE.BoxGeometry((Math.hypot(dx, dy) + 0.06) * size, 0.085 * size, 0.085 * size).rotateZ(Math.atan2(dy, dx)).translate(x + ((a[0] + b[0]) / 2) * size, y + ((a[1] + b[1]) / 2) * size, z), [hex, 0]) }
  }
}
