import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { fbm, hash } from '../../core/random.ts'
import { reducedMotion } from '../../core/store.ts'

/** Sights of the sky. Each means one thing, so most planets have none. */

const useDispose = <T extends { dispose(): void }>(thing: T): T => {
  useEffect(() => () => thing.dispose(), [thing])
  return thing
}
const vertex = 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'

let moonShape: THREE.BufferGeometry | undefined
function moon() {
  if (moonShape) return moonShape
  const g = new THREE.IcosahedronGeometry(1, 5), p = g.getAttribute('position'), v = new THREE.Vector3(), colors = new Float32Array(p.count * 3), c = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const n = fbm(v.x * 3 + 4, v.y * 3, v.z * 3, 77), pit = Math.max(0, 0.42 - n) * 1.6
    c.set('#e4e0d6').multiplyScalar(0.95 - pit * 2.2).toArray(colors, i * 3)
    v.multiplyScalar(1 - pit * 0.5)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return (moonShape = g.setAttribute('color', new THREE.BufferAttribute(colors, 3)))
}

/** A moon for every GPU of a machine. */
export function Moons({ id, count }: { id: string; count: number }) {
  const all = useRef<THREE.Group>(null), n = Math.min(4, count), turn = useRef(hash(id) % 6)
  useFrame((_, dt) => {
    if (!reducedMotion()) turn.current += Math.min(dt, 0.1) * 0.22
    all.current?.children.forEach((m, i) => {
      const a = -turn.current * (1 - i * 0.12) + (i / n) * Math.PI * 2, r = 1.44 + i * 0.06
      m.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.22, Math.sin(a) * r)
      m.rotation.y = -a
    })
  })
  return <group ref={all} rotation={[0.42, 0, -0.18]}>{Array.from({ length: n }, (_, i) => <mesh key={i} geometry={moon()} scale={0.105 - i * 0.014} raycast={() => null}><meshStandardMaterial vertexColors roughness={0.95} /></mesh>)}</group>
}

/** Rings like those of Saturn, with a band for each network. */
export function Rings({ count, close }: { count: number; close: boolean }) {
  const material = useDispose(useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uBands: { value: 1 }, uTime: { value: 0 } },
    vertexShader: vertex,
    fragmentShader: `uniform float uBands,uTime;varying vec3 vP;
      void main(){float r=length(vP.xy),x=(r-1.24)/.5;if(x<0.||x>1.)discard;float b=x*uBands,i=floor(b),f=fract(b);
        float h=fract(sin(i*12.9898)*43758.5453);float band=smoothstep(.02,.16,f)*smoothstep(.98,.8,f);
        float a=atan(vP.y,vP.x)/6.28318;float run=pow(max(0.,sin((a+h-uTime*(.02+h*.03))*6.28318)),40.);
        vec3 c=mix(vec3(.28,.55,.78),vec3(.93,.84,.68),h);
        gl_FragColor=vec4(c*(.75+h*.35)+run*.7,band*(.42+h*.4));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }), []))
  useFrame(({ clock }) => { material.uniforms.uBands.value = Math.max(1, count); if (!reducedMotion()) material.uniforms.uTime.value = clock.elapsedTime })
  return <mesh rotation={[-1.18, 0.3, 0]} scale={close ? 0.8 : 1} material={material} raycast={() => null}><ringGeometry args={[1.24, 1.74, 96]} /></mesh>
}

/** Lights over the poles of a machine whose CPU works hard. */
export function Aurora({ load }: { load: number }) {
  const material = useDispose(useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uLoad: { value: 0 }, uTime: { value: 0 } },
    vertexShader: vertex,
    fragmentShader: `uniform float uLoad,uTime;varying vec3 vP;
      void main(){vec3 d=normalize(vP);float a=atan(d.x,d.z);float w=.8+.05*sin(a*3.+uTime*.5)+.03*sin(a*7.-uTime*.8);
        float y=abs(d.y),band=smoothstep(w-.07,w,y)*smoothstep(w+.14,w,y);
        float rays=.55+.45*sin(a*38.+sin(a*5.+uTime)*4.);
        vec3 c=mix(vec3(.2,1.,.6),vec3(.75,.35,1.),smoothstep(w,w+.12,y));
        gl_FragColor=vec4(c*band*rays*uLoad*1.5,1.);}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }), []))
  useFrame(({ clock }, dt) => {
    const u = material.uniforms
    u.uLoad.value += (THREE.MathUtils.smoothstep(load, 0.12, 0.6) - u.uLoad.value) * Math.min(1, dt * 2)
    if (!reducedMotion()) u.uTime.value = clock.elapsedTime
  })
  return <mesh material={material} scale={1.13} raycast={() => null}><sphereGeometry args={[1, 64, 32]} /></mesh>
}

/** Glowing matter that circles a place from which nothing returns: apps that would fit nowhere. */
export function Accretion() {
  const material = useDispose(useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: vertex,
    fragmentShader: `uniform float uTime;varying vec3 vP;
      void main(){float r=length(vP.xy),x=(r-1.12)/.7,a=atan(vP.y,vP.x);
        float s=.6+.4*sin(a*3.+r*16.-uTime*2.2)*sin(a*2.-r*7.-uTime*1.3);
        vec3 c=mix(vec3(1.,.86,.6),vec3(.95,.16,.04),smoothstep(0.,.75,x));
        float glow=smoothstep(0.,.05,x)*pow(max(0.,1.-x),1.6);
        gl_FragColor=vec4(c*s*glow*1.9,1.);}`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }), []))
  useFrame(({ clock }) => { if (!reducedMotion()) material.uniforms.uTime.value = clock.elapsedTime })
  return <mesh rotation={[-1.25, 0.22, 0]} material={material} raycast={() => null}><ringGeometry args={[1.12, 1.82, 96]} /></mesh>
}
