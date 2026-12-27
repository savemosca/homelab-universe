import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Air } from '../../../shared/rules/daylight.ts'
import type { Rect } from '../../core/layout.ts'
import type { ThemeScene } from '../types.ts'

/** Drafting paper. */
function Backdrop({ bounds, air }: { bounds: Rect; air?: Air }) {
  const night = air?.night ?? 0, size = Math.max(bounds.w, bounds.d) * 1.9
  // The lamp on the table. It makes the paper lighter, never darker: ink stays ink.
  const lamp = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uPower: { value: 0 } }, transparent: true, depthWrite: false, clipping: true,
    vertexShader: 'varying vec2 vP;\n#include <clipping_planes_pars_vertex>\nvoid main(){vP=uv*2.-1.;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;\n#include <clipping_planes_vertex>\n}',
    fragmentShader: 'uniform float uPower;varying vec2 vP;\n#include <clipping_planes_pars_fragment>\nvoid main(){\n#include <clipping_planes_fragment>\ngl_FragColor=vec4(1.,.955,.85,uPower*(1.-smoothstep(.15,1.,length(vP))));\n#include <colorspace_fragment>\n}',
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

export default { Backdrop, Effects: () => null } satisfies ThemeScene
