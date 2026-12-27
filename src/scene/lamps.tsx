import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { reducedMotion, useStore } from '../core/store.ts'
import { GROUND, lampsAround } from './world.ts'

/** Light lying on the ground. Weak on purpose: names and signs are read across it. */
export const pool = (color: string) => new THREE.ShaderMaterial({
  uniforms: { uPower: { value: 0 }, uColor: { value: new THREE.Color(color) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, clipping: true,
  vertexShader: 'varying vec2 vP;\n#include <clipping_planes_pars_vertex>\nvoid main(){vP=uv*2.-1.;vec4 mvPosition=modelViewMatrix*instanceMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;\n#include <clipping_planes_vertex>\n}',
  fragmentShader: 'uniform float uPower;uniform vec3 uColor;varying vec2 vP;\n#include <clipping_planes_pars_fragment>\nvoid main(){\n#include <clipping_planes_fragment>\nfloat r=length(vP);float g=exp(-r*r*3.5)*(1.-smoothstep(.7,1.,r));gl_FragColor=vec4(uColor*g*uPower,1.);\n#include <colorspace_fragment>\n}',
})
const flat = new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2)
const post = new THREE.CylinderGeometry(0.018, 0.026, 0.46, 5).translate(0, 0.23, 0), head = new THREE.SphereGeometry(0.05, 8, 6).translate(0, 0.48, 0)
const dummy = new THREE.Object3D(), OFF = new THREE.Color('#39435c'), ON = new THREE.Color('#ffe2ae')

export function StreetLamps({ w, d, night, dead }: { w: number; d: number; night: number; dead: boolean }) {
  const spots = useMemo(() => lampsAround(w, d), [w, d]), daylight = useStore((s) => s.daylight)
  const light = useMemo(() => pool('#ffb765'), []), bulb = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), [])
  useEffect(() => () => { light.dispose(); bulb.dispose() }, [light, bulb])
  const all = useRef<THREE.Group>(null), now = useRef(0)
  useLayoutEffect(() => {
    for (const m of (all.current?.children ?? []) as THREE.InstancedMesh[]) {
      spots.forEach(([x, z], i) => { dummy.position.set(x, 0, z); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix) })
      m.instanceMatrix.needsUpdate = true
    }
  }, [spots, daylight])
  useFrame((_, dt) => {
    const want = dead ? 0 : night
    now.current += (want - now.current) * (reducedMotion() ? 1 : 1 - Math.exp(-2.5 * Math.min(dt, 0.1)))
    light.uniforms.uPower.value = now.current * 0.3
    bulb.color.copy(OFF).lerp(ON, now.current)
  })
  if (!daylight) return null
  return (
    <group key={spots.length} ref={all} position={[0, GROUND + 0.03, 0]}>
      <instancedMesh args={[flat, light, spots.length]} frustumCulled={false} raycast={() => null} />
      <instancedMesh args={[post, undefined, spots.length]} frustumCulled={false} raycast={() => null}><meshStandardMaterial color="#56617c" roughness={0.8} /></instancedMesh>
      <instancedMesh userData={{ lamp: light }} args={[head, bulb, spots.length]} frustumCulled={false} raycast={() => null} />
    </group>
  )
}
