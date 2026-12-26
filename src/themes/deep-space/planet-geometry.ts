import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Body } from '../../../shared/universe.ts'
import { fbm, hash, seeded } from '../../core/random.ts'

type Prop = 'pine' | 'tree' | 'palm' | 'house' | 'dome' | 'crystal' | 'mushroom' | 'rock' | 'tower' | 'spike' | 'antenna'

interface Biome { sea: string; shore: string; land: string; peak: string; seaLevel: number; props: Prop[]; prop: string[] }

const biomes: Biome[] = [
  { sea: '#1f58c9', shore: '#e4cb8a', land: '#5fae3a', peak: '#3f8a38', seaLevel: 0.5, props: ['palm', 'house', 'tree', 'dome'], prop: ['#2f9a48', '#f3e4c0', '#f06a4d'] },
  { sea: '#155c50', shore: '#2f9a5a', land: '#3fb04f', peak: '#8bd455', seaLevel: 0.36, props: ['pine', 'pine', 'house', 'tree'], prop: ['#1f7a4c', '#fff6e4', '#7a48d8'] },
  { sea: '#4a34c9', shore: '#5f7df0', land: '#3ec6b0', peak: '#a07cf5', seaLevel: 0.44, props: ['crystal', 'mushroom', 'dome', 'tree'], prop: ['#8df0e0', '#fdf4ff', '#5a6cff'] },
  { sea: '#a3431f', shore: '#e58a3c', land: '#f0a948', peak: '#c65a2c', seaLevel: 0.34, props: ['rock', 'spike', 'house', 'dome'], prop: ['#3e9a63', '#fff0d2', '#d2432f'] },
  { sea: '#b52f7c', shore: '#ff8fb4', land: '#ffb3c0', peak: '#fff0e2', seaLevel: 0.42, props: ['mushroom', 'tree', 'dome', 'house'], prop: ['#ff5f8f', '#fff8ee', '#6fd6d0'] },
  { sea: '#17657f', shore: '#f0d060', land: '#d8b83a', peak: '#8f9c34', seaLevel: 0.45, props: ['house', 'pine', 'tower', 'tree'], prop: ['#d9662c', '#fff4dc', '#2f7f8a'] },
]
const frozen: Biome = { sea: '#7fb2d6', shore: '#a9cfe6', land: '#dcedf7', peak: '#ffffff', seaLevel: 0.46, props: ['spike', 'pine', 'rock'], prop: ['#b9d8ea', '#f3fbff', '#8fb8d6'] }
const scorched: Biome = { sea: '#ff4a16', shore: '#57201a', land: '#2f2422', peak: '#171313', seaLevel: 0.4, props: ['rock', 'spike', 'rock'], prop: ['#3a2c2a', '#241c1c', '#5a2a20'] }
const machine: Biome = { sea: '#20303c', shore: '#33505f', land: '#466675', peak: '#5e8391', seaLevel: 0.42, props: ['tower', 'tower', 'antenna', 'dome'], prop: ['#c9dce2', '#f0f7f8', '#7fe0d0'] }
const glass: Biome = { sea: '#263a78', shore: '#3f5fb0', land: '#6d8fd6', peak: '#b8ccf5', seaLevel: 0.4, props: ['tower', 'crystal', 'dome'], prop: ['#cfe0ff', '#ffffff', '#ffb95e'] }
const signal: Biome = { sea: '#2a1846', shore: '#48276f', land: '#6b3a9c', peak: '#a35fd0', seaLevel: 0.38, props: ['antenna', 'antenna', 'antenna'], prop: ['#ffd1f0', '#8de8ff', '#ff6fb0'] }
const outpost: Biome = { sea: '#3c3f44', shore: '#565b60', land: '#7b8085', peak: '#a5a9ab', seaLevel: 0.36, props: ['antenna', 'dome', 'rock'], prop: ['#dcdcd6', '#f5f5ee', '#ffc861'] }

