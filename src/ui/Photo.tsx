import { useEffect, useState } from 'react'
import { drawn } from '../core/drawn.ts'
import { useStore } from '../core/store.ts'
import { PATHS } from '../scene/rays/photo.ts'

/** As it is on screen, the old tube included if that is on. */
const save = () => {
  drawn.save = (canvas) => canvas.toBlob((blob) => {
    if (!blob) return
    const a = document.createElement('a'), url = URL.createObjectURL(blob)
    a.href = url
    a.download = `homelab-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.png`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  })
}

/** All there is of the interface while a photo is taken. */
export function PhotoBar({ done }: { done: number }) {
  const { set } = useStore.getState()
  return (
    <div className="photo-bar" role="group" aria-label="Photo">
      <span className="grow"><b>{done >= PATHS ? 'Ready' : done ? `Developing, ${Math.floor((done / PATHS) * 100)}%` : 'Hold still'}</b><small>{done ? 'It starts again when you move' : 'Drag, turn and zoom to choose the view'}</small></span>
      <button className="button" disabled={!done} onClick={save}>Save</button>
      <button className="button ghost" onClick={() => set({ photo: undefined })}>Close</button>
    </div>
  )
}

/** How many pictures a second really are drawn, and how long each takes. */
export function Frames() {
  const [text, setText] = useState('… fps')
  useEffect(() => {
    let count = drawn.count, at = performance.now()
    const id = setInterval(() => {
      const now = performance.now(), n = drawn.count - count, fps = (n * 1000) / (now - at)
      count = drawn.count; at = now
      setText(n ? `${Math.round(fps)} fps · ${(1000 / fps).toFixed(1)} ms` : '0 fps')
    }, 500)
    return () => clearInterval(id)
  }, [])
  return <output className="frames" aria-label="Frame rate" aria-live="off">{text}</output>
}
