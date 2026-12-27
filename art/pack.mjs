// Packs what bake.py made: two models and their pictures, each in a full and a light version.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, simplify, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { copyFileSync, readdirSync } from 'node:fs'
const [from, to] = process.argv.slice(2)
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const all = readdirSync(from).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)), SETS = { table: ['table'], room: all.filter((k) => k !== 'table') }
await Promise.all(Object.entries(SETS).flatMap(([name, parts]) => ['', '-light'].map(async (size) => {
  const doc = await io.read(`${from}/room.glb`)
  for (const n of doc.getRoot().listNodes()) if (parts.includes(n.getName())) n.setExtras({ name: n.getName() }); else n.dispose()
  await doc.transform(prune({ keepAttributes: true }), dedup(), weld())
  if (size && name === 'room') await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 0.5, error: 0.0012 }))
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 16, quantizeTexcoord: 16 }))
  const tris = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((a, p) => a + p.getIndices().getCount() / 3, 0)
  await io.write(`${to}/${name}${size}.glb`, doc); console.log(name + size, tris, 'triangles')
})))
await Promise.all(all.flatMap((k) => [['', k === 'table' ? 2048 : 4096], ['-light', k === 'near' ? 3072 : k === 'table' ? 1536 : 2048]].map(([size, px]) => sharp(`${from}/${k}.png`).resize(px, px, { kernel: 'lanczos3' }).webp({ quality: 82, effort: 5, smartSubsample: true }).toFile(`${to}/${k}${size}.webp`))))
copyFileSync(`${from}/places.json`, `${to}/places.json`)
