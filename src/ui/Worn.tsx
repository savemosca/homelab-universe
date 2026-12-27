import { useEffect, useRef, useState } from 'react'
import { useAsk } from '../core/ask.ts'
import { recall, takeOff } from '../core/headset.ts'
import { canRecord, heard, listen, useSpeech } from '../core/speech.ts'
import { useStore } from '../core/store.ts'

/** What one needs all the time in a headset, over the map. On a console each is a key, at the place `data-slot` says. It also says which map this is: now, the past, or what if. */
export function WornBar() {
  const { connection, impact, past, focus, tour, panel, filter, universe } = useStore(), { up, simulate, toPresent, set } = useStore.getState()
  const ear = useSpeech((s) => s.ear), mic = !!universe?.assistant?.listen && !past && canRecord()
  const [state, name] = past ? ['past', 'Past'] : impact ? ['simulation', 'Simulation'] : connection === 'lost' ? ['offline', 'Offline'] : ['live', 'Live']
  const speak = () => {
    if (ear === 'on') return heard()
    if (ear !== 'off') return
    // The panel shows what was understood, and the answer.
    if (tour) useStore.getState().endTour()
    useAsk.getState().show(true)
    void listen((words) => void useAsk.getState().ask(words, false, undefined, true))
  }
  return (
    <nav className="worn" aria-label="In the headset">
      <b data-slot="0" data-state={state}>{name}</b>
      {(past || impact) && <button data-slot="1" onClick={() => { if (past) toPresent(); else simulate() }}>Back to live</button>}
      <button data-slot="2" disabled={!focus.boardId && !tour && !panel && !filter && !impact && !past} onClick={up}>Back</button>
      <button data-slot="3" onClick={recall}>Recentre</button>
      <button data-slot="4" onClick={() => set({ panel: 'search' })}>Find</button>
      {mic && <button data-slot="5" aria-pressed={ear === 'on'} disabled={ear === 'opening' || ear === 'reading'} onClick={speak}>{ear === 'on' ? 'Done' : ear === 'off' ? 'Speak' : 'Wait'}</button>}
      <button data-slot="6" onClick={takeOff}>Leave</button>
    </nav>
  )
}

type Field = HTMLInputElement | HTMLTextAreaElement
const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl-', 'zxcvbnm./:']
const writes = (el: EventTarget | null): el is Field => el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && /^(search|text)$/.test(el.type))

/** Not every browser brings its keyboard into a headset. This one writes in whatever field was chosen. */
export function Keys() {
  const [open, setOpen] = useState(false), field = useRef<Field>(undefined)
  useEffect(() => {
    let mode = ''
    const leave = () => { if (field.current) field.current.inputMode = mode; field.current = undefined; setOpen(false) }
    const take = (el: EventTarget | null) => {
      if (!writes(el) || el === field.current) return
      leave()
      // One keyboard is enough.
      mode = el.inputMode; el.inputMode = 'none'
      field.current = el
      setOpen(true)
    }
    const enter = (e: FocusEvent) => take(e.target), out = (e: FocusEvent) => { if (e.target === field.current) leave() }
    take(document.activeElement)
    document.addEventListener('focusin', enter); document.addEventListener('focusout', out)
    // A field that is taken away says nothing.
    const look = setInterval(() => { if (field.current && !field.current.isConnected) leave() }, 300)
    return () => { leave(); clearInterval(look); document.removeEventListener('focusin', enter); document.removeEventListener('focusout', out) }
  }, [])
  const write = (change: (was: string) => string) => {
    const el = field.current
    if (!el) return
    const most = el.maxLength > 0 ? el.maxLength : Infinity
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, change(el.value).slice(0, most))
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }
  const enter = () => field.current?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  if (!open) return null
  return (
    <section className="keys" aria-label="Keyboard">
      {ROWS.map((row) => <div key={row}>{[...row].map((k) => <button key={k} onClick={() => write((s) => s + k)}>{k}</button>)}</div>)}
      <div>
        <button onClick={() => write(() => '')}>Clear</button>
        <button className="wide" aria-label="Space" onClick={() => write((s) => `${s} `)}>space</button>
        <button onClick={() => write((s) => [...s].slice(0, -1).join(''))}>Delete</button>
        <button onClick={enter}>Enter</button>
        <button onClick={() => field.current?.blur()}>Hide</button>
      </div>
    </section>
  )
}
