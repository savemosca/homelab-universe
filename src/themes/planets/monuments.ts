import * as THREE from 'three'

/** Small copies of monuments people know, in the colours of stone and old metal: to be found, not to stand out. */
export type Monument = 'liberty' | 'sphinx' | 'bigben' | 'eiffel' | 'arc' | 'pisa' | 'atomium' | 'opera' | 'colosseum' | 'castle' | 'taj' | 'redeemer'
type Part = [THREE.BufferGeometry, string]

const box = (w: number, h: number, d: number, x: number, y: number, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z)
const tube = (top: number, foot: number, h: number, sides: number, x: number, y: number, z = 0) => new THREE.CylinderGeometry(top, foot, h, sides).translate(x, y + h / 2, z)
const cone = (r: number, h: number, sides: number, x: number, y: number, z = 0) => new THREE.ConeGeometry(r, h, sides).translate(x, y + h / 2, z)
const ball = (r: number, x: number, y: number, z = 0) => new THREE.SphereGeometry(r, 8, 6).translate(x, y, z)
const beam = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
  const way = b.clone().sub(a)
  return new THREE.CylinderGeometry(r, r, way.length(), 5).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
}
const around = <T>(n: number, make: (x: number, z: number) => T) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + Math.PI / 4; return make(Math.cos(a), Math.sin(a)) })

