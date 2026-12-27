import * as THREE from 'three'

/**
 * In a headset the map is a model on a table in the room. The model never changes: it is the room that is laid over it,
 * larger or smaller. `at` is the spot of the room, in metres, where `target` of the map is seen.
 */
export interface Table { target: THREE.Vector3; at: THREE.Vector3; /** Of the room, round the vertical. */ turn: number; /** Units of the map in a metre. */ size: number }
export interface Head { at: THREE.Vector3; yaw: number }

const UP = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3()

/** Which way somebody looks, up and down left out. */
export function yawOf(q: THREE.Quaternion) {
  v.set(0, 0, -1).applyQuaternion(q)
  return Math.atan2(-v.x, -v.z)
}
/** A place as seen from where somebody sits: to the right, up, and behind. */
export const from = (head: Head, x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyAxisAngle(UP, head.yaw).add(head.at)

/** Where what is framed is seen well: within reach, and below the eyes when it lies on the ground. */
export function setTable(head: Head, { target, points, tilt, ground, centre }: { target: THREE.Vector3; points: THREE.Vector3[]; tilt: number; ground?: boolean; centre?: boolean }): Table {
  const box = new THREE.Box3().setFromPoints(points), extent = box.getSize(new THREE.Vector3())
  const middle = target.clone()
  if (centre) middle.add(box.getCenter(v).setY(0))
  const size = Math.max(0.01, extent.x / (ground ? 1.7 : 1.5), ground ? extent.z / 1.2 : extent.y / 1.1)
  const far = ground ? 1.25 : 1.35, below = ground ? 0.65 : far * Math.sin(Math.min(tilt, 0.5))
  return { target: middle, at: from(head, 0, -below, -far), turn: -head.yaw, size }
}

/** Lays the room over the map. */
export function layRoom(room: THREE.Object3D, { target, at, turn, size }: Table) {
  room.quaternion.setFromAxisAngle(UP, turn)
  room.scale.setScalar(size)
  room.position.copy(at).applyAxisAngle(UP, turn).multiplyScalar(-size).add(target)
  room.updateMatrixWorld(true)
}

const angle = (a: THREE.Vector3, b: THREE.Vector3) => Math.atan2(-(b.z - a.z), b.x - a.x)
/** The shortest way round. */
export const around = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** The model follows the hands that hold it: one moves it, two also turn and stretch it. */
export function carry(table: Table, was: THREE.Vector3[], now: THREE.Vector3[], limits: [number, number]) {
  if (was.length < 2) { table.at.add(now[0]).sub(was[0]); return }
  const a = was[0].clone().add(was[1]).multiplyScalar(0.5), b = now[0].clone().add(now[1]).multiplyScalar(0.5)
  const before = Math.max(0.02, was[0].distanceTo(was[1])), after = Math.max(0.02, now[0].distanceTo(now[1]))
  const size = THREE.MathUtils.clamp((table.size * before) / after, ...limits), larger = table.size / size
  // Hands above each other have no direction.
  const flat = (p: THREE.Vector3[]) => Math.hypot(p[0].x - p[1].x, p[0].z - p[1].z) > 0.05
  const turned = flat(was) && flat(now) ? around(angle(now[0], now[1]) - angle(was[0], was[1])) : 0
  table.at.sub(a).applyAxisAngle(UP, turned).multiplyScalar(larger).add(b)
  table.turn -= turned
  table.size = size
}
