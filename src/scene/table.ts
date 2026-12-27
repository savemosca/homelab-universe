import * as THREE from 'three'

/**
 * In a headset the map is a model on a table in the room. The model never changes: it is the room that is laid over it,
 * larger or smaller. `at` is the spot of the room, in metres, where `target` of the map is seen.
 */
export interface Table { target: THREE.Vector3; at: THREE.Vector3; /** Of the room, round the vertical of the map. */ turn: number; /** How the map leans to the viewer, as on an easel. */ tip: THREE.Quaternion; /** Units of the map in a metre. */ size: number }
/** Something as large as in life, on the floor of whoever looks: how many units of the map are a metre, how high its floor is, and how far off `target` is, in metres. */
export interface Stand { metre: number; floor: number; far: number }
export interface Head { at: THREE.Vector3; yaw: number }

/** Leaning, it is seen as well from above, and the head need not bend. */
const LEAN = 0.26
const UP = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), q = new THREE.Quaternion()

/** Which way somebody looks, up and down left out. */
export function yawOf(q: THREE.Quaternion) {
  v.set(0, 0, -1).applyQuaternion(q)
  return Math.atan2(-v.x, -v.z)
}
/** A place as seen from where somebody sits: to the right, up, and behind. */
export const from = (head: Head, x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyAxisAngle(UP, head.yaw).add(head.at)

/** Where what is framed is seen well: within reach, and below the eyes when it lies on the ground. */
export function setTable(head: Head, { target, points, tilt, ground, centre, stand }: { target: THREE.Vector3; points: THREE.Vector3[]; tilt: number; ground?: boolean; centre?: boolean; stand?: Stand }, console = false, down = 1.4): Table {
  if (stand) return { target: target.clone(), at: from(head, 0, (target.y - stand.floor) / stand.metre - down, -stand.far), turn: -head.yaw, tip: new THREE.Quaternion(), size: stand.metre }
  const box = new THREE.Box3().setFromPoints(points), extent = box.getSize(new THREE.Vector3())
  const middle = target.clone()
  if (centre) middle.add(box.getCenter(v).setY(0))
  // Over a console it is smaller and higher, clear of the plate.
  const size = Math.max(0.01, extent.x / (ground ? 1.7 : 1.5), ground ? extent.z / 1.2 : extent.y / 1.1) / (!console ? 1 : ground ? 0.8 : 0.9)
  const far = console ? 1.6 : 1.35, below = Math.min(ground ? 0.45 : far * Math.sin(Math.min(tilt, 0.5)), !console ? 1 : ground ? 0.3 : 0.26)
  return { target: middle, at: from(head, 0, -below, -far), turn: -head.yaw, tip: new THREE.Quaternion().setFromAxisAngle(from({ at: new THREE.Vector3(), yaw: head.yaw }, 1, 0, 0), ground ? LEAN : 0), size }
}

/** Lays the room over the map. */
export function layRoom(room: THREE.Object3D, { target, at, turn, tip, size }: Table) {
  room.quaternion.setFromAxisAngle(UP, turn).multiply(q.copy(tip).invert())
  room.scale.setScalar(size)
  room.position.copy(at).applyQuaternion(room.quaternion).multiplyScalar(-size).add(target)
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
  // Round its own upright, so that it leans to the viewer as before.
  table.at.sub(a).applyAxisAngle(v.copy(UP).applyQuaternion(table.tip), turned).multiplyScalar(larger).add(b)
  table.turn -= turned
  table.size = size
}
