import { useStore } from './store.ts'

/** A tablet is a window on the homelab for as long as it shows it. A computer keeps its own rules, unless a tour runs. */
const tablet = matchMedia('(hover: none) and (pointer: coarse)')
const wanted = () => !document.hidden && (tablet.matches || !!useStore.getState().tour && !useStore.getState().tour!.paused)

/**
 * Keeps the screen on. Safari only allows it after a touch on this very page, and forgets that when the page loads
 * again: so what is refused is asked again at every touch. The browser takes the lock back whenever the page is hidden.
 */
export function stayAwake(): () => void {
  if (!('wakeLock' in navigator)) return () => {}
  let lock: WakeLockSentinel | undefined, asking = false, over = false
  const see = () => {
    if (over || !wanted()) { void lock?.release().catch(() => {}); lock = undefined; return }
    if (lock || asking) return
    asking = true
    navigator.wakeLock.request('screen').then((l) => {
      lock = l
      l.addEventListener('release', () => { if (lock === l) lock = undefined })
    }, () => {}).finally(() => { asking = false; if (lock && (over || !wanted())) see() })
  }
  see()
  const off = useStore.subscribe((now, before) => { if (now.tour !== before.tour) see() })
  // Safari counts the end of a touch, not its beginning.
  const signs = ['pointerup', 'touchend', 'click', 'keydown'] as const
  for (const s of signs) addEventListener(s, see, { passive: true, capture: true })
  document.addEventListener('visibilitychange', see)
  return () => {
    over = true
    off(); see()
    for (const s of signs) removeEventListener(s, see, true)
    document.removeEventListener('visibilitychange', see)
  }
}
