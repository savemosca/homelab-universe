import { Matrix4 } from 'three'
import { expect, it } from 'vitest'
import { diver, footing, JOINTS } from './diver.ts'

it('sets the boot on the ground at every step, not into it', () => {
  const g = diver.leg(), hip = JOINTS.hip[1]; g.computeBoundingBox()
  const { min, max } = g.boundingBox!
  for (let q = -0.5; q <= 0.5; q += 0.05) {
    const turned = g.clone().applyMatrix4(new Matrix4().makeRotationX(q)); turned.computeBoundingBox()
    const lowest = turned.boundingBox!.min.y + footing(q, hip, min.z, max.z).up
    expect(lowest).toBeGreaterThan(-0.01); expect(lowest).toBeLessThan(0.06)
  }
})
