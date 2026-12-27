import { expect, it } from 'vitest'
import * as THREE from 'three'
import { CLEAR, SHORT, traffic } from './traffic.ts'

const road = (from: number, to: number, turn = 0) => ({ points: Array.from({ length: 9 }, (_, k) => { const a = from + ((to - from) * k) / 8; return new THREE.Vector3(Math.sin(a) * Math.cos(turn), Math.cos(a), Math.sin(a) * Math.sin(turn)) }) })

it('never lets two carts touch, on one road or where roads meet', () => {
  // Two that cross in the middle, and one that comes the other way on the same ground.
  const all = traffic([road(-0.6, 0.6), road(-0.5, 0.7, 1.4), road(0.6, -0.6)])
  expect(all.carts).toHaveLength(6)
  let seen = 0
  for (let t = 0; t < 4000; t++) {
    all.drive([t * 0.0031, t * 0.0023, t * 0.0047])
    const there = all.carts.filter((c) => c.size > 0)
    seen += there.length
    there.forEach((a, i) => there.slice(i + 1).forEach((b) => expect(a.place.distanceTo(b.place)).toBeGreaterThanOrEqual(CLEAR)))
  }
  expect(seen / 4000).toBeGreaterThan(3)
})

it('drives one way only, and is out of sight when it starts again', () => {
  const all = traffic([road(0, 1)]), [cart] = all.carts, before = new THREE.Vector3()
  let last = 0
  for (let t = 0; t < 900; t++) {
    before.copy(cart.place)
    all.drive([t * 0.004])
    const step = cart.place.clone().sub(before)
    if (t && step.dot(cart.ahead) < 0) expect(Math.max(last, cart.size)).toBeLessThan(0.1)
    last = cart.size
  }
})

it('has no carts on a road that is too short to go anywhere', () => {
  expect(traffic([road(0, SHORT * 0.9)]).carts).toHaveLength(0)
  expect(traffic([]).carts).toHaveLength(0)
})
