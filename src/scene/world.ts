import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { hash } from '../../shared/rules/random.ts'
import { ROAD } from '../core/layout.ts'

/** Height of the water; the ground of every island is just below zero. */
export const SEA = -1.7
export const GROUND = -0.14

const noise = (seed: string, i: number) => (hash(`${seed}/${i}`) % 1000) / 1000

/** Points around a rounded rectangle, with the direction that leads away from it. */
function outline(w: number, d: number, step: number) {
  // Tight enough for the roads, which have square corners.
  const r = Math.min(1.1, Math.min(w, d) * 0.12 + 0.6)
  const out: { x: number; z: number; nx: number; nz: number }[] = []
  const side = (length: number, at: (t: number) => [number, number], nx: number, nz: number) => {
    const n = Math.max(1, Math.round(length / step))
    for (let i = 0; i < n; i++) { const [x, z] = at((i + 0.5) / n); out.push({ x, z, nx, nz }) }
  }
  const corner = (cx: number, cz: number, from: number) => {
    for (let i = 0; i <= 3; i++) {
      const a = from + (i / 3) * (Math.PI / 2), nx = Math.cos(a), nz = Math.sin(a)
      out.push({ x: cx + nx * r, z: cz + nz * r, nx, nz })
    }
  }
  const X = w / 2, Z = d / 2, a = X - r, b = Z - r
  side(2 * b, (t) => [X, -b + 2 * b * t], 1, 0); corner(a, b, 0)
  side(2 * a, (t) => [a - 2 * a * t, Z], 0, 1); corner(-a, b, Math.PI / 2)
  side(2 * b, (t) => [-X, b - 2 * b * t], -1, 0); corner(-a, -b, Math.PI)
  side(2 * a, (t) => [-a + 2 * a * t, -Z], 0, -1); corner(a, -b, 1.5 * Math.PI)
  return out
}

/** A low-poly island: level ground, a sandy lip, rock down into the water. */
export function island(w: number, d: number, seed: string, colors: { ground: string; shore: string; rock: string }) {
  const edge = outline(w, d, 1.5)
  const rings = [
    { y: GROUND, out: 0.15, wild: 0.35 }, { y: -0.55, out: 0.55, wild: 0.6 }, { y: SEA + 0.15, out: 1.15, wild: 0.9 }, { y: SEA - 1.6, out: 2.1, wild: 1 },
  ].map(({ y, out, wild }, k) => edge.map((p, i) => {
    const o = out + noise(`${seed}${k}`, i) * wild
    return new THREE.Vector3(p.x + p.nx * o, y + (k === 1 || k === 2 ? noise(`${seed}y${k}`, i) * 0.3 : 0), p.z + p.nz * o)
  }))
  const pos: number[] = [], col: number[] = []
  const ground = new THREE.Color(colors.ground), shore = new THREE.Color(colors.shore), rock = new THREE.Color(colors.rock), c = new THREE.Color()
  const tri = (a: THREE.Vector3, b: THREE.Vector3, v: THREE.Vector3, color: THREE.Color, shade: number) => {
    c.copy(color).multiplyScalar(shade)
    for (const p of [a, b, v]) { pos.push(p.x, p.y, p.z); col.push(c.r, c.g, c.b) }
  }
  const centre = new THREE.Vector3(0, GROUND, 0)
  const n = edge.length
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    tri(centre, rings[0][j], rings[0][i], ground, 1)
    for (let k = 0; k < rings.length - 1; k++) {
      const color = k === 0 ? shore : rock, s = 0.8 + noise(`${seed}c${k}`, i) * 0.4
      tri(rings[k][i], rings[k][j], rings[k + 1][i], color, s)
      tri(rings[k][j], rings[k + 1][j], rings[k + 1][i], color, s * 0.93)
    }
  }
  const land = new THREE.BufferGeometry()
  land.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  land.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  land.computeVertexNormals()

  // Light water around the shore, fading out to sea.
  const fp: number[] = [], fc: number[] = []
  const at = (i: number, o: number) => [edge[i].x + edge[i].nx * o, 0, edge[i].z + edge[i].nz * o]
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = 1.1, b = 3.2 + noise(`${seed}f`, i) * 0.9, b2 = 3.2 + noise(`${seed}f`, j) * 0.9
    fp.push(...at(i, a), ...at(j, a), ...at(i, b), ...at(j, a), ...at(j, b2), ...at(i, b))
    for (const v of [0.6, 0.6, 0, 0.6, 0, 0]) fc.push(1, 1, 1, v)
  }
  const foam = new THREE.BufferGeometry()
  foam.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3))
  foam.setAttribute('color', new THREE.Float32BufferAttribute(fc, 4))
  return { land, foam }
}

