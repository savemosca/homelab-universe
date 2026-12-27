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
  /** The answer ended for lack of room. */
  cut?: boolean
  trouble?: string
  done?: boolean
}
