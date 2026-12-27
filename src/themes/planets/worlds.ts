import * as THREE from 'three'
import type { Monument } from './monuments.ts'
import { fbm, hash, seeded } from '../../../shared/rules/random.ts'

export type Wild = 'palm' | 'boat' | 'pyramid' | 'cactus' | 'iceberg' | 'observatory' | 'airship' | 'shard' | 'toadstool'
  | 'ship' | 'buoy' | 'whale' | 'coral' | 'hut' | 'lily' | 'reed' | 'igloo' | 'penguin' | 'tent' | 'rover' | 'flag' | 'balloon' | 'jelly' | 'arch'
  | 'acacia' | 'baobab' | 'giraffe' | 'cabin' | 'blossom' | 'torii' | 'pagoda' | 'snowman' | 'menhir' | 'raft'
/** Not in the legend. */
export type Egg = 'duck' | 'relic' | 'monolith' | 'teapot' | 'sword' | 'moai' | 'cat'
export type Plant = 'pine' | 'tree' | 'crystal' | 'spike' | 'mushroom' | 'rock' | 'cactus' | 'palm' | 'acacia' | 'blossom' | 'reed' | 'coral'
/** These need water under them; everything else needs ground. */
export const afloat: ReadonlySet<string> = new Set<Wild | Egg>(['duck', 'boat', 'ship', 'buoy', 'whale', 'coral', 'hut', 'lily', 'iceberg', 'raft'])

/** These hang in the air, and need no ground. */
export const airborne: ReadonlySet<string> = new Set<Wild | Egg>(['airship', 'balloon', 'jelly', 'shard', 'teapot'])

