import { create } from 'zustand'
import { playingOf, type MusicState, type Song } from '../../shared/music.ts'
import { useStore } from './store.ts'

/** Music from elsewhere: a station, or songs of a playlist one after the other. While it sounds the app's own music is silent, and takes over when nothing comes. */
interface Radio {
  known: MusicState
  /** It sounds, or is about to: the music of the app keeps quiet. */
  on: boolean
  name?: string; page?: string; song?: Song
  trouble?: string
  load(): Promise<void>
  next(): void
}
let skip = () => {}
export const useRadio = create<Radio>((set) => ({
  known: { stations: [], playlists: [], speakers: false }, on: false,
  async load() { const known = await fetch('/api/music', { cache: 'no-store' }).then((r) => (r.ok ? r.json() as Promise<MusicState> : undefined), () => undefined); if (known) set({ known }) },
  next: () => skip(),
}))

let share = 1, fit = () => {}
/** While somebody asks or is answered: 1 is as loud as chosen. */
export function lower(to: number) { share = to; fit() }

/** After a stream failed: how long until it is tried again. */
const AGAIN = 60000
export function playRadio(): () => void {
  const sound = new Audio()
  sound.preload = 'none'
  let key = '', songs: Song[] = [], turn = 0, again: ReturnType<typeof setTimeout> | undefined, waits = false, level = 0, fade: ReturnType<typeof setInterval> | undefined
  const wanted = () => { const { music, phase, source, themeId } = useStore.getState(); return music && phase !== 'intro' && !document.hidden ? playingOf(source, themeId, useRadio.getState().known) : undefined }
  fit = () => {
    const to = useStore.getState().volume ** 2 * share
    clearInterval(fade)
    // iPhones keep the volume of the buttons, whatever is asked here.
    fade = setInterval(() => { level += (to - level) * 0.3; if (Math.abs(to - level) < 0.01) { level = to; clearInterval(fade) } sound.volume = Math.min(1, Math.max(0, level)) }, 50)
  }
  const failed = (trouble: string) => {
    if (!key) return
    sound.removeAttribute('src'); sound.load()
    useRadio.setState({ on: false, song: undefined, trouble })
    clearTimeout(again)
    again = setTimeout(() => { key = ''; heed() }, AGAIN)
  }
  const start = async (url: string) => {
    const mine = turn
    sound.src = url; level = 0; sound.volume = 0
    try { await sound.play(); if (mine === turn) { waits = false; useStore.setState({ hushed: false }); fit() } } catch (error) {
      if (mine !== turn) return
      // The browser wants a touch first.
      if ((error as Error).name === 'NotAllowedError') { waits = true; useStore.setState({ hushed: true }) }
      else if ((error as Error).name !== 'AbortError') failed('This stream does not play.')
    }
  }
  const song = () => { const next = songs.shift(); if (!next) { key = ''; return heed() } turn++; useRadio.setState({ song: next }); void start(`/api/music/song/${encodeURIComponent(next.id)}`) }
  skip = () => { if (useRadio.getState().song) song() }
  function heed() {
    const now = wanted(), id = !now ? '' : 'station' in now ? `s ${now.station.url}` : `p ${now.playlist.id}`
    if (id === key) return
    key = id; const mine = ++turn; waits = false
    clearTimeout(again); clearInterval(fade)
    sound.pause()
    if (!now) { sound.removeAttribute('src'); return useRadio.setState({ on: false, name: undefined, page: undefined, song: undefined, trouble: undefined }) }
    useRadio.setState({ on: true, song: undefined, trouble: undefined, ...('station' in now ? { name: now.station.name, page: now.station.page } : { name: now.playlist.name, page: undefined }) })
    if ('station' in now) return void start(now.station.url)
    void fetch(`/api/music/playlist/${encodeURIComponent(now.playlist.id)}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() as Promise<Song[]> : []), () => []).then((list) => {
      if (mine !== turn) return
      songs = list
      if (list.length) song(); else failed('The playlist could not be read.')
    })
  }
  const touched = () => { if (waits) { waits = false; void sound.play().then(() => { useStore.setState({ hushed: false }); fit() }, () => { waits = true }) } }
  sound.addEventListener('ended', () => { if (useRadio.getState().song) song(); else failed('The station has stopped.') })
  sound.addEventListener('error', () => { if (sound.getAttribute('src')) { if (songs.length && useRadio.getState().song) song(); else failed('This stream does not play.') } })
  const off = [useStore.subscribe((now, before) => { if (now.volume !== before.volume) fit(); if (now.music !== before.music || now.phase !== before.phase || now.source !== before.source || now.themeId !== before.themeId) heed() }), useRadio.subscribe((now, before) => { if (now.known !== before.known) heed() })]
  const signs = ['pointerdown', 'pointerup', 'click', 'keydown'] as const
  for (const s of signs) addEventListener(s, touched, true)
  document.addEventListener('visibilitychange', heed)
  void useRadio.getState().load()
  return () => { for (const f of off) f(); for (const s of signs) removeEventListener(s, touched, true); document.removeEventListener('visibilitychange', heed); clearTimeout(again); clearInterval(fade); key = ''; turn++; sound.pause(); sound.removeAttribute('src') }
}
