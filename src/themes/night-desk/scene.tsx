import { Bloom, ChromaticAberration, EffectComposer, Vignette } from '@react-three/postprocessing'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Rect } from '../../core/layout.ts'
import { reducedMotion, useStore } from '../../core/store.ts'
import type { ThemeScene } from '../types.ts'
import { SignalTear } from './signal.ts'

/** The dark table: points of light that give the empty floor a scale. */
function Backdrop({ bounds }: { bounds: Rect }) {
  const g = useMemo(() => {
    const p: number[] = []
    const nx = Math.ceil(bounds.w / 3) + 16, nz = Math.ceil(bounds.d / 3) + 14
    for (let i = -nx; i <= nx; i++) for (let j = -nz; j <= nz; j++) p.push(bounds.x + i * 1.8, -1.3, bounds.z + j * 1.8)
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  }, [bounds])
  useEffect(() => () => g.dispose(), [g])
  return (
    <>
      <points geometry={g}><pointsMaterial color="#2c4548" size={1.6} sizeAttenuation={false} /></points>
      {/* The desk lamp. */}
      <pointLight position={[bounds.x - bounds.w * 0.55, 26, bounds.z - bounds.d * 0.5]} color="#ffb869" intensity={2600} decay={2} />
    </>
  )
}

const fringe = new THREE.Vector2(0.0011, 0.0004), none = new THREE.Vector2(0, 0)

function Effects() {
  const crt = useStore((s) => s.crt)
  const tear = useMemo(() => new SignalTear(), [])
  useEffect(() => () => tear.dispose(), [tear])
  // A simulated failure is a power cut: the picture loses sync for a moment.
  useEffect(() => useStore.subscribe((now, before) => {
    if (now.crt && !reducedMotion() && now.impact?.source.id !== before.impact?.source.id) tear.start()
  }), [tear])
  return (
    <EffectComposer multisampling={4}>
      <Bloom intensity={0.55} luminanceThreshold={0.86} luminanceSmoothing={0.2} mipmapBlur radius={0.6} />
      <ChromaticAberration offset={crt ? fringe : none} radialModulation modulationOffset={0.3} />
      <primitive object={tear} />
      <Vignette offset={0.2} darkness={0.5} />
    </EffectComposer>
  )
}

export default { Backdrop, Effects } satisfies ThemeScene
