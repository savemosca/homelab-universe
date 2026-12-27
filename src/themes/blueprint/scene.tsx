import { useThree } from '@react-three/fiber'
import { EffectComposer } from '@react-three/postprocessing'
import { Effect } from 'postprocessing'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Air } from '../../../shared/rules/daylight.ts'
import type { Rect } from '../../core/layout.ts'
import { useHeadset } from '../../core/headset.ts'
import { useStore } from '../../core/store.ts'
import { picture } from '../../scene/Picture.ts'
import type { ThemeScene } from '../types.ts'

/** Drafting paper. */
function Backdrop({ bounds, air }: { bounds: Rect; air?: Air }) {
  const night = air?.night ?? 0, size = Math.max(bounds.w, bounds.d) * 1.9
  // The lamp on the table. It makes the paper lighter, never darker: ink stays ink.
  const lamp = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uPower: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP;void main(){vP=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float uPower;varying vec2 vP;void main(){gl_FragColor=vec4(1.,.955,.85,uPower*(1.-smoothstep(.15,1.,length(vP))));\n#include <colorspace_fragment>\n}',
  }), [])
  useEffect(() => { lamp.uniforms.uPower.value = night * 0.75 }, [lamp, night])
  useEffect(() => () => lamp.dispose(), [lamp])
  return (
    <>
      <gridHelper args={[320, 160, '#a9c0de', '#d3dfed']} position={[bounds.x, -1.9, bounds.z]} />
      {night > 0 && <mesh material={lamp} rotation={[-Math.PI / 2, 0, 0]} position={[bounds.x, -1.95, bounds.z]} raycast={() => null}><planeGeometry args={[size, size]} /></mesh>}
    </>
  )
}

/** Only for rays: shadows are washed in with thin ink. Otherwise the drawing goes straight to the window. */
function Effects() {
  const on = useStore((s) => !s.light && (s.rays || s.photo !== undefined)), worn = useHeadset((s) => !!s.on), dpr = useThree((s) => s.viewport.dpr)
  const plain = useMemo(() => new Effect('Plain', 'void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){outputColor=inputColor;}'), [])
  return on && !worn ? <EffectComposer key={dpr} multisampling={4} renderPass={picture}><primitive object={plain} /></EffectComposer> : null
}

export default { Backdrop, Effects } satisfies ThemeScene
