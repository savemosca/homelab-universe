import type { ModelName } from './models.ts'

/** What whoever looks after the map gets to see. Nobody else does. */
export interface Management {
  version: string
  startedAt: string
  config: { /** When the file in use was read. */ at: string; /** A later one was refused, and this one stays. */ trouble?: Failure }
  history: { /** Outlives a restart. */ disk: boolean; readings: number; since?: string; bytes?: number; freeBytes?: number; trouble?: Failure }
  models: { name: ModelName; what: string; replaced: boolean; trouble?: string }[]
  /** Pages open now. */
  open: { people: number; screens: number }
  /** What would be better otherwise, worst first. */
  advice: string[]
  /** Absent while nobody has to log in. */
  access?: { screens: Screen[]; /** New screens can be kept. */ canAdd: boolean; log: Happening[]; /** Everybody had to log in again at this time. */ closedAt?: string }
}
export interface Failure { at: string; text: string }
export interface Screen { id: string; name: string; view: string; /** Written in the config: only there can it be changed. */ fixed: boolean; seen?: string; open: number; by?: string; at?: string }
/** `who` is a name as the provider gives it. */
export const WHAT = ['login', 'refused', 'wrong-password', 'screen-added', 'screen-removed', 'closed-all', 'user-added', 'user-changed', 'user-removed', 'password-changed', 'settings-changed'] as const
export interface Happening { at: string; what: (typeof WHAT)[number]; who?: string; about?: string }

/** What a screen may open on, as in the address. */
export const VIEW = /^[\w:=&-]{1,200}$/
export const MOST_SCREENS = 50
