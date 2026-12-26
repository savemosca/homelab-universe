import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Rect } from '../../core/layout.ts'
import { reducedMotion } from '../../core/store.ts'
import { SEA } from '../../scene/world.ts'
import type { ThemeScene } from '../types.ts'
import { Effects } from '../crt/Effects.tsx'

/** Moonlit water in facets. It fades to the background before its edge can be seen. */
function Backdrop({ bounds }: { bounds: Rect }) {
  const reach = Math.max(bounds.w, bounds.d)
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uReach: { value: 1 } },
    vertexShader: `uniform float uTime; varying vec3 vP; varying vec2 vC;
      void main(){ vec3 p=position; vec3 w=(modelMatrix*vec4(p,1.)).xyz;
        float n=fract(sin(dot(floor(w.xz*3.),vec2(12.9898,78.233)))*43758.5453);
        w.y+=sin(w.x*.35+uTime*.7+n*2.)*.13+cos(w.z*.42-uTime*.55+n*3.)*.13;
        w.x+=(n-.5)*1.1; vP=w; vC=p.xz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform float uReach; varying vec3 vP; varying vec2 vC;
      void main(){ vec3 n=normalize(cross(dFdx(vP),dFdy(vP))); if(n.y<0.) n=-n;
        vec3 v=normalize(cameraPosition-vP), moon=normalize(vec3(-.35,.62,-.7));
        float glint=pow(max(dot(reflect(-moon,n),v),0.),26.);
        float slope=clamp((n.x*.8-n.z*.6)*1.5+.5,0.,1.);
        vec3 c=mix(vec3(.004,.02,.052),vec3(.009,.052,.095),slope)+vec3(.35,.55,.75)*glint*.16;
        gl_FragColor=vec4(mix(c,vec3(.0015,.0033,.0103),smoothstep(.55,1.25,length(vC)/uReach)),1.);
        #include <colorspace_fragment>
      }`,
  }), [])
  useEffect(() => { material.uniforms.uReach.value = reach }, [material, reach])
  useEffect(() => () => material.dispose(), [material])
  const geometry = useMemo(() => new THREE.PlaneGeometry(reach * 3, reach * 3, 130, 130).rotateX(-Math.PI / 2), [reach])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(({ clock }) => { if (!reducedMotion()) material.uniforms.uTime.value = clock.elapsedTime })
  return <mesh geometry={geometry} material={material} position={[bounds.x, SEA, bounds.z]} />
}

export default { Backdrop, Effects: () => <Effects /> } satisfies ThemeScene
