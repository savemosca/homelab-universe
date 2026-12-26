import * as THREE from 'three'
import { fbm, hash, seeded } from '../../core/random.ts'

/** What a planet looks like where nobody lives. Countries keep the colour of their purpose on all of them. */
export interface World {
  low: string
  high: string
  air: string
  /** Things that stand on empty ground, and how many. */
  wild?: ['pine' | 'crystal' | 'spike' | 'mushroom' | 'rock', string, number]
  /** Water gets light near a coast. */
  water?: boolean
  /** A ring of dust, seen from afar. */
  dust?: string
  /** Height, and how much of the high colour, at a point of the surface. */
  surface: (seed: number) => (d: THREE.Vector3) => [height: number, tone: number]
}

const clamp = THREE.MathUtils.clamp, step = THREE.MathUtils.smoothstep
const noise = (d: THREE.Vector3, k: number, seed: number) => fbm(d.x * k + 3, d.y * k, d.z * k, seed)

function craters(seed: number, count: number, large: number) {
  const r = seeded(seed), list = Array.from({ length: count }, () => {
    const y = r() * 2 - 1, a = r() * Math.PI * 2, k = Math.sqrt(1 - y * y)
    return { at: new THREE.Vector3(Math.cos(a) * k, y, Math.sin(a) * k), size: 0.07 + r() ** 3 * large }
  })
  return (d: THREE.Vector3): [number, number] => {
    let h = 0, tone = 0
    for (const c of list) {
      const q = d.angleTo(c.at) / c.size
      if (q > 1.3) continue
      const rim = Math.exp(-(((q - 1) / 0.16) ** 2))
      h += rim * c.size * 0.1 - (1 - step(q, 0.55, 1)) * c.size * 0.16
      tone += rim * 0.6 - (1 - step(q, 0.7, 1)) * 0.35
    }
    return [h, tone]
  }
}

export const worlds: Record<string, World> = {
  ocean: { low: '#14479f', high: '#2f7fd0', air: '#5fb8ff', water: true, surface: (s) => (d) => [1, noise(d, 2, s) * 1.8 - 0.5] },
  desert: {
    low: '#5e3a22', high: '#a8713f', air: '#e8b27a', wild: ['rock', '#7d5232', 26],
    surface: (s) => (d) => { const dune = Math.sin(d.y * 30 + noise(d, 2.2, s) * 22); return [1 + dune * 0.006 + noise(d, 3, s) * 0.02, 0.5 + dune * 0.35] },
  },
  ice: {
    low: '#3f86ad', high: '#d8edf5', air: '#c9f0ff', wild: ['crystal', '#bfeaff', 20],
    surface: (s) => (d) => { const crack = step(Math.abs(noise(d, 3.4, s) - 0.5), 0.004, 0.032); return [0.99 + crack * 0.014, crack * (0.72 + noise(d, 6, s) * 0.4)] },
  },
  rock: {
    low: '#2b2a2e', high: '#6e6a68', air: '#8d8f9c', wild: ['rock', '#4b4949', 22],
    surface: (s) => { const pits = craters(s, 46, 0.34); return (d) => { const [h, t] = pits(d); return [1 + h + noise(d, 5, s) * 0.02, 0.4 + t + (noise(d, 4, s) - 0.5)] } },
  },
  gas: {
    low: '#6b3f63', high: '#d9b9a2', air: '#f0c4d8', dust: '#d9c2b0',
    surface: (s) => (d) => [1, 0.5 + 0.5 * Math.sin(d.y * 15 + (noise(d, 2.4, s) - 0.5) * 5) * (0.7 + noise(d, 7, s) * 0.5)],
  },
  marsh: {
    low: '#1c3b2c', high: '#6d8f3c', air: '#b6e07a', wild: ['mushroom', '#c8e07a', 18],
    surface: (s) => (d) => { const t = step(noise(d, 4.5, s), 0.42, 0.58); return [1 + t * 0.012, t * 0.8] },
  },
  violet: {
    low: '#2a1a58', high: '#7a56c4', air: '#b08cff', wild: ['crystal', '#d5a8ff', 24],
    surface: (s) => (d) => { const t = Math.floor(clamp((noise(d, 2.8, s) - 0.25) * 2, 0, 0.99) * 5) / 4; return [1 + t * 0.022, t] },
  },
  lagoon: { low: '#0b4a50', high: '#35b3a2', air: '#7af0dc', water: true, surface: (s) => (d) => { const t = step(noise(d, 5, s), 0.5, 0.7); return [1, t] } },
  frost: { low: '#6f9dbd', high: '#b8d8e8', air: '#bfe6ff', surface: (s) => (d) => [1, noise(d, 3, s) * 1.6 - 0.3] },
  dead: { low: '#160c0d', high: '#3a1a14', air: '#ff3a1a', surface: (s) => { const pits = craters(s, 24, 0.3); return (d) => { const [h, t] = pits(d); return [1 + h, 0.3 + t] } } },
}
const machines = ['ocean', 'desert', 'violet', 'ice', 'rock', 'lagoon', 'marsh', 'gas']

/** A world for each planet, the same at every visit, and no two alike while there are enough. */
export function worldsFor(boards: { id: string; kind: string; capacity?: number }[]): Map<string, World> {
  const out = new Map<string, World>(), used = new Map<string, number>()
  for (const b of [...boards].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (b.id === 'idle' || b.kind === 'stranded') { out.set(b.id, worlds[b.id === 'idle' ? 'frost' : 'dead']); continue }
    const from = hash(b.id) % machines.length, turn = machines.map((_, i) => machines[(from + i) % machines.length])
    // The dust would hide the ring of memory in use.
    const name = turn.filter((w) => !b.capacity || w !== 'gas').reduce((a, w) => ((used.get(w) ?? 0) < (used.get(a) ?? 0) ? w : a))
    used.set(name, (used.get(name) ?? 0) + 1)
    out.set(b.id, worlds[name])
  }
  return out
}
