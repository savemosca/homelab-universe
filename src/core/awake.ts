import { useStore } from './store.ts'

/** Browsers give the lock only to a page over HTTPS or on localhost. */
export const canStayAwake = 'wakeLock' in navigator

/** Always during a tour, a paused one too. Outside of it only where somebody asked for it. */
const wanted = () => { const { tour, awake } = useStore.getState(); return !document.hidden && (!!tour || awake) }

/**
 * Keeps the screen on. Safari only allows it after a touch on this very page, and forgets that when the page loads
 * again: so what is refused is asked again at every touch. The browser takes the lock back whenever the page is hidden.
 */
export function stayAwake(): () => void {
  if (!canStayAwake) return () => {}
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
  const off = useStore.subscribe((now, before) => { if (now.tour !== before.tour || now.awake !== before.awake) see() })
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
