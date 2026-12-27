import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Air } from '../../../shared/rules/daylight.ts'
import type { Rect } from '../../core/layout.ts'
import { reducedMotion, useStore } from '../../core/store.ts'
import { SEA } from '../../scene/world.ts'
import type { ThemeScene } from '../types.ts'
import { Effects } from '../crt/Effects.tsx'

/** Water in facets, under the moon or the sun. It fades to the background before its edge can be seen. */
function Backdrop({ bounds, air }: { bounds: Rect; air?: Air }) {
  const reach = Math.max(bounds.w, bounds.d), daylight = useStore((s) => s.daylight)
  const material = useMemo(() => new THREE.ShaderMaterial({
    clipping: true,
    uniforms: { uTime: { value: 0 }, uReach: { value: 1 }, uLean: { value: -1 }, uDay: { value: 0 }, uDeep: { value: new THREE.Color('#0d2740') }, uShallow: { value: new THREE.Color('#184057') }, uFar: { value: new THREE.Color('#050b1a') } },
    vertexShader: `uniform float uTime; varying vec3 vP; varying vec2 vC;
      #include <clipping_planes_pars_vertex>
      void main(){ vec3 p=position; vec3 w=(modelMatrix*vec4(p,1.)).xyz;
        float n=fract(sin(dot(floor(w.xz*3.),vec2(12.9898,78.233)))*43758.5453);
        w.y+=sin(w.x*.35+uTime*.7+n*2.)*.13+cos(w.z*.42-uTime*.55+n*3.)*.13;
        w.x+=(n-.5)*1.1; vP=w; vC=p.xz; vec4 mvPosition=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `uniform float uReach,uLean,uDay,uTime; uniform vec3 uDeep,uShallow,uFar; varying vec3 vP; varying vec2 vC;
      #include <clipping_planes_pars_fragment>
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float cloud(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){
        #include <clipping_planes_fragment>
        vec3 n=normalize(cross(dFdx(vP),dFdy(vP))); if(n.y<0.) n=-n;
        vec3 v=normalize(cameraPosition-vP), moon=normalize(vec3(.35*uLean,.62,-.7));
        float glint=pow(max(dot(reflect(-moon,n),v),0.),26.);
        float slope=clamp((n.x*.8-n.z*.6)*1.5+.5,0.,1.);
        vec3 c=mix(uDeep,uShallow,slope)+vec3(.35,.55,.75)*glint*.16;
        // Shadows of clouds, by day: they only darken the water, so names over it stay as clear.
        vec2 q=vP.xz*.085+vec2(uTime*.012,uTime*.005); c*=1.-.38*uDay*smoothstep(.5,.75,cloud(q)*.68+cloud(q*2.3+7.)*.32);
        gl_FragColor=vec4(mix(c,uFar,smoothstep(.55,1.25,length(vC)/uReach)),1.);
        #include <colorspace_fragment>
      }`,
  }), [])
  useEffect(() => { const u = material.uniforms; u.uLean.value = air?.lean ?? -1; u.uDay.value = daylight ? 1 - (air?.night ?? 1) : 0; if (air?.sea) { u.uDeep.value.set(air.sea[0]); u.uShallow.value.set(air.sea[1]); u.uFar.value.set(air.background) } }, [material, air, daylight])
  useEffect(() => { material.uniforms.uReach.value = reach }, [material, reach])
  useEffect(() => () => material.dispose(), [material])
  const geometry = useMemo(() => new THREE.PlaneGeometry(reach * 3, reach * 3, 130, 130).rotateX(-Math.PI / 2), [reach])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ clock }) => { if (!reducedMotion()) material.uniforms.uTime.value = clock.elapsedTime })
  return <mesh geometry={geometry} material={material} position={[bounds.x, SEA, bounds.z]} />
}

export default { Backdrop, Effects: () => <Effects /> } satisfies ThemeScene
