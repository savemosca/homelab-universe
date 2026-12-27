import { describe, expect, it } from 'vitest'
import { themes } from './index.ts'

/** What every theme has to keep, so that it can be worn. docs/headsets.md says why. */
const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const HEX = /^#[0-9a-f]{6}$/i
const sources = Object.entries(import.meta.glob<string>(['./*/*.{ts,tsx}', '!./*/*.test.ts', '!./*/Intro.tsx', '../scene/*.{ts,tsx}', '!../scene/*.test.ts', '!../scene/shared.tsx'], { query: '?raw', import: 'default', eager: true }))

describe.each(themes.map((t) => [t.id, t] as const))('%s in a headset', (_, { vars, place }) => {
  it('has names that can be read on the glass of the table', () => {
    for (const name of ['--ink', '--dim', '--accent'] as const) expect(contrast(vars[name], vars['--bg']), name).toBeGreaterThanOrEqual(4.5)
  })
  it('has keys whose words can be read', () => { if (place?.keys) expect(contrast(vars['--ink'], place.keys)).toBeGreaterThanOrEqual(4.5) })
  it('says where one is, if it has a place', () => { if (place) expect(place.name && place.note).toBeTruthy() })
  it('gives colours as #rrggbb, and leaves the room light enough', () => {
    for (const c of [vars['--bg'], place?.light, place?.keys, place?.frames]) if (c) expect(c).toMatch(HEX)
    if (place?.light) expect(light(place.light)).toBeGreaterThan(0.4)
  })
  it('has a room with all its files, if it brings one', async () => {
    if (!place?.hall) return
    const { files, places } = (await place.hall()).default
    for (const f of ['room.glb', 'room-light.glb', 'table.glb', 'table-light.glb']) expect(Object.keys(files)).toContain(`./${f}`)
    for (const m of [places.screens, places.boards, places.clocks, places.reels, places.sign && [places.sign]].flatMap((x) => x ?? [])) expect(m).toHaveLength(16)
  })
})

describe.each(sources)('%s', (_, code) => {
  it('writes names with Label, as Html is not seen in a headset', () => expect(code).not.toMatch(/import\s*{[^}]*\bHtml\b[^}]*}\s*from '@react-three\/drei'/))
  // Those that are smaller from afar belong to a thing. Stars are as many pixels wherever they are.
  it('sizes points of light by the headset, not by the window', () => { if (/gl_PointSize\s*=[^;]*\/\s*-/.test(code)) expect(code).not.toMatch(/getPixelRatio/) })
  it('gives points of light a scale', () => { if (/gl_PointSize/.test(code)) expect(/uScale/.test(code), 'uScale, from dotScale').toBe(true) })
  it('does not take a size from the model alone', () => expect(code.replace(/^THREE\.ShaderLib.*$/m, '')).not.toMatch(/length\s*\(\s*modelMatrix/))
})

/** A world of its own says two things that a city says for it. */
const worlds = Object.entries(import.meta.glob<string>('./*/scene.tsx', { query: '?raw', import: 'default', eager: true })).filter(([, code]) => /export default {\s*World/.test(code))
describe.each(worlds)('the world of %s', (_, code) => {
  it('makes way for the real room in AR', () => expect(code).toMatch(/useIndoors\(\)/))
  it('frames with CameraRig, by which the table is set', () => expect(code).toMatch(/<CameraRig/))
})
