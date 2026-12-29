import * as THREE from 'three'
import { expect, it } from 'vitest'
import { allApart, before, BEFORE, routeOf } from './course.ts'

const tank = { half: { x: 56 }, high: 40 } as Parameters<typeof routeOf>[0]
it('leads every shoal along the front of the city during a tour, without a jump', () => {
  const p = new THREE.Vector3(), last = new THREE.Vector3(), dir = new THREE.Vector3()
  for (let seed = 0; seed < 60; seed++) {
    const route = routeOf(tank, seed); let since = 0, longest = 0, city = false
    for (let s = 0; s < route.length * 2; s += 0.5) {
      const own = route.at(s, p, dir) && p.z; if (own < -36) city = true
      before(p, dir)
      expect(p.z).toBeGreaterThan(BEFORE - 0.01); expect(dir.length()).toBeCloseTo(1, 3)
      if (s) expect(p.distanceTo(last), `${seed}`).toBeLessThan(0.75)
      last.copy(p)
      // Where it changes over, both ways are the same.
      if (allApart(route, s)) { expect(Math.abs(p.z - own)).toBeLessThan(0.05); since = 0 } else longest = Math.max(longest, since += 0.5)
    }
    expect(city).toBe(true); expect(longest, `route ${seed} of ${route.length}`).toBeLessThan(route.length * 0.9)
  }
})
