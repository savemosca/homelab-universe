import { useState } from 'react'
import { lenses } from '../../shared/rules/lens.ts'
import type { View } from '../../shared/views.ts'
import { openView, useStore } from '../core/store.ts'
import { useViews } from '../core/views.ts'
import { themeById } from '../themes/index.ts'
import { Path } from './bits.tsx'
import { asScreen } from './Door.tsx'
import { Field, Sure, Tick, text } from './forms.tsx'

/** Name, words and place in the tour. `kept` is what is there already. */
function Edit({ kept, name, save, close, remove }: { kept?: View; name: string; save: (v: Pick<View, 'name' | 'note' | 'apart'>) => Promise<string | undefined>; close: () => void; remove?: () => void }) {
  const [trouble, setTrouble] = useState<string>()
  return <form className="new-screen" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void save({ name: text(f, 'name'), note: text(f, 'note') || undefined, apart: f.get('tour') ? undefined : true }).then((t) => { if (t) setTrouble(t); else close() }) }}>
    <Field label="Name" name="name" required maxLength={60} defaultValue={kept?.name ?? name} autoFocus />
    <Field label="A line about it" name="note" maxLength={140} defaultValue={kept?.note} placeholder="Shown during the tour" />
    <Tick label="Part of your tour" name="tour" defaultChecked={!kept?.apart} />
    <div className="actions"><button className="button">Save</button><button type="button" className="button ghost" onClick={close}>Cancel</button>{remove && <Sure label="Delete" ask="Delete it?" act={remove} />}</div>
    {trouble && <p role="alert">{trouble}</p>}
  </form>
}

/** Places worth coming back to, and the tour that they make. */
export function YourViews() {
  const { shared, own, forAll, save } = useViews(), mine = forAll ? shared : own, [open, setOpen] = useState<string>(), [trouble, setTrouble] = useState<string>()
  const { focus, themeId, lens, view, bodies, universe } = useStore(), { startTour } = useStore.getState()
  if (asScreen()) return null
  const here = (focus.bodyId && bodies.get(focus.bodyId)?.name) || view.boards.find((b) => b.id === focus.boardId)?.name || (focus.boardId && view.host?.name) || universe!.title
  const put = (list: View[]) => save(list).then((t) => { setTrouble(t); return t })
  const swap = (i: number, by: number) => { const l = [...mine]; [l[i], l[i + by]] = [l[i + by], l[i]]; void put(l) }
  const about = (v: View) => [themeById(v.theme ?? themeId).name, v.lens && v.lens !== 'purpose' && lenses.find((l) => l.id === v.lens)?.name, v.note, v.apart && 'not in the tour'].filter(Boolean).join(' · ')
  const row = (v: View, i?: number) => <li key={v.id} data-apart={!!v.apart}>{open === v.id ? <div className="change"><Edit kept={v} name="" close={() => setOpen(undefined)} save={(x) => put(mine.map((o) => (o.id === v.id ? { ...o, ...x } : o)))} remove={() => { void put(mine.filter((o) => o.id !== v.id)); setOpen(undefined) }} /></div> : <>
    <button className="option" onClick={() => openView(v)}><span className="grow">{v.name}<small>{about(v)}</small></span></button>
    {i !== undefined && <><button className="icon-button" aria-label={`Move ${v.name} up`} disabled={!i} onClick={() => swap(i, -1)}><Path d="M3.500 10L8 5.500l4.500 4.500" /></button><button className="icon-button" aria-label={`Move ${v.name} down`} disabled={i === mine.length - 1} onClick={() => swap(i, 1)}><Path d="M3.500 6L8 10.500 12.500 6" /></button><button className="link" onClick={() => setOpen(v.id)}>Edit</button></>}</>}</li>
  return <section>
    <h3>Your views</h3>
    {[...shared, ...own].some((v) => !v.apart) && <button className="option" onClick={() => startTour('mine')}><span className="grow">Your tour<small>The views below, one after the other.</small></span></button>}
    <ul className="views">{!forAll && shared.map((v) => row(v))}{mine.map((v, i) => row(v, i))}{forAll && own.map((v) => row(v))}</ul>
    {open === 'new' ? <Edit name={here} close={() => setOpen(undefined)} save={(x) => put([...mine, { id: crypto.randomUUID?.() ?? `v${Date.now()}`, ...x, theme: themeId, lens, ...focus }])} />
      : <div className="actions"><button className="button ghost" onClick={() => setOpen('new')}>Save what you see</button></div>}
    {trouble && <p role="alert" className="trouble">{trouble}</p>}
    <p className="fine">{forAll ? 'Everybody sees them, and a wall screen can open one.' : 'Kept in this browser.'}</p>
  </section>
}
