import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { useHeadset } from '../core/headset.ts'
import { useStore } from '../core/store.ts'
import type { Look } from '../themes/types.ts'
import { shelves } from './shelves.ts'
import { clockUniform, windowsGlsl } from './world.ts'
import { paint } from './paint.ts'

/**
 * With light detail, what there are hundreds of is drawn all at once: for an old tablet each call to draw costs more than
 * what it draws. A photo and a headset still want every thing by itself.
 */
export const useBatched = () => { const calm = useStore((s) => s.light && s.photo === undefined), worn = useHeadset((s) => !!s.on); return calm && !worn }

/** What a building looks like at this moment. It writes this itself, and the crowd draws it. */
export interface Member {
  seen: boolean
  at: THREE.Vector3; w: number; h: number; d: number
  wall: THREE.Color; roof: THREE.Color; rim: THREE.Color; glow: THREE.Color
  busy: number; power: number; seed: number
  /** How well one sees what is printed on the roof. */
  lid: number; top: THREE.CanvasTexture
  masts: { color: string; on: boolean }[]
}
export const member = (top: THREE.CanvasTexture, seed: number): Member => ({ seen: false, at: new THREE.Vector3(), w: 1, h: 1, d: 1, wall: new THREE.Color(), roof: new THREE.Color(), rim: new THREE.Color(), glow: new THREE.Color(), busy: 0, power: 0, seed: seed % 97, lid: 1, top, masts: [] })
export const members = new Set<Member>()

const MASTS = 5
type Slots = Record<string, THREE.InstancedBufferAttribute>
const slots = (n: number, sizes: Record<string, number>): Slots => Object.fromEntries(Object.entries(sizes).map(([k, size]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); return [k, a] }))
function many(shape: THREE.BufferGeometry, each: Slots) {
  const g = new THREE.InstancedBufferGeometry()
  g.index = shape.index
  for (const [k, a] of Object.entries({ ...shape.attributes, ...each })) g.setAttribute(k, a)
  g.instanceCount = 0
  return g
}

/** The wall round a roof is as thick on a wide building as on a narrow one: each corner knows by how much of the width and of the wall it is out. */
function rimShape() {
  const one = (side: number, along: boolean) => {
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), p = g.getAttribute('position'), out = new Float32Array(p.count * 4)
    for (let i = 0; i < p.count; i++) out.set(along ? [p.getX(i), 0, side / 2, p.getZ(i) - side / 2] : [side / 2, p.getX(i) - side / 2, p.getZ(i), -2 * p.getZ(i)], i * 4)
    return g.setAttribute('out4', new THREE.BufferAttribute(out, 4))
  }
  return mergeGeometries([one(1, true), one(-1, true), one(1, false), one(-1, false)])!
}

/** Puts lines of its own into a material of three. */
function woven<M extends THREE.Material>(m: M, key: string, head: string, place: string, varied: string, colour: string, more: Record<string, THREE.IUniform> = {}, glow = '') {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, more)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aPlace,aSize;${head}`).replace('#include <begin_vertex>', `vec3 transformed;{${place}}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${varied}`).replace('#include <color_fragment>', `#include <color_fragment>\n${colour}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glow}`)
  }
  m.customProgramCacheKey = () => `crowd-${key}`
  return m
}

const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), edges = new THREE.EdgesGeometry(box), lid = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), rim = rimShape()
const mast = new THREE.CylinderGeometry(0.014, 0.022, 0.4, 5).translate(0, 0.2, 0), bulb = new THREE.OctahedronGeometry(0.05, 1).translate(0, 0.42, 0)

