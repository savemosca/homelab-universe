import type { ThreeElements } from '@react-three/fiber'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { MODELS, type ModelName, type Slot } from '../../shared/models.ts'

/** A model of whoever runs this, by its parts. `at` is where each object stands in what holds it. */
export interface Swap { whole: THREE.Object3D; parts: Record<string, THREE.Object3D>; at: Record<string, [number, number, number]> }

type List = Partial<Record<ModelName, string>>
let list: Promise<List> | undefined
const kept = new Map<ModelName, Promise<Swap | undefined>>()

export function take(name: ModelName, whole: THREE.Object3D): Swap {
  const { parts: wanted = [] }: Slot = MODELS[name], parts: Swap['parts'] = {}, at: Swap['at'] = {}
  whole.traverse((o) => { if (o.name) at[o.name] ??= [o.position.x, o.position.y, o.position.z] })
  for (const part of wanted) { const o = whole.getObjectByName(part); if (!o) throw new Error(`there is no object called "${part}" in it`); parts[part] = o }
  // One part may hang on another. Each is placed by the scene.
  for (const o of Object.values(parts)) { o.removeFromParent(); o.position.set(0, 0, 0) }
  return { whole, parts, at }
}
async function load(name: ModelName): Promise<Swap | undefined> {
  list ??= fetch('/api/models').then(async (r): Promise<List> => (r.ok ? ((await r.json()) as List) : {}))
  const version = (await list)[name]
  if (!version) return
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')])
  // Pictures inside the file: the policy of the page lets an image read them, but not `fetch`, which the loader would use.
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register((parser) => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'pictures' } })
  return take(name, (await loader.loadAsync(`/api/models/${name}?v=${version}`)).scene)
}
/** The model that replaces ours, `undefined` if there is none, and `null` until that is known. A file that cannot be used changes nothing. */
export function useSwap(name: ModelName) {
  const [swap, setSwap] = useState<Swap | null>()
  const [known, setKnown] = useState(false)
  useEffect(() => {
    let gone = false
    if (!kept.has(name)) kept.set(name, load(name).catch((e: unknown) => { console.warn(`The model "${name}" is not used, ours stays.`, e); return undefined }))
    void kept.get(name)!.then((s) => { if (!gone) { setSwap(s); setKnown(true) } })
    return () => { gone = true }
  }, [name])
  return known ? swap ?? undefined : null
}

/** Materials of the scene that a file can ask for by name: `theme` is lit as everything around it, `lamp` shines and changes with what happens. */
export type Skins = Partial<Record<'theme' | 'lamp', THREE.Material>>
/** One part of the model that replaces ours, or `children`, which is ours. */
export function Piece({ swap, part, skins, children, ...group }: { swap: Swap | null | undefined; part?: string; skins?: Skins; children: ReactNode } & ThreeElements['group']) {
  const { theme, lamp } = skins ?? {}, mine = useMemo(() => {
    const copy = (part ? swap?.parts[part] : swap?.whole)?.clone()
    copy?.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const { name } = o.material as THREE.Material
      if (name === 'lamp' && lamp) o.material = lamp
      // It paints with the colours of the corners.
      else if (name === 'theme' && theme && o.geometry.hasAttribute('color')) o.material = theme
    })
    return copy
  }, [swap, part, theme, lamp])
  return <group {...group}>{mine ? <primitive object={mine} /> : swap === null ? null : children}</group>
}
/** A model in one piece. */
export function Model({ name, ...rest }: { name: ModelName; skins?: Skins; children: ReactNode } & Omit<ThreeElements['group'], 'name'>) {
  return <Piece swap={useSwap(name)} {...rest} />
}
