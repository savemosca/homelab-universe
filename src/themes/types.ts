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

/** Where the app puts what shows something in a room for headsets: each a matrix of 16 numbers, looking along its z. Any may be missing. */
export interface Places {
  /** Glass of a television, 0.37 wide and 0.28 high. Each shows a machine. */
  screens?: number[][]
  /** Round boards of 0.84 to the edge, with a lamp for every app and machine. */
  boards?: number[][]
  /** The first has the hour of the map, the second that of the world. */
  clocks?: number[][]
  /** Reels of tape that turn while readings come in. */
  reels?: number[][]
  /** The name of the homelab, 2.3 wide. */
  sign?: number[]
}
/** A room round the table, as art/room makes it: `room.glb`, `table.glb`, a picture for each of their meshes, and a `-light` one of all. */
export interface Hall { files: Record<string, string>; places: Places }

/**
 * Where one is in a headset, other than in the middle of the map: a switch under Appearance goes there. Without it there is no
 * switch, and the map is before you as it is.
 */
export interface Place {
  /** On the switch, such as *Control room*. */
  name: string
  /** What it is, under the name. */
  note: string
  /** A room round a table with keys that projects the map. Without it the theme draws the place itself, while `usePlace()` says so. */
  hall?: () => Promise<{ default: Hall }>
  /** Colour of the light in the hall. White leaves it as it was painted; it can only take away. */
  light?: string
  /** Keys of the table, whose words have the colour `--ink`. */
  keys?: string
  /** Frames of the screens. */
  frames?: string
}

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
  /** Its place in a headset. */
  place?: Place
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
