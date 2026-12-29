import { useEffect, useRef } from 'react'
import { percent } from '../../shared/rules/format.ts'
import type { Body } from '../../shared/universe.ts'
import { useStore } from '../core/store.ts'
import { BodyPicture } from './Icon.tsx'

export const Arrow = () => <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>

export const Icon = ({ body }: { body: Body }) => <BodyPicture className="icon" body={body}><span className="icon letter" aria-hidden="true">{body.name[0]}</span></BodyPicture>

export const StatusDot = ({ status }: { status: Body['status'] }) => <i className="dot" data-status={status} />

export const Path = ({ d }: { d: string }) => <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.7" /></svg>

export const back = 'M10 3L5 8l5 5', on = 'M6 3l5 5-5 5'

/** `quiet`: nearly full is not a fault. */
export function Meter({ label, ratio, note, quiet }: { label: string; ratio: number; note?: string; quiet?: boolean }) {
  return <div className="meter"><span>{label}</span><span>{note && <small>{note}</small>}{percent(ratio)}</span><i style={{ width: percent(Math.min(1, ratio)) }} data-high={!quiet && ratio > 0.85} /></div>
}

export const Facts = ({ rows }: { rows: [string, React.ReactNode][] }) => <dl className="facts">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>

export const Place = ({ body }: { body: Body }) => <button className="place" onClick={() => useStore.getState().visit(body.id)}><StatusDot status={body.status} />{body.name}</button>

/** `back`: the sheet that this one was opened from. Esc goes there; the cross and the space around close everything. */
export function Sheet({ title, wide, back: before, children }: { title: string; wide?: boolean; back?: { name: string; go: () => void }; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const set = useStore((s) => s.set)
  useEffect(() => { ref.current?.showModal(); ref.current?.querySelector<HTMLInputElement>('input[type=search]')?.focus() }, [])
  return (
    <dialog ref={ref} aria-label={title} className={wide ? 'sheet broad' : 'sheet'} onClose={() => { if (useStore.getState().panel) set({ panel: undefined }) }} onKeyDown={(e) => { if (e.key !== 'Escape') return; e.stopPropagation(); if (before) { e.preventDefault(); before.go() } }} onClick={(e) => { if (e.target === ref.current) ref.current?.close() }}>
      <div className="sheet-body"><header>{before && <button className="link before" onClick={before.go}><Path d={back} />{before.name}</button>}<h2>{title}</h2><button className="close" aria-label="Close" onClick={() => ref.current?.close()}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg></button></header>{wide ? <div className="sheet-page">{children}</div> : children}</div>
    </dialog>
  )
}

export function Switch({ label, note, on, set }: { label: string; note: string; on: boolean; set: (on: boolean) => void }) {
  return <button role="switch" aria-checked={on} className="option" onClick={() => set(!on)}><span className="grow">{label}<small>{note}</small></span><i className="switch" /></button>
}

export const Out = ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to} target="_blank" rel="noreferrer">{children}</a>
