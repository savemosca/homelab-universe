import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { useHeadset } from '../../core/headset.ts'
import { detail } from '../../core/detail.ts'
import { reducedMotion } from '../../core/store.ts'
import { labels } from '../../scene/shared.tsx'
import { apart } from './names.ts'
import { ease } from './shared.ts'

/** What stands still comes first and keeps its place: the wreck, then groups on the bottom, then shoals, then the apps that are down. */
const rank = (el: HTMLElement) => (el.dataset.focus === 'true' ? 0 : el.classList.contains('aq-host') ? 1 : el.dataset.kind === 'group' ? 2 : el.dataset.board ? 3 : 4)

/** Keeps the names of the tank off one another. Stands last in the scene, after all of them have been placed. */
export function Names() {
  const moved = useRef(new WeakMap<HTMLElement, number>()), turn = useRef(0)
  useFrame((_, dt0) => {
    // To measure, the browser has to lay out the page. With light detail that is done at every fourth picture.
    if (detail.light && ++turn.current % 4) return
    const dt = detail.light ? dt0 * 4 : dt0
    // In a headset every name is a sheet in the water, at a depth of its own.
    const worn = !!useHeadset.getState().on, all = [...labels.current?.querySelectorAll<HTMLElement>('.aq-shoal, .aq-host, .aq-lost') ?? []]
    if (worn) { for (const el of all) if (moved.current.delete(el)) el.style.translate = ''; return }
    const seen = all.flatMap((el) => {
      const r = el.dataset.away === 'true' ? undefined : el.getBoundingClientRect(), now = moved.current.get(el) ?? 0
      return r?.width ? [{ el, x: r.x, y: r.y - now, w: r.width, h: r.height, now }] : []
    }).sort((a, b) => rank(a.el) - rank(b.el))
    const to = apart(seen)
    seen.forEach(({ el, now }, i) => {
      const next = reducedMotion() || Math.abs(to[i] - now) < 0.3 ? to[i] : now + (to[i] - now) * ease(9, dt)
      if (next === now) return
      moved.current.set(el, next); el.style.translate = `0 ${next.toFixed(1)}px`
    })
  })
  return null
}
