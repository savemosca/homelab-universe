/** What the page has to know before it may show anything. */
export interface AccessState { needed: boolean; password?: boolean; /** Name of the identity provider, for its button. */ provider?: string; /** Who has come in. */ name?: string; /** May look after the map: screens, logins, its own state. */ manage?: boolean; /** A screen on a wall: what it opens on. */ kiosk?: string }
