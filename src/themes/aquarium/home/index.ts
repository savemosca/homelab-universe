import places from './places.json'

/** The room where the tank stands, made by art/home. */
export const files = import.meta.glob<string>('./*.{glb,webp}', { query: '?url', import: 'default', eager: true })
export { places }
