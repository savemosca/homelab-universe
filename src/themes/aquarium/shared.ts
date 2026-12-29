import { Vector3 } from 'three'
import { useEffect } from 'react'
import * as THREE from 'three'
import { reducedMotion } from '../../core/store.ts'
import { alloy, coral, ground, halved, stone, veil, weed } from './water.ts'

export const CORAL = '#ff9d7c', LIME = '#d9ff6a', RED = '#ff4a2a', AMBER = '#ffb038'
export const ease = (rate: number, dt: number) => (reducedMotion() ? 1 : 1 - Math.exp(-rate * Math.min(dt, 0.1)))
export const useDispose = <T extends { dispose(): void } | undefined>(thing: T): T => {
  useEffect(() => () => thing?.dispose(), [thing])
  return thing
}
/** Where a shoal is and how large, for whoever goes there. */
export const places = new Map<string, { position: THREE.Vector3; scale: number }>()
/** How far each has turned. Its animals read it, so that all turn as one. */
export const turned = new Map<string, number>()
export const nothing = () => null
/** One of each for the whole bay. */
export const rocky = ground(), leafy = weed(), hiding = veil(), metal = alloy(), /** Large enough to hide a shoal. */ cliff = stone(), reef = coral(), cliffs = halved(stone), reefs = halved(coral)
export const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const
export const bubble = new THREE.IcosahedronGeometry(1, 1), plane = new THREE.PlaneGeometry(1, 1)
/** Air under water: clear, with a bright edge. */
export const air = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `varying vec3 vN,vV;void main(){vec4 p=vec4(position,1.);vec3 n=normal;
    #ifdef USE_INSTANCING
    p=instanceMatrix*p;n=mat3(instanceMatrix)*n;
    #endif
    vN=normalMatrix*n;vN/=max(1e-9,length(vN));vec4 m=modelViewMatrix*p;vV=normalize(-m.xyz);gl_Position=projectionMatrix*m;}`,
  fragmentShader: `varying vec3 vN,vV;vec3 unit(vec3 v){return v/max(1e-6,length(v));}void main(){float d=clamp(dot(unit(vN),vV),0.,1.),r=pow(1.-d,2.);float s=pow(clamp(dot(unit(vN),normalize(vec3(-.4,.8,.5))),0.,1.),18.);
    gl_FragColor=vec4(vec3(.5,.9,1.)*(r*.9+.08)+s*.9,1.);
    #include <colorspace_fragment>
  }`,
})
/** Shoals that somebody points at. */
export const aimed = new Set<string>()
/** How far along its route each shoal is, and how close it keeps together, from 0 to 1. Those that one looks at gather. */
export const heads = new Map<string, number>(), gathered = new Map<string, number>()
/** The shoals that keep out of the city, see `before` in `course.ts`. */
export const outside = new Set<string>()
/** How much room the way of each shoal has where it is, and everybody who swims, as spheres, so that nobody goes through anybody. */
export const rooms = new Map<string, number>(), bodies = new Map<string, { at: Vector3; r: number }>()