/** What a planet looks like where nobody lives. Countries keep the colour of their purpose on all of them. */
export interface World {
  low: string
  high: string
  air: string
  /** What grows on it, in the countries too, and its colour. */
  plants: [Plant, string][]
  /** How thick it grows on empty ground. */
  wild: number
  /** What only this world has: kind, how many, and size. Seen from afar too. */
  sights: [Wild, number, number][]
  /** One on each planet, for those who look. */
  egg?: Egg
  /** What the oldest apps here have built, in keeping with the landscape. The first is found on this world before any other. */
  monuments?: Monument[]
  /** Clouds that drift over it, as a colour. */
  clouds?: string
  /** Nothing to stand on outside the countries. */
  gaseous?: boolean
  /** Water at radius 1, wherever the ground is lower: seas, lakes in large countries, and rivers between purposes. */
  sea?: { color: string; beach: string; /** Light of its own. */ glow?: number; /** Something that jumps out of it now and then. */ leaps?: string }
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

/** Ground above the water where `n` is over `cut`, with a slope between. */
const isle = (n: number, cut: number, top = 1.012, bed = 0.975) => bed + step(n, cut - 0.07, cut + 0.04) * (top - bed)

export const worlds: Record<string, World> = {
  ocean: {
    egg: 'duck', monuments: ['liberty', 'opera', 'redeemer', 'bigben'], low: '#1b5fae', high: '#4aa3d8', air: '#5fb8ff', clouds: '#ffffff', plants: [['palm', '#3f9a4c'], ['tree', '#2f8f4a']], wild: 5,
    sea: { color: '#1d6fd0', beach: '#ecd9a2', leaps: '#5d7f9c' }, sights: [['ship', 5, 0.11], ['boat', 7, 0.085], ['whale', 4, 0.12], ['buoy', 5, 0.05]],
    surface: (s) => (d) => { const n = noise(d, 3, s); return [isle(n, 0.64), n] },
  },
  desert: {
    egg: 'relic', monuments: ['sphinx', 'taj', 'colosseum', 'arc'], low: '#7a4a28', high: '#c98c4e', air: '#e8b27a', plants: [['cactus', '#4c8a4a'], ['rock', '#8a5c38']], wild: 26,
    sea: { color: '#2aa6a0', beach: '#7fae52' }, sights: [['pyramid', 4, 0.15], ['tent', 6, 0.08], ['palm', 7, 0.1], ['menhir', 3, 0.1]],
    surface: (s) => (d) => { const dune = Math.sin(d.y * 30 + noise(d, 2.2, s) * 22), n = 1 - noise(d, 3.2, s + 9); return n > 0.58 ? [isle(1 - n, 0.36), 0.4] : [1.012 + dune * 0.006 + noise(d, 3, s) * 0.014, 0.5 + dune * 0.35] },
  },
  ice: {
    egg: 'duck', monuments: ['bigben', 'castle', 'atomium', 'eiffel'], low: '#5fa8cc', high: '#eef8fc', air: '#c9f0ff', plants: [['pine', '#dff2f7'], ['crystal', '#bfeaff']], wild: 14,
    sea: { color: '#1f6f9c', beach: '#ffffff', leaps: '#44525c' }, sights: [['iceberg', 9, 0.12], ['igloo', 5, 0.08], ['penguin', 14, 0.045]],
    surface: (s) => (d) => { const crack = step(Math.abs(noise(d, 3.4, s) - 0.5), 0.02, 0.07); return [0.975 + crack * 0.036, 0.5 + crack * 0.5] },
  },
  rock: {
    egg: 'monolith', monuments: ['eiffel', 'atomium', 'arc', 'colosseum'], low: '#2b2a2e', high: '#6e6a68', air: '#8d8f9c', plants: [['rock', '#4b4949']], wild: 24, sights: [['observatory', 3, 0.13], ['rover', 6, 0.07], ['flag', 3, 0.08]],
    surface: (s) => { const pits = craters(s, 46, 0.34); return (d) => { const [h, t] = pits(d); return [1 + h + noise(d, 5, s) * 0.02, 0.4 + t + (noise(d, 4, s) - 0.5)] } },
  },
  gas: {
    egg: 'teapot', monuments: ['arc', 'eiffel', 'atomium', 'taj'], gaseous: true, low: '#6b3f63', high: '#d9b9a2', air: '#f0c4d8', clouds: '#ffe6d2', plants: [['spike', '#e8c8b4'], ['tree', '#d58ca8']], wild: 0, sights: [['airship', 5, 0.11], ['balloon', 8, 0.1]],
    // Bands of wind, and one great storm that never ends.
    surface: (s) => {
      const eye = new THREE.Vector3(Math.cos(s), -0.35, Math.sin(s)).normalize()
      return (d) => {
        const q = Math.hypot(d.angleTo(eye), (d.y - eye.y) * 1.6) / 0.42
        if (q < 1) return [1 + (1 - q) * 0.012, 0.5 + 0.5 * Math.cos(q * 13 + noise(d, 6, s) * 3)]
        return [1, 0.5 + 0.5 * Math.sin(d.y * 15 + (noise(d, 2.4, s) - 0.5) * 5) * (0.7 + noise(d, 7, s) * 0.5)]
      }
    },
  },
  marsh: {
    egg: 'sword', monuments: ['pisa', 'bigben', 'castle', 'arc'], low: '#2a4a30', high: '#6d8f3c', air: '#b6e07a', clouds: '#dcebc0', plants: [['mushroom', '#c8e07a'], ['reed', '#8a9a4a'], ['tree', '#4d7a36']], wild: 26,
    sea: { color: '#3c7d5a', beach: '#5d7a38', leaps: '#6f9a4a' }, sights: [['toadstool', 6, 0.14], ['lily', 16, 0.055], ['hut', 4, 0.09]],
    surface: (s) => (d) => { const n = noise(d, 4.5, s); return [isle(n, 0.5), n] },
  },
  violet: {
    egg: 'monolith', monuments: ['atomium', 'eiffel', 'opera', 'arc'], low: '#2a1a58', high: '#7a56c4', air: '#b08cff', plants: [['crystal', '#d5a8ff'], ['mushroom', '#8f6cff']], wild: 22,
    sea: { color: '#a04cff', beach: '#d9a4ff', glow: 0.5 }, sights: [['shard', 6, 0.13], ['arch', 5, 0.11], ['jelly', 7, 0.09]],
    surface: (s) => (d) => { const t = Math.floor(clamp((noise(d, 2.8, s) - 0.28) * 2.4, 0, 0.99) * 5) / 4; return [0.978 + t * 0.03, t] },
  },
  lagoon: {
    egg: 'moai', monuments: ['opera', 'redeemer', 'liberty', 'taj'], low: '#1f9c98', high: '#6fdcc4', air: '#7af0dc', clouds: '#eafffa', plants: [['palm', '#3f9a4c'], ['coral', '#ff8f7a']], wild: 10,
    sea: { color: '#22b8b4', beach: '#fbeec2', leaps: '#6f8fa8' }, sights: [['hut', 8, 0.08], ['palm', 9, 0.12], ['raft', 5, 0.06], ['coral', 9, 0.07]],
    // Rings of sand around shallow water.
    surface: (s) => (d) => { const n = noise(d, 4, s), ring = Math.exp(-(((n - 0.6) / 0.035) ** 2)); return [0.982 + ring * 0.03, 0.3 + step(n, 0.4, 0.7) * 0.7] },
  },
  savanna: {
    egg: 'cat', monuments: ['colosseum', 'sphinx', 'arc', 'redeemer'], low: '#8a7a30', high: '#c9a94a', air: '#f3d98a', plants: [['acacia', '#7d9a3a'], ['rock', '#a07a4a']], wild: 22,
    sea: { color: '#3c86a8', beach: '#6f9a3c' }, sights: [['baobab', 5, 0.14], ['giraffe', 10, 0.085], ['tent', 3, 0.075], ['lily', 5, 0.045]],
    surface: (s) => (d) => { const n = noise(d, 3.6, s); return [isle(n, 0.42), n] },
  },
  alpine: {
    egg: 'sword', monuments: ['castle', 'bigben', 'eiffel', 'pisa'], low: '#3f7a48', high: '#e8eff2', air: '#a8d4ff', clouds: '#ffffff', plants: [['pine', '#2a6a48'], ['pine', '#3c8052'], ['rock', '#8c9298']], wild: 40,
    sea: { color: '#2672b0', beach: '#7a9a6a', leaps: '#8fa6b4' }, sights: [['cabin', 7, 0.075], ['boat', 4, 0.06], ['snowman', 3, 0.06]],
    surface: (s) => (d) => { const n = noise(d, 3, s), ridge = Math.max(0, 1 - Math.abs(noise(d, 4.6, s + 3) - 0.5) * 9) * step(n, 0.48, 0.62); return [isle(n, 0.41) + ridge * 0.075, ridge * 1.2] },
  },
  bloom: {
    egg: 'cat', monuments: ['taj', 'pisa', 'castle', 'arc'], low: '#6f9c62', high: '#b9cf8a', air: '#ffc4dc', clouds: '#fff0f6', plants: [['blossom', '#ff9fc4'], ['blossom', '#ffc7dd'], ['tree', '#6fa04c']], wild: 28,
    sea: { color: '#3f9fc0', beach: '#d9cfa4', leaps: '#ff8a4a' }, sights: [['torii', 5, 0.1], ['pagoda', 3, 0.14], ['lily', 12, 0.05], ['raft', 3, 0.055]],
    surface: (s) => (d) => { const n = noise(d, 3.8, s); return [isle(n, 0.46), n] },
  },
  reef: {
    egg: 'duck', monuments: ['redeemer', 'liberty', 'opera', 'colosseum'], low: '#d9738a', high: '#f7b48c', air: '#ffb8a0', clouds: '#fff2e8', plants: [['coral', '#ff7f9a'], ['coral', '#ffb45c'], ['palm', '#4aa35a']], wild: 14,
    sea: { color: '#2f8fd8', beach: '#ffe2c4', leaps: '#ff9f4a' }, sights: [['coral', 18, 0.085], ['boat', 5, 0.075], ['buoy', 4, 0.05], ['whale', 2, 0.1]],
    surface: (s) => (d) => { const n = noise(d, 6, s); return [isle(n, 0.66, 1.006, 0.982), n * 1.6 - 0.4] },
  },
  frost: {
    egg: 'relic', low: '#6f9dbd', high: '#cfe4ee', air: '#bfe6ff', plants: [['pine', '#eef8ff'], ['spike', '#dff2f7']], wild: 10, sights: [['iceberg', 3, 0.1], ['snowman', 6, 0.075], ['igloo', 4, 0.08]],
    surface: (s) => (d) => [1, noise(d, 3, s) * 1.6 - 0.3],
  },
  dead: { low: '#160c0d', high: '#3a1a14', air: '#ff3a1a', plants: [['spike', '#1c1416']], wild: 0, sights: [], surface: (s) => { const pits = craters(s, 24, 0.3); return (d) => { const [h, t] = pits(d); return [1 + h, 0.3 + t] } } },
}
const machines = ['ocean', 'desert', 'violet', 'ice', 'rock', 'lagoon', 'marsh', 'gas', 'savanna', 'alpine', 'bloom', 'reef']

/** A world for each planet, the same at every visit, and no two alike while there are enough. */
export function worldsFor(boards: { id: string; kind: string }[]): Map<string, World> {
  const out = new Map<string, World>(), used = new Map<string, number>()
  for (const b of [...boards].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (b.id === 'idle' || b.kind === 'stranded') { out.set(b.id, worlds[b.id === 'idle' ? 'frost' : 'dead']); continue }
    const from = hash(b.id) % machines.length, turn = machines.map((_, i) => machines[(from + i) % machines.length])
    const name = turn.reduce((a, w) => ((used.get(w) ?? 0) < (used.get(a) ?? 0) ? w : a))
    used.set(name, (used.get(name) ?? 0) + 1)
    out.set(b.id, worlds[name])
  }
  return out
}
