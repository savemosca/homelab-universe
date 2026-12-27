/** All that an answer can do: handle the map. Nothing here reaches the homelab. */
export type Act = { kind: 'open' | 'simulate'; id: string } | { kind: 'light'; ids: string[] } | { kind: 'overview' | 'end' | 'legend' }
  | { kind: 'colour' | 'tour' | 'theme'; to: string } | { kind: 'crt' | 'music'; on: boolean } | { kind: 'past'; hours: number }

/** One line of an answer on its way: what was looked up first, then the text piece by piece. */
export interface Part {
  /** Questions of others that come first. */
  ahead?: number
  /** Ids of what was looked up, the subjects in words, and the time of the reading. */
  about?: string[]
  read?: string[]
  at?: string
  thinking?: boolean
  text?: string
  /** Numbers in the answer that are in none of the facts. */
  unsure?: string[]
  /** Something to do on the map, which is all that an answer can do. */
  act?: Act
  /** The answer ended for lack of room. */
  cut?: boolean
  trouble?: string
  done?: boolean
}
