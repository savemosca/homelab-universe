import * as THREE from 'three'

const known = new Map<string, THREE.Color>()
/** The colour a text stands for, read once: to read it anew for every building at every picture is what a slow tablet spends much of its time on. Shared, so only to be copied from. */
export const paint = (text: string): Readonly<THREE.Color> => {
  let c = known.get(text)
  if (!c) known.set(text, (c = new THREE.Color(text)))
  return c
}
