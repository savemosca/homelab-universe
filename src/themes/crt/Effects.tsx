import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { useHeadset } from '../../core/headset.ts'
import { reducedMotion, useStore } from '../../core/store.ts'
import { picture } from '../../scene/Picture.ts'
import { glass, Tube } from './signal.ts'

/** Glow, and the old tube the picture is shown on. Without them the picture goes straight to the window, or to a headset: they know one eye only. */
export function Effects(props: { bloom?: number; threshold?: number }) {
  const light = useStore((s) => s.light), worn = useHeadset((s) => !!s.on)
  return light || worn ? null : <Glass {...props} />
}

function Glass({ bloom = 0.8, threshold = 0.7 }: { bloom?: number; threshold?: number }) {
  const crt = useStore((s) => s.crt), dpr = useThree((s) => s.viewport.dpr)
  const tube = useMemo(() => new Tube(), [])
  useEffect(() => () => tube.dispose(), [tube])
  useEffect(() => {
    glass.on = tube.on = crt
    tube.still = reducedMotion()
    return () => { glass.on = false }
  }, [tube, crt])
  // A simulated failure is a power cut: the picture loses sync for a moment.
  useEffect(() => useStore.subscribe((now, before) => {
    if (now.crt && !reducedMotion() && now.impact?.source.id !== before.impact?.source.id) tube.start()
  }), [tube])
  return (
    <EffectComposer key={dpr} multisampling={4} renderPass={picture}>
      <Bloom intensity={bloom} luminanceThreshold={threshold} luminanceSmoothing={0.25} mipmapBlur radius={0.65} />
      <primitive object={tube} />
    </EffectComposer>
  )
}