function build(look: Look, n: number) {
  const flat = !!look.flat
  const each = slots(n, { aPlace: 3, aSize: 3, aWall: 3, aRoof: 3, aLife: 4, aRim: 3, aGlow: 3, aPrint: 4 }), { aPlace, aSize, aWall, aRoof, aLife, aRim, aGlow, aPrint } = each
  const small = slots(n * MASTS, { aPlace: 3, aSize: 3, aWall: 3 }), dots = slots(n * MASTS, { aPlace: 3, aSize: 3, aWall: 3 })
  const plainHead = 'attribute vec3 aWall;varying vec3 vWall;', plainPlace = 'vWall=aWall;transformed=position*aSize+aPlace;', plainFrag = ['varying vec3 vWall;', 'diffuseColor.rgb=vWall;'] as const
  const things: { mesh: THREE.Mesh | THREE.LineSegments; geometry: THREE.InstancedBufferGeometry; kind: 'body' | 'mast' | 'dot' }[] = []
  const add = (mesh: THREE.Mesh | THREE.LineSegments, kind: 'body' | 'mast' | 'dot') => { mesh.frustumCulled = false; mesh.raycast = () => {}; things.push({ mesh, geometry: mesh.geometry as THREE.InstancedBufferGeometry, kind }) }
  if (flat) {
    add(new THREE.Mesh(many(box, { aPlace, aSize, aWall }), woven(new THREE.MeshBasicMaterial({ toneMapped: false }), 'flat', plainHead, plainPlace, ...plainFrag)), 'body')
    add(new THREE.LineSegments(many(edges, { aPlace, aSize }), woven(new THREE.LineBasicMaterial({ color: look.flat, toneMapped: false }), 'edge', '', 'transformed=position*aSize+aPlace;', '', '')), 'body')
  } else {
    add(new THREE.Mesh(many(box, { aPlace, aSize, aWall, aRoof, aLife }), woven(new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.05 }), 'wall',
      'attribute vec3 aWall,aRoof;attribute vec4 aLife;varying vec3 vWall,vRoof,vAt,vFace;varying vec4 vLife;', 'vWall=aWall;vRoof=aRoof;vLife=vec4(aLife.xyz,aSize.y);vFace=normal;vAt=position*aSize;transformed=vAt+aPlace;',
      `varying vec3 vWall,vRoof,vAt,vFace;varying vec4 vLife;uniform float uTime;uniform vec3 uLight;${windowsGlsl}`, 'diffuseColor.rgb=vFace.y>.5?vRoof:vWall;',
      { uTime: clockUniform, uLight: { value: new THREE.Color(look.window) } },
      'if(vFace.y<.5){vec2 g=windowGrid(vAt,vFace);windows(vAt,vFace,vLife.w,vLife.x,vLife.y,uTime,vLife.z,uLight,smoothstep(.3,.8,max(fwidth(g.x),fwidth(g.y))),diffuseColor.rgb,totalEmissiveRadiance);}')), 'body')
    add(new THREE.Mesh(many(rim, { aPlace, aSize, aRim, aGlow }), woven(new THREE.MeshStandardMaterial({ roughness: 0.6 }), 'rim',
      'attribute vec4 out4;attribute vec3 aRim,aGlow;varying vec3 vWall,vGlow;', 'vWall=aRim;vGlow=aGlow;float t=min(.07,aSize.x*.08);transformed=vec3(out4.x*aSize.x+out4.y*t,aSize.y+position.y*.09,out4.z*aSize.z+out4.w*t)+aPlace;',
      'varying vec3 vWall,vGlow;', 'diffuseColor.rgb=vWall;', {}, 'totalEmissiveRadiance=vGlow;')), 'body')
  }
  add(new THREE.Mesh(many(mast, small), woven(new THREE.MeshBasicMaterial(), 'mast', plainHead, plainPlace, ...plainFrag)), 'mast')
  add(new THREE.Mesh(many(bulb, dots), woven(new THREE.MeshBasicMaterial({ toneMapped: false }), 'mast', plainHead, plainPlace, ...plainFrag)), 'dot')
  const prints = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(document.createElement('canvas')), color: flat ? '#fff' : '#cfd4e2', transparent: true, depthWrite: false, toneMapped: false })
  woven(prints, 'print', 'attribute vec4 aPrint,aLife;varying float vFade;', 'vFade=aLife.w;vMapUv=aPrint.xy+uv*aPrint.zw;transformed=vec3(position.x*aSize.x*.94,aSize.y+.012,position.z*aSize.z*.94)+aPlace;', 'varying float vFade;', 'diffuseColor.a*=vFade;')
  add(new THREE.Mesh(many(lid, { aPlace, aSize, aLife, aPrint }), prints), 'body')
  return { things, each, small, dots, prints, dispose() { for (const { mesh, geometry } of things) { geometry.dispose(); (mesh.material as THREE.Material).dispose() } prints.map?.dispose() } }
}

/** All that is printed on roofs, on one sheet. */
class Sheet {
  private drawn = new Map<Member, { version: number; top: THREE.CanvasTexture; x: number; y: number; w: number; h: number }>()
  private canvas = document.createElement('canvas')
  private next = 0
  uv = new Map<Member, [number, number, number, number]>()

