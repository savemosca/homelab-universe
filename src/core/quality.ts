/**
 * How much is drawn. `full` shows everything; `light` shows the same facts with fewer pixels and polygons, for tablets
 * and old machines. By itself the page starts full, and turns light where that turns out to be too much.
 */
export type Quality = 'auto' | 'full' | 'light'

const ask = new URLSearchParams(location.search).get('quality')
const isQuality = (s: string | null): s is Quality => s === 'auto' || s === 'full' || s === 'light'
/** An address with `?quality=light` decides for that page only. */
export const firstChoice = (): Quality => { const kept = localStorage.getItem('quality'); return isQuality(ask) ? ask : isQuality(kept) ? kept : 'auto' }

/** iPads up to the ninth generation: Safari hides the model, not the size of the screen. */
const small = () => navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) === 810 && Math.max(screen.width, screen.height) === 1080

/** Headsets that run the browser themselves: the chip of a phone, two pictures, and no patience for a late one. */
const worn = () => /OculusBrowser|PicoBrowser|Wolvic|Quest/i.test(navigator.userAgent)

export const wantsLight = (q: Quality) => q === 'light' || (q === 'auto' && (small() || worn() || localStorage.getItem('slow') === '1'))

/** Side of the picture that is drawn before it is scaled up, as a part of the one on screen. */
export const SCALES = { off: 1, quality: 1 / 1.5, performance: 1 / 2 } as const
export type Upscale = keyof typeof SCALES
export const firstUpscale = (): Upscale => { const kept = localStorage.getItem('upscale') ?? ''; return Object.hasOwn(SCALES, kept) ? (kept as Upscale) : 'off' }
