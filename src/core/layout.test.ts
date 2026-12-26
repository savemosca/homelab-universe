import { describe, expect, it } from 'vitest'
import type { Body, Universe } from '../../shared/universe.ts'
import { bodyPosition, layoutUniverse } from './layout.ts'

const body = (id: string, systemId: string, memoryBytes?: number): Body => ({
  id, systemId, kind: 'app', name: id, status: 'healthy', restarts: 0, memoryBytes, moons: [], volumes: [], schedules: [], facts: [],
})
const universe = (sizes: number[], memory = 5e8): Universe => ({
  title: 't', mode: 'demo', generatedAt: '', links: [], sources: [],
  systems: sizes.map((n, i) => ({
    id: `s${i}`, name: '', tagline: '', color: '#fff',
    bodies: Array.from({ length: n }, (_, j) => body(`s${i}/b${j}`, `s${i}`, memory * (1 + (j % 5)))),
  })),
})

describe('layoutUniverse', () => {
  const u = universe([45, 20, 12, 8, 3, 1])
  const layout = layoutUniverse(u.systems)

  it('places every body', () => {
    for (const s of u.systems) expect(layout.systems.get(s.id)!.bodies.size).toBe(s.bodies.length)
  })
  it('keeps systems apart', () => {
    const all = [...layout.systems.values()]
    for (const a of all) for (const b of all) if (a !== b) {
      expect(Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2])).toBeGreaterThan(a.radius + b.radius)
    }
  })
  it('never lets planets touch, at any time', () => {
    for (const s of layout.systems.values()) for (const time of [0, 400, 5000]) {
      const all = [...s.bodies.values()].map((b) => ({ r: b.radius, p: bodyPosition(b, time) }))
      for (const a of all) for (const b of all) if (a !== b) {
        expect(Math.hypot(a.p[0] - b.p[0], a.p[2] - b.p[2])).toBeGreaterThan(a.r + b.r)
      }
    }
  })
  it('does not depend on the order of the input', () => {
    const shuffled = { ...u, systems: u.systems.map((s) => ({ ...s, bodies: [...s.bodies].reverse() })) }
    expect(layoutUniverse(shuffled.systems).systems.get('s0')).toEqual(layout.systems.get('s0'))
  })
  it('survives an empty universe', () => {
    expect(layoutUniverse([]).systems.size).toBe(0)
  })
})
