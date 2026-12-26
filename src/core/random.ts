/** Seeded randomness: a body must look the same on every visit. */
export function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

export function seeded(seed: number | string): () => number {
  let a = typeof seed === 'string' ? hash(seed) : seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function lattice(x: number, y: number, z: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ seed) ^ seed
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Value noise in 0..1. */
export function noise(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  const s = (t: number) => t * t * (3 - 2 * t)
  const u = s(x - xi), v = s(y - yi), w = s(z - zi)
  const mix = (a: number, b: number, t: number) => a + (b - a) * t
  const at = (i: number, j: number, k: number) => lattice(xi + i, yi + j, zi + k, seed)
  return mix(
    mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v),
    mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v),
    w,
  )
}

export const fbm = (x: number, y: number, z: number, seed: number) =>
  noise(x, y, z, seed) * 0.6 + noise(x * 2.1, y * 2.1, z * 2.1, seed + 7) * 0.28 + noise(x * 4.3, y * 4.3, z * 4.3, seed + 13) * 0.12
