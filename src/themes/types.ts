import type { ComponentType, LazyExoticComponent } from 'react'
import type { Rect } from '../core/layout.ts'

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
}

/** What a theme adds to the city drawn by src/scene. */
export interface CityParts {
  Backdrop: ComponentType<{ bounds: Rect }>
  Effects: ComponentType
}

/** The 3D half of a theme, loaded on demand: the shared city in its own look, or a world of its own. */
export type ThemeScene = CityParts | { World: ComponentType }

export interface Theme {
  id: string
  name: string
  blurb: string
  /** Background, block, accent: drawn in the theme picker. */
  swatch: [string, string, string]
  /** Drawing for the browser tab, in a 32 by 32 square. */
  tab: string
  scheme: 'dark' | 'light'
  /** CSS custom properties read by the interface, see src/ui/ui.css. */
  vars: Record<`--${string}`, string>
  /** Needed by themes that use the city. */
  look?: Look
  /** How to read the picture: an SVG path in a 40 by 24 box, and what it means. */
  legend: [string, string][]
  /** Shown once per session; must call onDone, and must cope with no data. */
  Intro: LazyExoticComponent<ComponentType<{ onDone: () => void }>>
  scene: () => Promise<{ default: ThemeScene }>
  /** A layer over the whole window, interface included. The reader can turn it off. */
  Screen?: ComponentType
}
