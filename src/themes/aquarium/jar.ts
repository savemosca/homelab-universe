import * as THREE from 'three'

/** An amphora for wine: a spike to stand it in the sand of a hold, a long neck, and two handles from the lip down to the shoulders. About two high, its middle at 0. */
export function amphora(): THREE.BufferGeometry[] {
  const body = new THREE.LatheGeometry([[0.02, -0.98], [0.07, -0.8], [0.24, -0.36], [0.34, 0.08], [0.31, 0.34], [0.13, 0.5], [0.1, 0.88], [0.16, 0.92], [0.15, 1], [0.08, 0.98]].map(([x, y]) => new THREE.Vector2(x, y)), 9)
  return [body, ...[-1, 1].map((q) => new THREE.TorusGeometry(0.23, 0.034, 4, 6, Math.PI).rotateZ(-q * Math.PI / 2).scale(0.75, 1, 1).rotateZ(q * 0.14).translate(q * 0.15, 0.62, 0))]
}
