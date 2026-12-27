const SHEETS = [[1024, 1024], [2048, 1024], [2048, 2048], [4096, 2048]] as const, GAP = 4

/**
 * Puts pictures on one sheet, in rows, the tallest first. On the smallest sheet that takes them all as they are, or else
 * on the largest, and smaller. Gives where each one is: x, y, width and height.
 */
export function shelves(sizes: readonly (readonly [number, number])[]) {
  const order = sizes.map((_, i) => i).sort((a, b) => sizes[b][1] - sizes[a][1])
  const put = (width: number, height: number, k: number) => {
    const places: [number, number, number, number][] = []
    let x = 0, y = 0, row = 0
    for (const i of order) {
      const w = Math.max(1, Math.floor(sizes[i][0] * k)), h = Math.max(1, Math.floor(sizes[i][1] * k))
      if (x + w > width) { x = 0; y += row + GAP; row = 0 }
      if (w > width || y + h > height) return
      places[i] = [x, y, w, h]
      x += w + GAP; row = Math.max(row, h)
    }
    return { width, height, places }
  }
  for (const [w, h] of SHEETS) { const done = put(w, h, 1); if (done) return done }
  const [w, h] = SHEETS[SHEETS.length - 1]
  for (let k = 0.92; ; k *= 0.92) { const done = put(w, h, k); if (done) return done }
}
