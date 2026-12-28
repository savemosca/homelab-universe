import * as THREE from 'three'

/** What an animal looks like at this moment. With light detail it writes this itself, and all of one shape are drawn at once. */
export interface Swimmer { seen: boolean; /** At which pictures it moves by itself: all, or every second or third. */ every: number; /** Whether it moved at this one. */ fresh: boolean; /** Nothing of it is drawn by itself, so all of it may go when it is out of view. */ plain: boolean; group?: THREE.Object3D; at: number; was: THREE.Vector3; /** How fast it goes, and how fast it strokes, by the second. */ pace: THREE.Vector3; beat: number; shape: THREE.BufferGeometry; matrix: THREE.Matrix4; color: THREE.Color; shine: number; phase: number; dim: number }
export const swimmer = (shape: THREE.BufferGeometry): Swimmer => ({ seen: false, every: 1, fresh: true, plain: false, at: -1, was: new THREE.Vector3(), pace: new THREE.Vector3(), beat: 0, shape, matrix: new THREE.Matrix4(), color: new THREE.Color(), shine: 0.2, phase: 0, dim: 0 })
export const herd = new Set<Swimmer>()
/** Notes where one has got to, and how fast, for the pictures at which it does not move by itself. */
export function follow(s: Swimmer, to: THREE.Vector3, phase: number, now: number) {
  const took = now - s.at
  // Whoever has just come, or was carried off, is not on its way anywhere.
  if (s.at < 0 || took <= 0 || took > 0.5 || s.was.distanceToSquared(to) > 4) { s.pace.set(0, 0, 0); s.beat = 0 }
  else { s.pace.subVectors(to, s.was).divideScalar(took); s.beat = (phase - s.phase) / took }
  s.was.copy(to); s.phase = phase; s.at = now
}
