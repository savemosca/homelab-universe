/** A view that somebody gave a name: a place, seen in a theme and with the colours of a lens. In order they make a tour. */
export interface View { id: string; name: string; note?: string; theme?: string; lens?: string; boardId?: string; bodyId?: string; /** Left out of the tour. */ apart?: boolean }
export const MOST_VIEWS = 60
/** `mine`: whoever asks may change those that all share. */
export interface ViewsState { views: View[]; canKeep: boolean }
