import type { WebGLRenderer } from 'three'
import { create } from 'zustand'
import { useStore } from './store.ts'

/**
 * Headsets, by the standard of the browser (WebXR). Nothing here knows a brand: a headset says by itself what it can do.
 * `vr` replaces the room, `ar` leaves it in view.
 */
export type Wear = 'vr' | 'ar'
interface Headset {
  able: Record<Wear, boolean>
  /** What is worn now. */
  on?: Wear
  session?: XRSession
  /** Counts the requests to have the map in front again. */
  recall: number
}
export const useHeadset = create<Headset>(() => ({ able: { vr: false, ar: false }, recall: 0 }))
export const recall = () => useHeadset.setState((s) => ({ recall: s.recall + 1 }))

/** In AR the real room is in view: then a theme leaves out its sky, its sea and all else that lies round the map. */
export const useIndoors = () => useHeadset((s) => s.on === 'ar')
/** Whether one is at the place of the theme, see `Place` in themes/types.ts, and how: in AR the real room takes the place of its walls. */
export const usePlace = () => { const on = useHeadset((s) => s.on), placed = useStore((s) => s.placed); return placed ? on : undefined }

const modes = { vr: 'immersive-vr', ar: 'immersive-ar' } as const
/** The renderer of the scene on screen. A session belongs to it, and ends with it. */
export const stage: { gl?: WebGLRenderer } = {}

async function look() {
  // Absent on pages without HTTPS, `localhost` apart.
  const xr = navigator.xr, can = (w: Wear) => xr?.isSessionSupported(modes[w]).catch(() => false) ?? false
  const [vr, ar] = await Promise.all([can('vr'), can('ar')])
  const { able } = useHeadset.getState()
  if (vr !== able.vr || ar !== able.ar) useHeadset.setState({ able: { vr, ar } })
}
/** Asks now, and again whenever a headset is connected or taken away. */
export function watchHeadsets() {
  void look()
  navigator.xr?.addEventListener('devicechange', look)
  return () => navigator.xr?.removeEventListener('devicechange', look)
}

let asking = false
/** Only from a click: browsers refuse it otherwise. False when the headset did not answer or somebody said no. */
export async function putOn(wear: Wear): Promise<boolean> {
  const { gl } = stage
  if (!gl || !navigator.xr || asking || useHeadset.getState().on) return false
  asking = true
  let session: XRSession | undefined
  try {
    session = await navigator.xr.requestSession(modes[wear], { optionalFeatures: ['local-floor', 'hand-tracking', 'layers'] })
    session.addEventListener('end', () => useHeadset.setState({ on: undefined, session: undefined }))
    // First the state: what cannot be drawn for two eyes goes before the first picture.
    useHeadset.setState({ on: wear, session })
    // Places are taken from the head, so no headset has to know where its floor is.
    gl.xr.setReferenceSpaceType('local')
    await gl.xr.setSession(session)
    return true
  } catch (error) {
    console.warn('The headset did not start', error)
    await session?.end().catch(() => {})
    useHeadset.setState({ on: undefined, session: undefined })
    return false
  } finally { asking = false }
}
export const takeOff = () => void useHeadset.getState().session?.end().catch(() => {})