/** A road around a plot. */
export function ringRoad(w: number, d: number, inner: number, outer: number) {
  const box = (o: number) => [[-w / 2 - o, -d / 2 - o], [w / 2 + o, -d / 2 - o], [w / 2 + o, d / 2 + o], [-w / 2 - o, d / 2 + o]].map(([x, y]) => new THREE.Vector2(x, y))
  const shape = new THREE.Shape(box(outer))
  shape.holes.push(new THREE.Path(box(inner)))
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2)
}

/** Along the road around a machine. None in front, where its name stands. */
export function lampsAround(w: number, d: number) {
  const out: [number, number][] = [], x = w / 2 + ROAD.inner - 0.08, z = d / 2 + ROAD.inner - 0.08, wide = Math.max(1, Math.round(w / 3)), deep = Math.max(1, Math.round(d / 3))
  for (let i = 0; i <= wide; i++) out.push([-x + (2 * x * i) / wide, -z])
  for (let i = 1; i <= deep; i++) { const at = -z + (2 * z * (i - 0.35)) / deep; if (at < d / 2 - 0.6) out.push([-x, at], [x, at]) }
  return out
}

const paint = (g: THREE.BufferGeometry, color: string) => {
  const c = new THREE.Color(color), n = g.getAttribute('position').count
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => c.toArray()[i % 3]), 3))
  return g
}

export function tree(leaf: string, trunk: string) {
  return mergeGeometries([
    paint(new THREE.CylinderGeometry(0.05, 0.07, 0.2, 5).translate(0, 0.1, 0).toNonIndexed(), trunk),
    paint(new THREE.ConeGeometry(0.3, 0.5, 6).translate(0, 0.42, 0).toNonIndexed(), leaf),
    paint(new THREE.ConeGeometry(0.21, 0.42, 6).translate(0, 0.72, 0).toNonIndexed(), leaf),
  ])!
}

export const car = mergeGeometries([
  paint(new THREE.BoxGeometry(0.2, 0.12, 0.17).translate(-0.06, 0.08, 0), '#5b6b80'),
  paint(new THREE.BoxGeometry(0.05, 0.08, 0.16).translate(0.1, 0.07, 0), '#fff6cf'),
  paint(new THREE.BoxGeometry(0.03, 0.06, 0.16).translate(-0.18, 0.08, 0), '#ff3a24'),
  // Wheels, down to the road, which lies a little lower than the car is put.
  ...[-0.12, 0.04].map((x) => paint(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 6).rotateX(Math.PI / 2).translate(x, 0.024, 0), '#10141c')),
])!

/** Low wall around a flat roof. */
export function parapet(w: number, d: number) {
  const t = Math.min(0.07, w * 0.08), h = 0.09
  return mergeGeometries([
    new THREE.BoxGeometry(w, h, t).translate(0, h / 2, d / 2 - t / 2), new THREE.BoxGeometry(w, h, t).translate(0, h / 2, -d / 2 + t / 2),
    new THREE.BoxGeometry(t, h, d - 2 * t).translate(w / 2 - t / 2, h / 2, 0), new THREE.BoxGeometry(t, h, d - 2 * t).translate(-w / 2 + t / 2, h / 2, 0),
  ])!
}

/** The plant that keeps a node alive: a flat hall with vents and tanks at both ends. */
export function plant(w: number, d: number, seed: string) {
  const parts: THREE.BufferGeometry[] = [new THREE.BoxGeometry(w, 0.42, d).translate(0, 0.21, 0)]
  const n = Math.max(1, Math.floor(w / 0.55))
  for (const end of [-1, 1]) for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * (w - 0.1), z = end * (d / 2 - 0.5), r = noise(seed, i + (end + 1) * 50)
    parts.push(r > 0.5
      ? new THREE.CylinderGeometry(0.17, 0.17, 0.3 + r * 0.4, 8).translate(x, 0.42 + 0.15 + r * 0.2, z)
      : new THREE.BoxGeometry(0.34, 0.24 + r * 0.3, 0.42).translate(x, 0.42 + 0.12 + r * 0.15, z))
  }
  return mergeGeometries(parts)!
}

/** Scattered places inside a plot, leaving the middle for what is written there. */
export function scatter(w: number, d: number, seed: string): [number, number, number][] {
  const out: [number, number, number][] = []
  const turned = d > w
  for (let i = 0; i < Math.min(90, w * d * 1.1); i++) {
    const x = (noise(`${seed}x`, i) - 0.5) * (w - 0.6), z = (noise(`${seed}z`, i) - 0.5) * (d - 0.6)
    const along = Math.abs(turned ? z : x), across = Math.abs(turned ? x : z)
    if (along < 2.5 && across < 0.75) continue
    if (out.some(([a, b]) => Math.hypot(a - x, b - z) < 0.55)) continue
    out.push([x, z, 0.7 + noise(`${seed}s`, i) * 0.6])
  }
  return out
}

