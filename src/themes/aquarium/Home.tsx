import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { reducedMotion } from '../../core/store.ts'
import { fetchModel } from '../../scene/model.ts'
import { glowTexture } from '../planets/materials.ts'
import type { Bay } from './bay.ts'
import { additive, nothing } from './shared.ts'

const FLAMES = `varying vec2 vP; uniform float uT;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec2 p=vec2(vP.x-.5,vP.y);float w=n(vec2(p.x*7.,p.y*3.-uT*1.9))*.6+n(vec2(p.x*15.+4.,p.y*7.-uT*3.3))*.4;
float tongue=.55+.45*n(vec2(p.x*9.+uT*.35,uT*.8));float f=smoothstep(0.,.5,w*1.25*tongue+.34-p.y*1.05-pow(abs(p.x)*2.,2.2)*.8)*smoothstep(0.,.07,p.y);
gl_FragColor=vec4(mix(vec3(1.,.16,.02),vec3(1.,.78,.3),f*f)*f*1.25,1.);
#include <colorspace_fragment>
}`
const hands = [[0.045, 0.007], [0.064, 0.0045]] as const

interface Parts { frame: THREE.Mesh[]; room: THREE.Mesh[]; fire: THREE.Matrix4; clock: THREE.Matrix4; lamp: THREE.Vector3 }
const drop = (all: THREE.Mesh[]) => { for (const m of all) { m.geometry.dispose(); const it = m.material as THREE.MeshBasicMaterial; it.map?.dispose(); it.dispose() } }

/** The room that art/home made, with the tank on its table. In a real room only the frame of the tank is there. */
export function Home({ bay, metre, ground, place }: { bay: Bay; metre: number; ground: number; place: 'vr' | 'ar' }) {
  const [parts, setParts] = useState<Parts>(), { tank } = bay, vr = place === 'vr'
  useEffect(() => {
    let gone = false, mine: THREE.Mesh[] = []
    const load = async () => {
      const { files, places } = await import('./home/index.ts')
      const [frame, room] = await Promise.all([fetchModel(files, 'table'), vr ? fetchModel(files, 'room') : []])
      mine = [...frame, ...room]
      if (gone) return drop(mine)
      const at = (m: number[]) => new THREE.Matrix4().fromArray(m)
      setParts({ frame, room, fire: at(places.fire), clock: at(places.clock), lamp: new THREE.Vector3().setFromMatrixPosition(at(places.lamp)) })
    }
    // Without it there is still the tank.
    load().catch((e: unknown) => console.warn('The room did not load.', e))
    return () => { gone = true; drop(mine); setParts(undefined) }
  }, [vr])
  const flames = useMemo(() => ({ uT: { value: 0 } }), []), glow = useRef<THREE.Sprite>(null), clock = useRef<THREE.Group>(null)
  useFrame(({ clock: { elapsedTime } }) => {
    const t = reducedMotion() ? 1 : elapsedTime, now = new Date(), m = now.getMinutes() + now.getSeconds() / 60
    flames.uT.value = t % 1000
    if (glow.current) glow.current.material.opacity = 0.3 + 0.05 * Math.sin(t * 7.3) + 0.04 * Math.sin(t * 12.9)
    clock.current?.children.forEach((c, i) => { c.rotation.z = -(i ? m / 60 : ((now.getHours() % 12) + m / 60) / 12) * Math.PI * 2 })
  })
  return (
    <group position={[0, ground, tank.front]} scale={metre}>
      {parts?.frame.map((m) => <primitive key={m.uuid} object={m} raycast={nothing} />)}
      {parts?.room.map((m) => <primitive key={m.uuid} object={m} raycast={nothing} />)}
      {parts && vr && (
        <>
          <group matrix={parts.fire} matrixAutoUpdate={false}>
            <mesh position={[0, 0.06, 0.06]} raycast={nothing}><planeGeometry args={[0.6, 0.5]} /><shaderMaterial transparent depthWrite={false} blending={THREE.AdditiveBlending} uniforms={flames} vertexShader="varying vec2 vP;void main(){vP=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}" fragmentShader={FLAMES} /></mesh>
            <sprite ref={glow} scale={1.3} position={[0, 0.05, 0.3]} raycast={nothing}><spriteMaterial map={glowTexture()} color="#ff7a2a" fog={false} {...additive} /></sprite>
          </group>
          <sprite position={parts.lamp} scale={0.9} raycast={nothing}><spriteMaterial map={glowTexture()} color="#ffb765" opacity={0.25} fog={false} {...additive} /></sprite>
          {/* The clock is right, too. */}
          <group matrix={parts.clock} matrixAutoUpdate={false}>
            <group ref={clock} position={[0, 1.732, 0.126]}>{hands.map(([long, wide], i) => <group key={long}><mesh position={[0, long / 2 - 0.006, i * 0.001]} raycast={nothing}><planeGeometry args={[wide, long]} /><meshBasicMaterial color="#15100c" fog={false} /></mesh></group>)}</group>
          </group>
        </>
      )}
      {/* What the front glass gives back of the lamps. */}
      <mesh position={[0, 1.23, 0.003]} raycast={nothing}><planeGeometry args={[1.5, 0.86]} /><shaderMaterial transparent depthWrite={false} blending={THREE.AdditiveBlending} vertexShader="varying vec2 vP;void main(){vP=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}" fragmentShader={'varying vec2 vP;void main(){float x=vP.x+vP.y*.45;float s=smoothstep(.2,.24,x)*smoothstep(.42,.38,x)+.5*smoothstep(.46,.47,x)*smoothstep(.52,.51,x);gl_FragColor=vec4(vec3(.5,.8,.9)*s*.03*vP.y,1.);\n#include <colorspace_fragment>\n}'} /></mesh>
    </group>
  )
}
