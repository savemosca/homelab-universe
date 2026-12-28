import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { demo } from '../../../server/demo.ts'
import { arrange } from '../../../shared/rules/arrange.ts'
import { layoutBay } from './bay.ts'
import { buildCity, buildFloor, sandAt, signsOf } from './props.ts'
import { extent, hang, wordOf, wordsOf } from './neon.ts'
import { Solid } from './solid.ts'

it('takes a word that can be bent from any name', () => {
  expect(['Machine Yard', 'The Lab', 'Médiathèque', 'AI', '…', '日本'].map((n) => wordOf(n))).toEqual(['MACHINE', 'LAB', 'MEDIATHEQ', 'AI', undefined, undefined])
})

it('tells apart groups whose names begin alike', () => {
  expect(wordsOf(['Media Server', 'Media Tools', 'Media', 'DNS', '日本'])).toEqual(['SERVER', 'TOOLS', 'MEDIA', 'DNS', undefined])
})

it('gives every letter and digit a shape of its own', () => {
  const shapes = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ123456789'].map((text) => {
    const glow = new Solid()
    hang({ text, color: '#fff', x: 0, y: 0, z: 0, size: 1, upright: true }, new Solid(), glow, '#fff')
    return Array.from(glow.build().getAttribute('position').array).join()
  })
  expect(new Set(shapes).size).toBe(shapes.length)
})

it('hangs signs on towers, within their height and clear of each other, and the lighthouse stands above the water', () => {
  const view = arrange(demo())
  const p = new Vector3()
  for (const aspect of [0.6, 1.2, 2.4]) {
    const bay = layoutBay(view.boards, true, aspect), { fronts, tower } = buildCity(bay), signs = signsOf(fronts, view.purposes)
    expect(signs.length).toBeGreaterThan(2)
    for (const s of signs) {
      const { w, h } = extent(s.text.length, s.size, s.upright)
      expect(s.y - h / 2).toBeGreaterThan(0)
      expect(s.y + h / 2).toBeLessThan(bay.high)
      for (const o of signs) if (o !== s) { const e = extent(o.text.length, o.size, o.upright); expect(Math.abs(o.x - s.x) > (w + e.w) / 2 || Math.abs(o.y - s.y) > (h + e.h) / 2 || Math.abs(o.z - s.z) > 1).toBe(true) }
    }
    expect(tower.lamp).toBeGreaterThan(bay.tank.top + 3)
    expect(Math.abs(tower.x)).toBeLessThan(bay.tank.x - tower.r)
    for (const route of bay.routes.values()) for (let q = 0; q < route.length; q += 0.7) { route.at(q, p); expect(Math.hypot(p.x - tower.x, p.z - tower.z)).toBeGreaterThan(tower.r + 0.6) }
  }
})

it('knows how high the sand is that one sees', () => {
  const bay = layoutBay(arrange(demo()).boards, true, 1.6), floor = new Mesh(buildFloor(bay).floor, new MeshBasicMaterial()), ray = new Raycaster()
  for (let i = 0; i < 60; i++) {
    const x = Math.sin(i * 7.3) * bay.half.x, z = Math.cos(i * 3.1) * bay.half.z
    ray.set(new Vector3(x, 60, z), new Vector3(0, -1, 0))
    expect(sandAt(bay, x, z)).toBeCloseTo(ray.intersectObject(floor)[0].point.y, 3)
  }
})
