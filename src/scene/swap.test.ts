import * as THREE from 'three'
import { expect, it } from 'vitest'
import { take } from './swap.tsx'

const file = (...names: string[]) => { const all = new THREE.Group(); for (const name of names) { const o = new THREE.Group(); o.name = name; o.position.set(1, 2, 3); all.add(o) } return all }
it('takes a model apart at its joints', () => {
  const all = file('body', 'leg', 'arm', 'sleeve'), drill = new THREE.Group(); drill.name = 'drill'; drill.position.set(0, 0, 4); all.getObjectByName('sleeve')!.add(drill)
  const { parts, at } = take('diver', all)
  expect(at.leg).toEqual([1, 2, 3]); expect(at.drill).toEqual([0, 0, 4])
  // The drill turns by itself, so the sleeve must not bring a second one.
  expect(parts.sleeve.children).toEqual([]); expect(parts.drill.position.length()).toBe(0)
})
it('says which part is missing', () => { expect(() => take('diver', file('body'))).toThrow('"leg"') })
it('asks nothing of a model in one piece', () => { expect(take('radio', file()).parts).toEqual({}) })
