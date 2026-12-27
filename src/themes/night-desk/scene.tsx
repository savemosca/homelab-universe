import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Air } from '../../../shared/rules/daylight.ts'
import type { Rect } from '../../core/layout.ts'
import { castsRays, reducedMotion, useStore } from '../../core/store.ts'
import { lit } from '../../scene/rays/live.ts'
import { SEA, waterGlsl, wavesGlsl } from '../../scene/world.ts'
import type { ThemeScene } from '../types.ts'
import { Effects } from '../crt/Effects.tsx'

/** The waves of the shader below, held still: a photo needs them as a shape. */
function swell(flat: THREE.BufferGeometry, x: number, z: number, t: number) {
  const g = flat.clone(), p = g.getAttribute('position'), fract = (n: number) => n - Math.floor(n)
  for (let i = 0; i < p.count; i++) {
    const wx = p.getX(i) + x, wz = p.getZ(i) + z, n = fract(Math.sin(Math.floor(wx * 3) * 12.9898 + Math.floor(wz * 3) * 78.233) * 43758.5453)
    p.setXYZ(i, p.getX(i) + (n - 0.5) * 1.1, Math.sin(wx * 0.35 + t * 0.7 + n * 2) * 0.13 + Math.cos(wz * 0.42 - t * 0.55 + n * 3) * 0.13, p.getZ(i))
  }
  return g
}

/** Water in facets, under the moon or the sun. It fades to the background before its edge can be seen. */
function Backdrop({ bounds, air }: { bounds: Rect; air?: Air }) {
  const reach = Math.max(bounds.w, bounds.d), daylight = useStore((s) => s.daylight), rays = useStore(castsRays)
  const material = useMemo(() => new THREE.ShaderMaterial({
    clipping: true,
    uniforms: { ...(rays ? lit : {}), uTime: { value: 0 }, uReach: { value: 1 }, uLean: { value: -1 }, uDay: { value: 0 }, uDeep: { value: new THREE.Color('#0d2740') }, uShallow: { value: new THREE.Color('#184057') }, uFar: { value: new THREE.Color('#050b1a') } },
    vertexShader: `${wavesGlsl} varying vec3 vP; varying vec2 vC;
      #include <clipping_planes_pars_vertex>
      void main(){ vP=waves((modelMatrix*vec4(position,1.)).xyz); vC=position.xz; vec4 mvPosition=viewMatrix*vec4(vP,1.); gl_Position=projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
      }`,
    // With rays, islands and lit windows stand in the water, and their shadows lie on it.
    defines: rays ? { RAYS: '' } : {},
    fragmentShader: `${waterGlsl} varying vec3 vP; varying vec2 vC;
      #ifdef RAYS
      uniform float tOn; uniform vec2 tSize; uniform sampler2D tSea;
      #endif
      #include <clipping_planes_pars_fragment>
      void main(){
        #include <clipping_planes_fragment>
        vec3 n=normalize(cross(dFdx(vP),dFdy(vP))); if(n.y<0.) n=-n;
        vec3 v=normalize(cameraPosition-vP);
        vec3 c=water(vP,n,v); float away=farOut(vC);
        #ifdef RAYS
        if(tOn>.5){ vec4 seen=texture2D(tSea,gl_FragCoord.xy/tSize); c=c*seen.a+seen.rgb; }
        #endif
        gl_FragColor=vec4(mix(c,uFar,away),1.);
        #include <colorspace_fragment>
      }`,
  }), [rays])
  useEffect(() => { const u = material.uniforms; u.uLean.value = air?.lean ?? -1; u.uDay.value = daylight ? 1 - (air?.night ?? 1) : 0; if (air?.sea) { u.uDeep.value.set(air.sea[0]); u.uShallow.value.set(air.sea[1]); u.uFar.value.set(air.background) } }, [material, air, daylight])
  useEffect(() => { material.uniforms.uReach.value = reach }, [material, reach])
  useEffect(() => () => material.dispose(), [material])
  const geometry = useMemo(() => new THREE.PlaneGeometry(reach * 3, reach * 3, 130, 130).rotateX(-Math.PI / 2), [reach])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ clock }) => { if (!reducedMotion()) material.uniforms.uTime.value = clock.elapsedTime })
  const water = useMemo(() => ({ material, shape: () => swell(geometry, bounds.x, bounds.z, material.uniforms.uTime.value as number) }), [geometry, material, bounds.x, bounds.z])
  return <mesh geometry={geometry} material={material} position={[bounds.x, SEA, bounds.z]} userData={{ water }} />
}

export default { Backdrop, Effects: () => <Effects /> } satisfies ThemeScene
