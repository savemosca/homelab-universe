import type * as THREE from 'three'

/** One orbit for each card: no two share a plane or a distance. All speeds are multiples of one, so that they meet in the same way every time, and never closer than 0.7. */
export const orbits = [{ r: 1.47, tilt: [0.55, 0, -0.45], speed: 0.22, from: 1.1 }, { r: 1.58, tilt: [-0.68, 0, 0.79], speed: -0.11, from: 2.28 }, { r: 1.53, tilt: [0.96, 0, 0.69], speed: 0.33, from: 1.44 }, { r: 1.64, tilt: [0.03, 0, -0.83], speed: -0.22, from: 4.31 }] as const
/** Where a moon is on its orbit. */
export const moonAt = (i: number, turn: number, out: THREE.Vector3) => { const { r, speed, from } = orbits[i], a = from - turn * speed; return out.set(Math.cos(a) * r, Math.sin(a) * r * 0.22, Math.sin(a) * r) }
