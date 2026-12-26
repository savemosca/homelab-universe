import { useEffect } from 'react'
import { reducedMotion, useStore } from '../../core/store.ts'
import './intro.css'

/** One compass stroke, then the sheet is ready. */
export default function Intro({ onDone }: { onDone: () => void }) {
  const title = useStore((s) => s.universe?.title)
  useEffect(() => {
    const t = setTimeout(onDone, reducedMotion() ? 0 : 2200)
    return () => clearTimeout(t)
  }, [onDone])
  return (
    <button className="draft" onClick={onDone} aria-label="Skip the intro">
      <svg viewBox="0 0 200 200" aria-hidden="true">
        {[90, 62, 30].map((r, i) => <circle key={r} cx="100" cy="100" r={r} pathLength="1" style={{ animationDelay: `${i * 0.25}s` }} />)}
        <path d="M0 100H200M100 0V200" pathLength="1" />
      </svg>
      <span>{title ?? 'Drawing the homelab'}</span>
    </button>
  )
}