  /** Icons come in one by one, and each time the whole sheet goes to the graphics chip: so several at a time. */
  update(prints: THREE.MeshBasicMaterial) {
    const now = performance.now()
    if (now < this.next) return
    this.next = now + 400
    let fresh = this.drawn.size !== members.size, dirty = false
    if (!fresh) for (const m of members) if (this.drawn.get(m)?.top !== m.top) { fresh = true; break }
    if (fresh) {
      const all = [...members], sizes = all.map(({ top }) => { const { width, height } = top.image as HTMLCanvasElement; return [width, height] as const })
      const { width, height, places } = shelves(sizes)
      this.drawn.clear(); this.uv.clear()
      this.canvas = Object.assign(document.createElement('canvas'), { width, height })
      all.forEach((m, i) => { const [x, y, w, h] = places[i]; this.drawn.set(m, { version: -1, top: m.top, x, y, w, h }); this.uv.set(m, [x / width, 1 - (y + h) / height, w / width, h / height]) })
      prints.map?.dispose()
      const map = new THREE.CanvasTexture(this.canvas)
      map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4
      prints.map = map
    }
    const c = this.canvas.getContext('2d')!
    for (const p of this.drawn.values()) if (p.version !== p.top.version) {
      p.version = p.top.version; dirty = true
      c.clearRect(p.x, p.y, p.w, p.h); c.drawImage(p.top.image as HTMLCanvasElement, p.x, p.y, p.w, p.h)
    }
    if (dirty && prints.map) prints.map.needsUpdate = true
  }
}

/** Draws all members. Stands after them, so that they have said where they are. */
export function Crowd({ look, count }: { look: Look; count: number }) {
  const n = Math.ceil((count + 8) / 64) * 64, parts = useMemo(() => build(look, n), [look, n]), sheet = useMemo(() => new Sheet(), [parts]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => parts.dispose(), [parts])
  useFrame(() => {
    sheet.update(parts.prints)
    const { aPlace, aSize, aWall, aRoof, aLife, aRim, aGlow, aPrint } = parts.each, { small, dots } = parts, stem = paint(look.flat ?? '#8f9bbd')
    let i = 0, k = 0, q = 0
    for (const m of members) {
      if (!m.seen || i >= n) continue
      aPlace.setXYZ(i, m.at.x, m.at.y, m.at.z); aSize.setXYZ(i, m.w, m.h, m.d); aWall.setXYZ(i, m.wall.r, m.wall.g, m.wall.b); aRoof.setXYZ(i, m.roof.r, m.roof.g, m.roof.b)
      aLife.setXYZW(i, m.busy, m.power, m.seed, m.lid); aRim.setXYZ(i, m.rim.r, m.rim.g, m.rim.b); aGlow.setXYZ(i, m.glow.r, m.glow.g, m.glow.b)
      const uv = sheet.uv.get(m); aPrint.setXYZW(i, uv?.[0] ?? 0, uv?.[1] ?? 0, uv?.[2] ?? 0, uv?.[3] ?? 0)
      i++
      for (let j = 0; j < Math.min(MASTS, m.masts.length); j++) {
        const x = m.at.x + m.w / 2 - 0.1 - j * 0.17, y = m.at.y + m.h, z = m.at.z - m.d / 2 + 0.08
        small.aPlace.setXYZ(k, x, y, z); small.aSize.setXYZ(k, 1, 1, 1); small.aWall.setXYZ(k, stem.r, stem.g, stem.b); k++
        if (!m.masts[j].on) continue
        dots.aPlace.setXYZ(q, x, y, z); dots.aSize.setXYZ(q, 1, 1, 1); const lamp = paint(m.masts[j].color); dots.aWall.setXYZ(q, lamp.r, lamp.g, lamp.b); q++
      }
    }
    for (const [set, used] of [[parts.each, i], [small, k], [dots, q]] as const) for (const a of Object.values(set)) { a.clearUpdateRanges(); a.addUpdateRange(0, used * a.itemSize); a.needsUpdate = used > 0 }
    for (const { geometry, kind, mesh } of parts.things) { geometry.instanceCount = kind === 'body' ? i : kind === 'mast' ? k : q; mesh.visible = geometry.instanceCount > 0 }
  })
  return <>{parts.things.map(({ mesh }) => <primitive key={mesh.uuid} object={mesh} />)}</>
}
