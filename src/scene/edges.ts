import * as THREE from 'three'

/**
 * A world without an end, such as a city by the sea, would bury a table. So it ends at the edges of its plate, as a model does.
 * The framing says whether it goes on (`endless`); a theme has to do nothing else, its own shaders included.
 */
/** In terms of the map. Empty while nothing is trimmed. */
let edges: THREE.Plane[] = []
/** Whether a place is past the edge: nothing there is drawn, named or pressed. */
export const cutAway = (p: THREE.Vector3) => edges.some((e) => e.distanceToPoint(p) < 0)

const MAIN = /void\s+main\s*\(\s*(void)?\s*\)/
/**
 * Three trims its own materials. A shader written by hand is wrapped here: the place of a corner is worked back from where
 * it ends up on screen, so it does not matter how the shader got there.
 */
export function clippable(m: THREE.Material) {
  if (!(m instanceof THREE.ShaderMaterial) || m.clipping) return
  m.clipping = true
  m.vertexShader = `#include <clipping_planes_pars_vertex>\n${m.vertexShader.replace(MAIN, 'void untrimmed()')}
void main() {
  untrimmed();
  #if NUM_CLIPPING_PLANES > 0
    vec4 mvPosition = inverse(projectionMatrix) * gl_Position;
    #include <clipping_planes_vertex>
  #endif
}`
  m.fragmentShader = `#include <clipping_planes_pars_fragment>\n${m.fragmentShader.replace(MAIN, 'void untrimmed()')}
void main() {
  #include <clipping_planes_fragment>
  untrimmed();
}`
  m.needsUpdate = true
}

/** Trims all of a scene but one part of it, to planes given in terms of that part. */
export class Trim {
  private done = new Set<THREE.Material>()
  private at = -Infinity
  private planes: THREE.Plane[]
  constructor(planes: THREE.Plane[]) { this.planes = planes }

  update(scene: THREE.Object3D, but: THREE.Object3D, from: THREE.Matrix4) {
    if (!edges.length) edges = this.planes.map((e) => e.clone())
    edges.forEach((e, i) => e.copy(this.planes[i]).applyMatrix4(from))
    // Things come and go, so it looks again now and then.
    const now = performance.now()
    if (now - this.at < 100) return
    this.at = now
    const trim = (o: THREE.Object3D) => {
      if (o === but) return
      const { material } = o as THREE.Mesh
      for (const m of material ? [material].flat() : []) if (m.clippingPlanes !== edges) { clippable(m); m.clippingPlanes = edges; this.done.add(m) }
      o.children.forEach(trim)
    }
    trim(scene)
  }
  /** Leaves all as it was. */
  stop() {
    if (!this.done.size && !edges.length) return
    for (const m of this.done) m.clippingPlanes = null
    this.done.clear()
    this.at = -Infinity
    edges = []
  }
}
