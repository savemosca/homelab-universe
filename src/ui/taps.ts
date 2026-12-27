/** How far a finger may slide, in pixels, and still press the button it came down on. */
const SLIDE = 32, NAV = '.moves button, .path button, .tour button'

/**
 * Buttons to move about answer when the finger is lifted. A browser makes no click of a tap that slides a little,
 * or that stops a list still rolling, and going back then seems to fail now and then.
 * They need `touch-action: none`, or the panel takes the finger to scroll.
 */
export function steadyTaps(): () => void {
  let down: { id: number; x: number; y: number; button: HTMLElement } | undefined, swallow = 0
  const start = (e: PointerEvent) => {
    const button = e.pointerType === 'touch' && e.isPrimary && e.target instanceof Element ? e.target.closest<HTMLElement>(NAV) : null
    down = button ? { id: e.pointerId, x: e.clientX, y: e.clientY, button } : undefined
    swallow = 0
  }
  const end = (e: PointerEvent) => {
    const d = down
    down = undefined
    if (!d || d.id !== e.pointerId || !d.button.isConnected || Math.hypot(e.clientX - d.x, e.clientY - d.y) > SLIDE) return
    swallow = performance.now() + 500
    d.button.click()
  }
  const cancel = () => { down = undefined }
  // The browser's own click of the same tap may still come, and by then something else is there.
  const click = (e: MouseEvent) => { if (e.isTrusted && performance.now() < swallow) { swallow = 0; e.preventDefault(); e.stopPropagation() } }
  const all = [['pointerdown', start], ['pointerup', end], ['pointercancel', cancel], ['click', click]] as [string, EventListener][]
  for (const [name, f] of all) addEventListener(name, f, true)
  return () => { for (const [name, f] of all) removeEventListener(name, f, true) }
}
