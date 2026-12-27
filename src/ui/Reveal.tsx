import { type ReactNode, useLayoutEffect, useRef } from 'react'
import { reducedMotion } from '../core/store.ts'

/** Opens and closes with its height, so that what is below slides instead of jumping. Closed, nothing in it can be reached. */
export const Reveal = ({ open, children }: { open: boolean; children: ReactNode }) => <div className="reveal" data-open={open} inert={!open}><div>{children}</div></div>

/** For a list whose rows are replaced when `of` changes: its height glides from the old to the new. */
export function useGlide<T extends HTMLElement>(of: string) {
  const ref = useRef<T>(null), was = useRef({ of, high: 0 })
  // After every change, as the height before it can no longer be read once React has replaced the rows.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const { of: before, high: from } = was.current, to = el.offsetHeight
    was.current = { of, high: to }
    if (from && before !== of && from !== to && !reducedMotion()) el.animate([{ height: `${from}px`, overflow: 'hidden' }, { height: `${to}px`, overflow: 'hidden' }], { duration: 340, easing: 'cubic-bezier(.3,.7,.2,1)' })
  })
  return ref
}
