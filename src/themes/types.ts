import type { ComponentType, LazyExoticComponent } from 'react'
import type { ThemeAbout } from '../../shared/theme.ts'
import type { Air, Hours } from '../../shared/rules/daylight.ts'
import type { Rect } from '../core/layout.ts'
import type { Piece } from '../core/music.ts'

/** How the table looks. The scene owns shapes, places and motion; a theme owns this. */
export interface Look {
  background: string
  /** Paved plot of a machine. */
  board: string
  boardEdge: string
  /** Ground of an island. */
  chassis: string
  chassisEdge: string
  /** System and node agents. */
  overhead: string
  /** Lettering on the bare part of a board. */
  free: string
  /** Blocks out of focus fade towards this. */
  faded: string
  /** Blocks on a machine that stopped. */
  dead: string
  down: string
  degraded: string
  healthy: string
  dormant: string
  cable: string
  water: string
  rock: string
  shore: string
  grass: string
  tree: string
  road: string
  /** Light in the windows of a busy app. */
  window: string
  /** Lettering on roofs. */
  ink: string
  /** Drawn in flat ink with outlines, without light or shadow. */
  flat?: string
  /** Strength of the light that hits the table, 0 to about 3. */
  light: number
  /** The light through the day. Names and signs have to stay as easy to read at every hour; `daylight.test.ts` checks it. */
  hours?: Hours
}

/** What a theme adds to the city drawn by src/scene. */
export interface CityParts {
  Backdrop: ComponentType<{ bounds: Rect; air?: Air }>
  Effects: ComponentType
}

/** The 3D half of a theme, loaded on demand: the shared city in its own look, or a world of its own. */
export type ThemeScene = CityParts | { World: ComponentType }

/** While an answer is awaited the question goes `out`, the facts come `in`, and a longer thought goes `round`. */
export type Way = 'out' | 'in' | 'round'

/** What a theme draws. What it is called and what its signs mean is in its `about.ts`. */
export interface ThemeParts {
  /** For the theme picker: 640 by 400, taken from the demo. */
  preview: string
  /** Background, block, accent: drawn in the theme picker. */
  swatch: [string, string, string]
  scheme: 'dark' | 'light'
  /** CSS custom properties read by the interface, see src/ui/ui.css. */
  vars: Record<`--${string}`, string>
  /** Needed by themes that use the city. */
  look?: Look
  /** Shown once per session; must call onDone, and must cope with no data. */
  Intro: LazyExoticComponent<ComponentType<{ onDone: () => void }>>
  scene: () => Promise<{ default: ThemeScene }>
  /** Pieces of its own, played instead of the usual ones. */
  music?: Piece[]
  /** The eye goes round by itself while nobody touches anything. The reader can turn it off. */
  cruise?: boolean
  /** A layer over the whole window, interface included. The reader can turn it off. */
  Screen?: ComponentType
  /** The instrument of whoever answers questions, inside an SVG of 32 by 32. It has a class of its own if it moves. */
  Badge?: ComponentType
  /** The picture while an answer is awaited. Moves by `transform`, `opacity`, `offset-distance` or `stroke-dashoffset`. */
  Wait?: ComponentType<{ way: Way }>
}
export type Theme = ThemeAbout & ThemeParts