export interface Facade { uHeight: { value: number }; uBusy: { value: number }; uPower: { value: number }; uTime: { value: number }; uRoof: { value: THREE.Color }; uSeed: { value: number }; uLight: { value: THREE.Color } }

/** Shared clock of every facade. */
export const clockUniform = { value: 0 }

/** Moves the corners of a flat sea into waves. */
export const wavesGlsl = `
  uniform float uTime;
  vec3 waves(vec3 w){
    float n=fract(sin(dot(floor(w.xz*3.),vec2(12.9898,78.233)))*43758.5453);
    w.y+=sin(w.x*.35+uTime*.7+n*2.)*.13+cos(w.z*.42-uTime*.55+n*3.)*.13;
    w.x+=(n-.5)*1.1; return w; }`

/** The sea in facets, in GLSL: also for a photo, which meets the same water. `v` leads to the eye. */
export const waterGlsl = `
  uniform float uReach,uLean,uDay,uTime; uniform vec3 uDeep,uShallow,uFar;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  float cloud(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  vec3 water(vec3 at,vec3 n,vec3 v){
    vec3 moon=normalize(vec3(.35*uLean,.62,-.7));
    float glint=pow(max(dot(reflect(-moon,n),v),0.),26.);
    float slope=clamp((n.x*.8-n.z*.6)*1.5+.5,0.,1.);
    vec3 c=mix(uDeep,uShallow,slope)+vec3(.35,.55,.75)*glint*.16;
    // Shadows of clouds, by day: they only darken the water, so names over it stay as clear.
    vec2 q=at.xz*.085+vec2(uTime*.012,uTime*.005); return c*(1.-.38*uDay*smoothstep(.5,.75,cloud(q)*.68+cloud(q*2.3+7.)*.32));
  }
  /** 0 near the islands, 1 where the sea has become background. \`c\` counts from the middle. */
  float farOut(vec2 c){return smoothstep(.55,1.25,length(c)/uReach);}
  /** Waves are too rough to be a mirror: what they show is calmer than they are. */
  vec3 mirror(vec3 n){return normalize(mix(vec3(0.,1.,0.),n,.22));}
  float shine(vec3 n,vec3 v){return .13+.87*pow(1.-max(dot(n,v),0.),5.);}`

/** The same without the shadows of clouds, which are eight noises for each pixel of the sea. */
export const calmWaterGlsl = waterGlsl.replace(/vec2 q=at\.xz[^\n]*/, 'return c;')

/** Windows on a wall, in GLSL: also for the rays, which meet the same walls. `far` blurs what is too small to be drawn. */
export const windowsGlsl = `
  float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  vec2 windowGrid(vec3 at,vec3 face){return vec2((abs(face.x)>.5?at.z:at.x)/.25,(at.y-.1)/.3);}
  void windows(vec3 at,vec3 face,float height,float busy,float power,float time,float seed,vec3 light,float far,inout vec3 wall,inout vec3 glow){
    vec2 g=windowGrid(at,face),id=floor(g),f=fract(g);
    float w=step(.22,f.x)*step(f.x,.78)*step(.24,f.y)*step(f.y,.78)*step(.0,g.y)*step(at.y,height-.08);
    vec2 cell=id+vec2(seed+(abs(face.x)>.5?31.:0.),seed*3.);
    float h=h2(cell),turn=floor(time*.07+h*9.),lit=step(h2(cell+turn),busy)*power;
    wall=mix(wall,vec3(.012,.02,.04),w*(1.-far)*.8);
    glow+=light*(.65+.5*h)*mix(w*lit,.3*busy*power,far);
  }`

/** Walls with windows: the busier the app, the more of them are lit. */
export function facade(seed: number, light: string): { material: THREE.MeshStandardMaterial; uniforms: Facade } {
  const uniforms: Facade = {
    uHeight: { value: 1 }, uBusy: { value: 0.3 }, uPower: { value: 0 }, uTime: clockUniform,
    uRoof: { value: new THREE.Color() }, uSeed: { value: seed % 97 }, uLight: { value: new THREE.Color(light) },
  }
  const material = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.05 })
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vFace; uniform float uHeight;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt=vec3(position.x,position.y*uHeight,position.z); vFace=normal;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vAt; varying vec3 vFace;
        uniform float uHeight,uBusy,uPower,uTime,uSeed; uniform vec3 uRoof,uLight;${windowsGlsl}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if(vFace.y>.5) diffuseColor.rgb=uRoof;
        else {
          vec2 g=windowGrid(vAt,vFace);
          windows(vAt,vFace,uHeight,uBusy,uPower,uTime,uSeed,uLight,smoothstep(.3,.8,max(fwidth(g.x),fwidth(g.y))),diffuseColor.rgb,totalEmissiveRadiance);
        }`)
  }
  material.customProgramCacheKey = () => 'facade'
  material.userData.facade = uniforms
  return { material, uniforms }
}
