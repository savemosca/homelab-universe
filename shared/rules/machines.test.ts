import { expect, it } from 'vitest'
import type { Body } from '../universe.ts'
import { roomOf } from './machines.ts'

const body = (b: Partial<Body>) => ({ moons: [], ...b }) as unknown as Body
const app = (memoryBytes?: number) => body({ id: 'a', kind: 'app', moons: [{ nodeId: 'n', memoryBytes }] as unknown as Body['moons'] })
it('does not call memory free that nobody has told about', () => {
  const pi = body({ id: 'n', kind: 'device', memoryCapacityBytes: 8 }), node = body({ id: 'n', kind: 'node', memoryCapacityBytes: 8, memoryBytes: 5 })
  expect(roomOf(pi, [pi, app(3)])).toEqual({ capacity: 8, used: 3 })
  expect(roomOf(pi, [pi, app()])).toEqual({})
  // With nothing on it, all of it is free.
  expect(roomOf(pi, [pi])).toEqual({ capacity: 8, used: 0 })
  // The machine itself knows, or it is off.
  expect(roomOf(node, [node, app()])).toEqual({ capacity: 8, used: 5 })
  expect(roomOf({ ...node, memoryBytes: undefined }, [app()])).toEqual({})
  expect(roomOf({ ...node, memoryBytes: undefined, status: 'down' }, [app()]).capacity).toBe(8)
})
