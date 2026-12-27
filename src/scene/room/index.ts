import type { Hall } from '../../themes/types.ts'
import places from './places.json'

/** The hall of the sixties, made by art/room. */
export default { files: import.meta.glob<string>('./*.{glb,webp}', { query: '?url', import: 'default', eager: true }), places } satisfies Hall
