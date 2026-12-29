import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useSky } from '../../core/sky.ts'
import { reducedMotion, useStore } from '../../core/store.ts'
import { slack } from '../../scene/shared.tsx'
import { shapeOf } from './animals.ts'
import type { Bay } from './bay.ts'
import { dolphin } from './creatures.ts'
import { DROPS, drop, leap, LASTS, pause } from './leap.ts'
import { bubble, nothing } from './shared.ts'
import { skin } from './water.ts'

/** Those that really leap out of the sea. None of them is an app: they pass far off, before the lighthouse. */
const WHO = [{ shape: () => shapeOf('sword'), size: 6.5, color: '#5f7f9c', roll: 0.5 }, { shape: dolphin, size: 6.5, color: '#8fb6d0', roll: 0.2 }, { shape: () => shapeOf('manta'), size: 7.5, color: '#4d626b', roll: 0.9 }]
/** Dolphins come in twos, the second a little later and further off. */
const CAST = [{ who: 0, late: 0 }, { who: 1, late: 0 }, { who: 1, late: 0.55 }, { who: 2, late: 0 }], LATEST = 0.55
const dummy = new THREE.Object3D(), asked = new URLSearchParams(location.search).get('sky') === 'leap'

/** Now and then one of them leaps, once. Between two leaps nothing is drawn. */
export function Leaps({ bay }: { bay: Bay }) {
  const all = useRef<THREE.Group>(null), spray = useRef<THREE.InstancedMesh>(null), skins = useMemo(() => CAST.map(({ who }) => { const s = skin(); s.material.color.set(WHO[who].color); s.material.emissive.setScalar(0.2); return s }), [])
  const next = useRef({ at: -1, who: Math.floor(Math.random() * WHO.length), x: 0, way: 1 })
  useEffect(() => () => skins.forEach((s) => s.material.dispose()), [skins])
  useFrame(({ clock }) => {
    const g = all.current, drops = spray.current, n = next.current, now = clock.elapsedTime
    if (!g || !drops) return
    const aim = (wait: number) => { n.at = now + wait; n.who = (n.who + 1) % WHO.length; n.way = Math.random() < 0.5 ? 1 : -1; n.x = (Math.random() - 0.5) * bay.half.x * 0.9 }
    if (n.at < 0) aim(asked ? 6 : 40 + Math.random() * 60)
    const t = now - n.at, on = t >= 0 && t < LASTS + LATEST && !reducedMotion() && useStore.getState().phase !== 'intro'
    if (t >= LASTS + LATEST) aim(pause(Math.random()))
    g.visible = on
    if (!on) return
    const top = bay.tank.top, z = bay.tank.back + 25
    CAST.forEach(({ who, late }, i) => {
      const m = g.children[i], w = WHO[who], own = t - late, p = leap(own)
      m.visible = who === n.who && own > 0 && own < LASTS
      if (!m.visible) return
      m.position.set(n.x + n.way * (p.along - late * 5), top + p.up, z - late * 6); m.rotation.set(-p.pitch, (n.way * Math.PI) / 2, w.roll * Math.sin((own / LASTS) * Math.PI), 'YXZ'); m.scale.setScalar(Math.max(0.001, w.size * p.size))
      skins[i].uniforms.uPhase.value = now * 5
    })
    // A little spray where it leaves the water, and where it comes back.
    for (let i = 0; i < DROPS; i++) { const d = drop(i, t); dummy.position.set(n.x + n.way * d.along, top + d.up, z + d.off); dummy.scale.setScalar(d.size); dummy.updateMatrix(); drops.setMatrixAt(i, dummy.matrix) }
    drops.instanceMatrix.needsUpdate = true
  })
  return <group ref={all} visible={false}>
    {CAST.map(({ who }, i) => <mesh key={i} geometry={WHO[who].shape()} material={skins[i].material} frustumCulled={false} onClick={(e) => { if (e.delta < slack()) { e.stopPropagation(); useSky.getState().say('Just because it can') } }} />)}
    <instancedMesh ref={spray} args={[bubble, undefined, DROPS]} frustumCulled={false} raycast={nothing}><meshBasicMaterial color="#d8f4fa" fog={false} /></instancedMesh>
  </group>
}
