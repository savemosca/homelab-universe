import { useCallback, useEffect, useState } from 'react'
import type { Choice, SpeakersState } from '../../shared/music.ts'
import { piecesOf } from '../core/music.ts'
import { useRadio } from '../core/radio.ts'
import { useStore } from '../core/store.ts'
import { themeById } from '../themes/index.ts'
import { Path, StatusDot, Switch } from './bits.tsx'
import { order } from './forms.tsx'

const range = (at: number) => ({ '--at': `${at * 100}%` }) as React.CSSProperties
export function Sound() {
  const { themeId, music, track, volume, source, set } = useStore(), { known, on, name, page, song, trouble, load, next } = useRadio()
  useEffect(() => void load(), [load])
  const elsewhere = known.stations.length + known.playlists.length > 0, matching = [...known.stations, ...known.playlists].some((x) => x.theme)
  const themed = (t?: string) => (t ? ` (${themeById(t).name})` : '')
  return <>
    <p className="fine intro-line">These apply to this browser only.</p>
    <div className="options">
      <Switch label="Music" note={elsewhere ? 'Begins with the first touch' : 'Changes with what you look at'} on={music} set={(on) => set({ music: on })} />
      {music && elsewhere && <label className="option"><span className="grow">What plays<small>{on && song ? [song.artist, song.title].filter(Boolean).join(': ') : on && name ? <>{name}{page && <>, <a href={page} target="_blank" rel="noreferrer">about this station</a></>}</> : trouble ? `${trouble} The app plays instead.` : 'Written by the app while it plays'}</small></span>
        <select value={source} onChange={(e) => set({ source: e.target.value })}>
          <option value="app">Music of the app</option>
          {matching && <option value="theme">What goes with the theme</option>}
          {known.stations.length > 0 && <optgroup label="Live stations">{known.stations.map((s) => <option key={s.id} value={`station:${s.id}`}>{s.name}{themed(s.theme)}</option>)}</optgroup>}
          {known.playlists.length > 0 && <optgroup label="Playlists">{known.playlists.map((p) => <option key={p.id} value={`playlist:${p.id}`}>{p.name}{themed(p.theme)}</option>)}</optgroup>}
        </select></label>}
      {music && on && song && <div className="option"><span className="grow">{name}</span><button className="button ghost" onClick={next}>Next song</button></div>}
      {music && !on && <div className="option piece"><span className="grow">Piece</span><span className="tracks" role="group" aria-label="Piece">{piecesOf(themeId).map((p) => <button key={p.id} aria-pressed={p.id === track} onClick={() => set({ track: p.id })}>{p.name}</button>)}</span></div>}
      {music && <label className="option"><span className="grow">Volume</span><input type="range" min="0" max="1" step="0.05" value={volume} style={range(volume)} onChange={(e) => set({ volume: Number(e.target.value) })} /></label>}
    </div>
    {known.trouble && <p className="notice">{known.trouble}.</p>}
    {known.speakers && <Speakers themeId={themeId} />}
  </>
}

/** Speakers of the house. Everybody there hears them, so nothing here happens by itself. */
function Speakers({ themeId }: { themeId: string }) {
  const [state, setState] = useState<SpeakersState>(), [trouble, setTrouble] = useState<string>()
  const read = useCallback(() => void fetch('/api/music/speakers', { cache: 'no-store' }).then(async (r) => { if (r.ok) { setState(await r.json() as SpeakersState); setTrouble(undefined) } else setTrouble(((await r.json().catch(() => undefined)) as { trouble?: string } | undefined)?.trouble ?? 'The speakers are not answering') }, () => setTrouble('The server is not answering')), [])
  useEffect(() => { read(); const t = setInterval(read, 5000); return () => clearInterval(t) }, [read])
  const tell = (body: object) => void order('music/speakers', body).then(({ trouble }) => { if (trouble) setTrouble(trouble); else setTimeout(read, 600) })
  const kinds: [Choice['kind'], string][] = [['radio', 'Radio'], ['playlist', 'Playlists']], fitting = state?.choices.filter((c) => c.theme === themeId) ?? []
  return <>
    <h3>Speakers</h3>
    <p className="fine intro-line">Through Music Assistant. Everybody in the room hears them.</p>
    {trouble && <p className="notice">{trouble}.</p>}
    {state && (state.speakers.length ? <ul className="rows speakers">{state.speakers.map((s) => <li key={s.id}><StatusDot status={s.playing ? 'healthy' : 'unknown'} /><span className="grow">{s.name}<small>{s.now ?? (s.playing ? 'Playing' : 'Silent')}</small></span>
      <select aria-label={`Play on ${s.name}`} value="" onChange={(e) => tell({ speaker: s.id, act: 'play', uri: e.target.value })}><option value="" disabled>Play…</option>
        {fitting.length > 0 && <optgroup label="Goes with the theme">{fitting.map((c) => <option key={c.uri} value={c.uri}>{c.name}</option>)}</optgroup>}
        {kinds.map(([kind, label]) => { const list = state.choices.filter((c) => c.kind === kind); return list.length > 0 && <optgroup key={kind} label={label}>{list.map((c) => <option key={c.uri} value={c.uri}>{c.name}</option>)}</optgroup> })}</select>
      <button className="icon-button" aria-label={s.playing ? `Pause ${s.name}` : `Go on with ${s.name}`} onClick={() => tell({ speaker: s.id, act: 'pause' })}><Path d={s.playing ? 'M5.500 3v10M10.500 3v10' : 'M5 3l7 5-7 5z'} /></button>
      <button className="icon-button" aria-label={`Next on ${s.name}`} onClick={() => tell({ speaker: s.id, act: 'next' })}><Path d="M4 3.500L10 8l-6 4.500zM12.500 3.500v9" /></button>
      {s.volume !== undefined && <input type="range" min="0" max="100" step="5" aria-label={`Volume of ${s.name}`} key={s.volume} defaultValue={s.volume} style={range(s.volume / 100)} onInput={(e) => e.currentTarget.style.setProperty('--at', `${e.currentTarget.value}%`)} onPointerUp={(e) => tell({ speaker: s.id, act: 'volume', volume: Number(e.currentTarget.value) })} onKeyUp={(e) => tell({ speaker: s.id, act: 'volume', volume: Number(e.currentTarget.value) })} />}</li>)}</ul> : <p className="empty">No speakers are on.</p>)}
  </>
}