/** About 1 high, on the ground, y up. */
export function monument(kind: Monument): Part[] {
  switch (kind) {
    case 'liberty': {
      const green = '#86aa9a', stone = '#b9ab93'
      return [[tube(0.3, 0.36, 0.1, 8, 0, 0), stone], [box(0.26, 0.28, 0.26, 0, 0.1), stone], [tube(0.075, 0.13, 0.42, 8, 0, 0.38), green], [ball(0.06, 0, 0.86), green],
        ...[-0.6, -0.2, 0.2, 0.6].map((a): Part => [cone(0.012, 0.09, 4, 0, 0).rotateZ(a).translate(-Math.sin(a) * 0.05, 0.89, 0), green]),
        [beam(new THREE.Vector3(0.06, 0.75, 0), new THREE.Vector3(0.14, 1.02, 0), 0.024), green], [cone(0.034, 0.09, 6, 0.145, 1.03), '#d9b765'], [box(0.05, 0.13, 0.1, -0.1, 0.62, 0.04), green]]
    }
    case 'sphinx': {
      const sand = '#c8a56c', dark = '#b08d58'
      return [[box(0.78, 0.24, 0.32, -0.1, 0), sand], [box(0.34, 0.1, 0.09, 0.42, 0, 0.11), sand], [box(0.34, 0.1, 0.09, 0.42, 0, -0.11), sand], [box(0.2, 0.3, 0.24, 0.2, 0.18), sand],
        [tube(0.1, 0.2, 0.26, 4, 0.2, 0.42), dark], [box(0.13, 0.17, 0.14, 0.27, 0.46), sand], [box(0.26, 0.16, 0.38, -0.36, 0), sand]]
    }
    case 'bigben': {
      const stone = '#bfa878'
      return [[box(0.2, 0.78, 0.2, 0, 0), stone], [box(0.24, 0.2, 0.24, 0, 0.7), '#cbb688'], ...[0, 1, 2, 3].map((i): Part => [new THREE.CylinderGeometry(0.08, 0.08, 0.012, 10).rotateX(Math.PI / 2).translate(0, 0.8, 0.122).rotateY((i * Math.PI) / 2), '#f1ead6']),
        [cone(0.17, 0.2, 4, 0, 0.9).rotateY(Math.PI / 4), '#4f5a58'], [cone(0.05, 0.16, 4, 0, 1.07), '#4f5a58'], [box(0.62, 0.2, 0.18, -0.4, 0), stone]]
    }
    case 'eiffel': {
      const iron = '#7d6247', out: Part[] = around(4, (x, z): Part => [beam(new THREE.Vector3(x * 0.34, 0, z * 0.34), new THREE.Vector3(x * 0.15, 0.36, z * 0.15), 0.04), iron])
      return [...out, ...around(4, (x, z): Part => [beam(new THREE.Vector3(x * 0.15, 0.36, z * 0.15), new THREE.Vector3(x * 0.05, 0.72, z * 0.05), 0.028), iron]),
        [box(0.36, 0.035, 0.36, 0, 0.27), iron], [box(0.2, 0.03, 0.2, 0, 0.5), iron], [tube(0.02, 0.055, 0.42, 4, 0, 0.7), iron], [box(0.07, 0.03, 0.07, 0, 1.06), iron], [tube(0.006, 0.012, 0.14, 4, 0, 1.09), iron]]
    }
    case 'arc': {
      const stone = '#cfc2a6'
      return [[box(0.2, 0.42, 0.34, -0.24, 0), stone], [box(0.2, 0.42, 0.34, 0.24, 0), stone], [box(0.72, 0.2, 0.36, 0, 0.42), stone], [box(0.78, 0.04, 0.42, 0, 0.6), '#bcae90'], [box(0.7, 0.07, 0.34, 0, 0.64), stone],
        [new THREE.TorusGeometry(0.13, 0.035, 4, 8, Math.PI).scale(1, 0.9, 5).translate(0, 0.31, 0), '#bcae90']]
    }
    case 'pisa': {
      // On soft ground, of course.
      const parts: Part[] = [[tube(0.19, 0.2, 0.17, 12, 0, 0), '#e2dccb']]
      for (let i = 0; i < 6; i++) parts.push([tube(0.145, 0.145, 0.095, 10, 0, 0.17 + i * 0.115), '#cfc7b2'], [tube(0.185, 0.185, 0.022, 12, 0, 0.263 + i * 0.115), '#ece7d8'])
      parts.push([tube(0.12, 0.12, 0.12, 10, 0, 0.86), '#e2dccb'])
      return parts.map(([g, c]) => [g.rotateZ(-0.1), c])
    }
    case 'atomium': {
      const steel = '#b3bcc4', at = [[0, 0.13, 0], [0, 0.99, 0], ...around(3, (x, z) => [x * 0.36, 0.4, z * 0.36]), ...around(3, (x, z) => [-x * 0.36, 0.72, -z * 0.36])].map(([x, y, z]) => new THREE.Vector3(x, y, z)), low = at.slice(2, 5), high = at.slice(5)
      const pairs = [...low.map((v) => [at[0], v]), ...high.map((v) => [at[1], v]), ...low.flatMap((v) => high.filter((w) => w.distanceTo(v) < 0.6).map((w) => [v, w]))]
      return [...at.map((v): Part => [ball(0.115, v.x, v.y, v.z), steel]), [ball(0.115, 0, 0.56), steel], [beam(at[0], at[1], 0.022), '#8d979f'], ...pairs.map(([a, b]): Part => [beam(a, b, 0.02), '#8d979f'])]
    }
    case 'opera': {
// A quarter of a sphere, open to the front and leaning that way.
      const shell = (r: number, x: number, z: number, way: number): Part => [new THREE.SphereGeometry(r, 8, 5, 0, Math.PI, 0, Math.PI / 2).rotateY(-Math.PI / 2).scale(1.25, 1.55, 0.6).rotateZ(-0.42).rotateY(way < 0 ? Math.PI : 0).translate(x, 0.1, z), '#e9e6dc']
      return [[box(1, 0.12, 0.62, 0, 0), '#b79c84'], ...[0.15, -0.17].flatMap((z, i) => [shell(0.27 - i * 0.03, -0.12, z, 1), shell(0.21 - i * 0.02, 0.1, z, 1), shell(0.15 - i * 0.02, 0.28, z, 1), shell(0.14 - i * 0.02, -0.34, z, -1)])].flatMap((p) => {
        // Seen from inside as well.
        const [g, c] = p as Part, back = g.clone(), index = back.getIndex()
        if (c !== '#e9e6dc' || !index) return [[g, c] as Part]
        const a = index.array as Uint16Array
        for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]]
        back.computeVertexNormals()
        return [[g, c], [back, '#cfcabb']] as Part[]
      })
    }
    case 'colosseum': {
      // The outer wall stands on one side only.
      const stone = '#c9b28a', parts: Part[] = [[tube(0.3, 0.34, 0.06, 16, 0, 0).scale(1.2, 1, 0.95), '#a8906a']]
      for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, high = i < 11 ? 0.42 : 0.27; parts.push([box(0.1, high, 0.07, 0, 0).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * 0.52, 0, Math.sin(a) * 0.42), i % 2 ? stone : '#bca47c']) }
      for (const y of [0.13, 0.25]) parts.push([new THREE.TorusGeometry(0.5, 0.018, 4, 18).rotateX(Math.PI / 2).scale(1.1, 1, 0.92).translate(0, y, 0), '#dcc9a4'])
      return parts
    }
    case 'castle': {
      const wall = '#dcd8cc', roof = '#5b6d80', tower = (x: number, z: number, r: number, h: number): Part[] => [[tube(r, r, h, 8, x, 0, z), wall], [cone(r * 1.35, h * 0.38, 8, x, h, z), roof]]
      return [[box(0.6, 0.36, 0.28, 0, 0), wall], [new THREE.CylinderGeometry(0.2, 0.2, 0.6, 3).rotateX(Math.PI / 2).rotateY(Math.PI / 2).scale(1, 0.7, 0.8).translate(0, 0.43, 0), roof], ...tower(-0.33, 0.1, 0.075, 0.6), ...tower(0.3, -0.12, 0.09, 0.78), ...tower(0.34, 0.14, 0.055, 0.46), ...tower(-0.1, 0.16, 0.05, 0.5)]
    }
    case 'taj': {
      const marble = '#e6e0d6'
      return [[box(0.96, 0.08, 0.96, 0, 0), '#cbbfb0'], [box(0.5, 0.32, 0.5, 0, 0.08), marble], [tube(0.15, 0.15, 0.09, 10, 0, 0.4), marble], [ball(0.19, 0, 0.6).scale(1, 1.02, 1), marble], [cone(0.05, 0.18, 6, 0, 0.77), '#c9b27a'],
        ...around(4, (x, z): Part => [ball(0.065, x * 0.25, 0.45, z * 0.25), marble]), ...around(4, (x, z): Part => [tube(0.028, 0.036, 0.56, 6, x * 0.62, 0.06, z * 0.62), marble]), ...around(4, (x, z): Part => [ball(0.042, x * 0.62, 0.64, z * 0.62), marble]), [box(0.16, 0.22, 0.52, 0, 0.08), '#a99f94'], [box(0.52, 0.22, 0.16, 0, 0.08), '#a99f94']]
    }
    case 'redeemer': return [[tube(0.4, 0.5, 0.16, 7, 0, 0), '#7f8a72'], [box(0.2, 0.17, 0.2, 0, 0.16), '#a9a598'], [tube(0.065, 0.1, 0.44, 8, 0, 0.33), '#d5d2c6'], [box(0.8, 0.075, 0.075, 0, 0.67), '#d5d2c6'], [box(0.26, 0.15, 0.08, 0, 0.6), '#d5d2c6'], [ball(0.055, 0, 0.83), '#d5d2c6']]
  }
}