function biomeOf(b: Body): Biome {
  if (b.status === 'down') return scorched
  if (b.status === 'dormant') return frozen
  if (b.kind === 'node') return machine
  if (b.kind === 'vm') return glass
  if (b.kind === 'network') return signal
  if (b.kind === 'device') return outpost
  return biomes[hash(`${b.id}#biome`) % biomes.length]
}

/** Flat colour of a planet seen from far away. */
export function planetColor(b: Body): string {
  const biome = biomeOf(b)
  return b.status === 'down' ? '#ff4a2a' : biome.land
}

function paint(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g
  flat.deleteAttribute('uv')
  flat.computeVertexNormals()
  const c = new THREE.Color(color)
  const n = flat.getAttribute('position').count
  const colors = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3)
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return flat
}

const at = (g: THREE.BufferGeometry, y: number, x = 0, z = 0) => g.translate(x, y, z)

/** Each prop stands on y = 0 and is about 1 unit tall. */
function makeProp(kind: Prop, [a, b, c]: string[], random: () => number): THREE.BufferGeometry[] {
  switch (kind) {
    case 'pine': return [
      paint(at(new THREE.CylinderGeometry(0.07, 0.09, 0.3, 5), 0.15), '#6b4a30'),
      paint(at(new THREE.ConeGeometry(0.34, 0.6, 6), 0.52), a),
      paint(at(new THREE.ConeGeometry(0.24, 0.5, 6), 0.85), a),
    ]
    case 'tree': return [
      paint(at(new THREE.CylinderGeometry(0.06, 0.09, 0.45, 5), 0.22), '#7a5535'),
      paint(at(new THREE.IcosahedronGeometry(0.36, 0), 0.68), a),
    ]
    case 'palm': return [
      paint(at(new THREE.CylinderGeometry(0.05, 0.08, 0.9, 5), 0.45), '#8a6238'),
      ...[0, 1, 2, 3, 4].map((i) => {
        const leaf = new THREE.ConeGeometry(0.11, 0.62, 3)
        leaf.scale(1, 1, 0.35).rotateZ(-1.95).translate(0.26, 0.88, 0).rotateY((i * Math.PI * 2) / 5)
        return paint(leaf, a)
      }),
    ]
    case 'house': return [
      paint(at(new THREE.BoxGeometry(0.46, 0.4, 0.4), 0.2), b),
      paint(at(new THREE.ConeGeometry(0.42, 0.34, 4).rotateY(Math.PI / 4), 0.57), c),
      paint(at(new THREE.BoxGeometry(0.1, 0.2, 0.02), 0.1, 0, 0.205), '#5a3a2a'),
    ]
    case 'dome': return [
      paint(new THREE.SphereGeometry(0.34, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), b),
      paint(at(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 4), 0.45), c),
    ]
    case 'crystal': return [0, 1, 2].map((i) => {
      const g = new THREE.OctahedronGeometry(0.2, 0).scale(0.7, 2.6 - i * 0.6, 0.7)
      return paint(at(g.rotateZ((i - 1) * 0.35), 0.4 - i * 0.05, (i - 1) * 0.2), i === 1 ? a : c)
    })
    case 'mushroom': return [
      paint(at(new THREE.CylinderGeometry(0.08, 0.11, 0.42, 6), 0.21), b),
      paint(at(new THREE.SphereGeometry(0.32, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1), 0.4), a),
    ]
    case 'rock': return [paint(at(new THREE.DodecahedronGeometry(0.28, 0).scale(1, 0.7, 0.8), 0.1), a)]
    case 'spike': return [paint(at(new THREE.ConeGeometry(0.2, 1, 5), 0.45).rotateZ((random() - 0.5) * 0.5), a)]
    case 'tower': {
      const h = 0.5 + random() * 0.9
      return [
        paint(at(new THREE.BoxGeometry(0.32, h, 0.32), h / 2), random() > 0.5 ? a : b),
        paint(at(new THREE.BoxGeometry(0.34, 0.04, 0.34), h * 0.45), c),
        paint(at(new THREE.BoxGeometry(0.34, 0.04, 0.34), h * 0.75), c),
      ]
    }
    case 'antenna': return [
      paint(at(new THREE.CylinderGeometry(0.02, 0.05, 0.8, 4), 0.4), a),
      paint(at(new THREE.IcosahedronGeometry(0.1, 0), 0.85), random() > 0.5 ? b : c),
    ]
  }
}

