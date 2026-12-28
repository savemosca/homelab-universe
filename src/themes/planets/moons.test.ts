import { Euler, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { moonAt, orbits } from './moons.ts'

it('never lets two moons meet', () => {
  // All speeds are multiples of 0.11, so that this is one whole round.
  const at = orbits.map(({ tilt }, i) => Array.from({ length: 1500 }, (_, k) => moonAt(i, (k / 1500) * ((Math.PI * 2) / 0.11), new Vector3()).applyEuler(new Euler(...tilt))))
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) expect(Math.min(...at[i].map((p, k) => p.distanceTo(at[j][k])))).toBeGreaterThan(0.7)
})
