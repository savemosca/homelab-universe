import { open, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { isModel, MODELS, type ModelName } from '../shared/models.ts'

/** More than any screen on the wall should have to load. */
const MOST = 32 * 1024 * 1024
/** One folder for everybody who looks: `keeper.glb` there takes the place of the keeper. */
const folder = () => process.env.MODELS_DIR || 'config/models'
const fileOf = (name: ModelName) => join(folder(), `${name}.glb`)

/** Files that are there and were refused, and why. */
const unusable = new Map<ModelName, string>(), told = new Map<ModelName, string>()
/** Which version there is of a model, or nothing if it cannot be used. */
async function version(name: ModelName) {
  const path = fileOf(name)
  unusable.delete(name)
  try {
    const { size, mtimeMs } = await stat(path)
    if (size > MOST) throw new Error(`larger than ${MOST / 1024 / 1024} MB`)
    const file = await open(path)
    try {
      const { buffer } = await file.read(Buffer.alloc(4), 0, 4, 0)
      if (buffer.toString('latin1') !== 'glTF') throw new Error('not a .glb file')
    } finally { await file.close() }
    return `${size.toString(36)}-${Math.round(mtimeMs).toString(36)}`
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
    const why = (error as NodeJS.ErrnoException).code ?? (error as Error).message
    // Asked for again and again, told once.
    if (told.get(name) !== why) console.warn(`Model ${path} is not used: ${why}`)
    told.set(name, why); unusable.set(name, why)
  }
}

/** The models that are replaced, each with its version. Read each time, so that a new file needs no restart. */
export async function replaced(): Promise<Partial<Record<ModelName, string>>> {
  const all = await Promise.all((Object.keys(MODELS) as ModelName[]).map(async (name) => [name, await version(name)] as const))
  return Object.fromEntries(all.filter(([, v]) => v))
}
/** Only names of the catalogue become a path. */
export const modelFile = async (name: string) => (isModel(name) && (await version(name)) ? readFile(fileOf(name)) : undefined)
/** Every model that can be replaced, and what became of the file for it. */
export async function modelStates() { const mine = await replaced(); return (Object.keys(MODELS) as ModelName[]).map((name) => ({ name, what: MODELS[name].what, replaced: !!mine[name], ...(unusable.has(name) && { trouble: unusable.get(name) }) })) }