function terrain(biome: Biome, seed: number, detail: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail)
  g.deleteAttribute('uv')
  const p = g.getAttribute('position')
  const v = new THREE.Vector3(), mid = new THREE.Vector3(), color = new THREE.Color()
  const colors = new Float32Array(p.count * 3)
  const height = (d: THREE.Vector3) => fbm(d.x * 1.7 + 9, d.y * 1.7 + 9, d.z * 1.7 + 9, seed)
  for (let f = 0; f < p.count; f += 3) {
    mid.set(0, 0, 0)
    for (let i = f; i < f + 3; i++) mid.add(v.fromBufferAttribute(p, i))
    const h = height(mid.normalize()) - biome.seaLevel
    color.set(h < 0 ? biome.sea : h < 0.035 ? biome.shore : h < 0.2 ? biome.land : biome.peak)
    // A little variation per facet, so flat areas still look cut by hand.
    color.offsetHSL(0, 0, ((hash(`${f}`) % 100) / 100 - 0.5) * 0.045)
    for (let i = f; i < f + 3; i++) {
      v.fromBufferAttribute(p, i).normalize()
      const rise = Math.max(0, height(v) - biome.seaLevel)
      v.multiplyScalar(1 + Math.min(0.11, rise * 0.5))
      p.setXYZ(i, v.x, v.y, v.z)
      color.toArray(colors, i * 3)
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

/** How crowded a planet is: a coarse step, so small changes do not rebuild it. */
export const lifeLevel = (b: Body) =>
  b.kind === 'node'
    ? Math.round((b.memoryRatio ?? 0.4) * 5)
    : Math.min(6, Math.max(0, Math.round(Math.log2(1 + (b.memoryBytes ?? 1.5e8) / 1e8))))

/** The whole planet in one mesh: one draw call each, whatever grows on it. */
export function buildPlanet(b: Body, close: boolean): THREE.BufferGeometry {
  const biome = biomeOf(b)
  const seed = hash(b.id) % 100000
  const random = seeded(seed)
  const parts: THREE.BufferGeometry[] = [terrain(biome, seed, close ? 17 : 7)]
  const life = lifeLevel(b)
  const count = Math.round((22 + life * 13) * (b.status === 'dormant' ? 0.5 : 1) * (b.kind === 'node' ? 1.5 : 1))
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), spin = new THREE.Quaternion()
  for (let i = 0, tries = 0; i < count && tries < count * 8; tries++) {
    dir.set(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1)
    const size = 0.19 + random() * 0.12
    if (dir.lengthSq() > 1 || dir.lengthSq() < 0.05) continue
    dir.normalize()
    // Keep the pole free for the flag.
    if (dir.y > 0.93) continue
    const h = fbm(dir.x * 1.7 + 9, dir.y * 1.7 + 9, dir.z * 1.7 + 9, seed) - biome.seaLevel
    if (h < 0.01 && b.kind === 'app') continue
    i++
    const tall = b.kind === 'node' ? 0.7 + (b.memoryRatio ?? 0.4) * 1.3 : 1
    q.setFromUnitVectors(up, dir).multiply(spin.setFromAxisAngle(up, random() * 6.28))
    m.compose(dir.clone().multiplyScalar(0.99 + Math.min(0.11, Math.max(0, h) * 0.5)), q, new THREE.Vector3(size, size * tall, size))
    const kind = biome.props[Math.floor(random() * biome.props.length)]
    for (const g of makeProp(kind, biome.prop, random)) parts.push(g.applyMatrix4(m))
  }
  const merged = mergeGeometries(parts)
  for (const g of parts) g.dispose()
  return merged
}
