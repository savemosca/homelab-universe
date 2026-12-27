import * as THREE from 'three'
import type { Hall } from '../themes/types.ts'

/** Places made in Blender by art/, with their light painted on. */
/** A headset that is its own computer gets fewer triangles and smaller pictures. */
const light = () => /Quest|OculusBrowser|Android|Mobile|Pico/i.test(navigator.userAgent)

export const plain = (more: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ toneMapped: false, fog: false, ...more })

/** Fetches one model and its pictures. Each mesh is called as its picture. */
export async function fetchModel(files: Hall['files'], name: string, color = '#ffffff') {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')])
  const size = light() ? '-light' : '', url = (file: string) => files[`./${file}`]
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url(`${name}${size}.glb`))
  scene.updateMatrixWorld(true)
  const found: THREE.Mesh[] = []
  scene.traverse((o) => { if (o instanceof THREE.Mesh) found.push(o) })
  return Promise.all(found.map(async (o) => {
    const picture = await new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).loadAsync(url(`${o.userData.name ?? o.name}${size}.webp`))
    const map = new THREE.Texture(picture)
    map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true
    // Packed numbers become metres here, as the foot of the table is made to measure.
    const packed = o.geometry.attributes.position, at = new Float32Array(packed.count * 3), p = new THREE.Vector3()
    for (let i = 0; i < packed.count; i++) p.fromBufferAttribute(packed, i).applyMatrix4(o.matrixWorld).toArray(at, i * 3)
    o.geometry.setAttribute('position', new THREE.BufferAttribute(at, 3))
    ;(o.material as THREE.Material).dispose()
    const mesh = new THREE.Mesh(o.geometry, plain({ map, color, side: THREE.DoubleSide }))
    // It is all round whoever wears the headset, and what it was packed in says nothing of its size.
    mesh.frustumCulled = false
    return mesh
  }))
}
