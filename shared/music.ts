/** Music from elsewhere. Without it the app writes its own. */
export interface Station { id: string; name: string; /** The stream, which the browser opens itself. */ url: string; /** The page of the station. */ page?: string; /** The theme it goes with. */ theme?: string }
export interface Playlist { id: string; name: string; songs: number; theme?: string }
export interface Song { id: string; title: string; artist?: string }
export interface MusicState {
  stations: Station[]
  /** Playlists of a Navidrome, or of another server that speaks Subsonic. */
  playlists: Playlist[]
  /** There are speakers that this visitor may use, through Music Assistant. */
  speakers: boolean
  /** Why the playlists are missing. */
  trouble?: string
}
export interface Speaker { id: string; name: string; playing: boolean; volume?: number; /** What it plays now. */ now?: string }
export interface Choice { uri: string; name: string; kind: 'radio' | 'playlist'; theme?: string }
export interface SpeakersState { speakers: Speaker[]; choices: Choice[] }

/** What was chosen to play: `app`, `theme`, `station:…` or `playlist:…`. */
export type Playing = { station: Station } | { playlist: Playlist } | undefined
export function playingOf(source: string, themeId: string, { stations, playlists }: Pick<MusicState, 'stations' | 'playlists'>): Playing {
  const [kind, ...rest] = source.split(':'), id = rest.join(':')
  const station = kind === 'theme' ? stations.find((s) => s.theme === themeId) : kind === 'station' ? stations.find((s) => s.id === id) : undefined
  if (station) return { station }
  const playlist = kind === 'theme' ? playlists.find((p) => p.theme === themeId) : kind === 'playlist' ? playlists.find((p) => p.id === id) : undefined
  return playlist && { playlist }
}
