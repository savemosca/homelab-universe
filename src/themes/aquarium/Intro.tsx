import { useEffect, useState } from 'react'
import { DeskIntro } from '../night-desk/Intro.tsx'
import { dive } from './dive.ts'
import './intro.css'

/** Behind the screen a tank stands in the dark. The scene moves the eye through its glass; this only waits, and adds the air that comes along. */
function Dive({ onDone }: { onDone: () => void }) {
  const [under, setUnder] = useState(false)
  useEffect(() => {
    // Without a picture nobody moves the eye.
    const late = performance.now() + (dive.SECONDS + 6) * 1000
    // The scene may only come up now, and starts with everything at rest.
    let id = requestAnimationFrame(function look() { dive.begun = true; if (dive.p >= 1 || performance.now() > late) return onDone(); if (dive.p >= dive.glass - 0.05) setUnder(true); id = requestAnimationFrame(look) })
    return () => cancelAnimationFrame(id)
  }, [onDone])
  return (
    <div className="aq-dive">
      {under && Array.from({ length: 46 }, (_, i) => <i key={i} aria-hidden="true" style={{ left: `${(i * 37 + 9) % 101}%`, top: `${(i * 53) % 100}%`, width: 12 + ((i * 5) % 7) * 14, animationDelay: `${(i % 9) * 0.045}s` }} />)}
      <button className="button ghost intro-skip" onClick={onDone}>Skip</button>
    </div>
  )
}

/** The same old computer, then a dive through its screen into the tank. */
export default function Intro({ onDone }: { onDone: () => void }) {
  return <DeskIntro onDone={onDone} Way={Dive} call="Dive in" logo={<path d="M9 16q9-10 18 0q-9 10-18 0zM11 16l-7-6v12z" />} />
}
