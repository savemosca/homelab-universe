/** What can be set in the app. Whatever the config file says about the same thing wins, and is only shown. */
export const LEAST_PASSWORD = 12
export type Role = 'admin' | 'viewer'
export interface Person { id: string; name: string; role: Role; off: boolean; at: string; seen?: string; /** The one who asks. */ you?: boolean }

export interface General { title: string; refreshSeconds: number; remoteIcons: boolean; publicUrl: string; sessionHours: number; openSummary: boolean }
export interface Who { groups: string[]; emails: string[]; subjects: string[] }
export interface Provider { issuer: string; clientId: string; name: string; scopes: string[]; groupsClaim: string; allow: 'everyone' | Who; manage?: Who }

export interface SettingsState {
  /** There is a folder to keep them in. */
  canKeep: boolean
  /** What the config file has decided: names of fields of `General`, and `oidc`. */
  fixed: (keyof General | 'oidc')[]
  general: General
  people: Person[]
  /** One password for all, from the config file. */
  onePassword: boolean
  provider?: Provider & { /** A secret is kept. It is never shown. */ hasSecret: boolean }
  /** The address to register at the provider. */
  callback?: string
  /** Without users and without a login in the config: whoever reads the log of the server may make the first one. */
  firstUser: boolean
  /** The config file, line by line, to read. It names where secrets are, and holds none. */
  file?: [string, string][]
}
