import type { ComponentType, LazyExoticComponent } from 'react'
import type { Body, LinkKind } from '../../shared/universe.ts'
import type { Group } from '../core/arrange.ts'
import type { SystemLayout } from '../core/layout.ts'

/** far = seen from the universe, near = its system is open, close = in focus. */
export type Detail = 'far' | 'near' | 'close'

export interface PlanetProps { body: Body; radius: number; detail: Detail; systemColor: string }
/** system.star is the machine this group runs on, when there is one. */
export interface StarProps { system: Group; layout: SystemLayout; active: boolean }
export interface OrbitProps { radius: number; color: string; active: boolean }
/** Points are relative to the scene; read them each frame, the ends may move. */
export interface LinkProps { from: () => [number, number, number]; to: () => [number, number, number]; kind: LinkKind }

/** The 3D half of a theme, loaded on demand. */
export interface ThemeScene {
  Backdrop: ComponentType<{ radius: number }>
  Star: ComponentType<StarProps>
  Planet: ComponentType<PlanetProps>
  Orbit: ComponentType<OrbitProps>
  Link: ComponentType<LinkProps>
  /** Circle around everything inside the physical host. */
  Boundary: ComponentType<{ radius: number; alarm: boolean }>
  Effects: ComponentType
}

export interface Theme {
  id: string
  name: string
  blurb: string
  /** Background, star, accent: drawn in the theme picker. */
  swatch: [string, string, string]
  scheme: 'dark' | 'light'
  /** CSS custom properties read by the interface, see src/ui/ui.css. */
  vars: Record<`--${string}`, string>
  /** Shown once per session; must call onDone, and must cope with no data. */
  Intro: LazyExoticComponent<ComponentType<{ onDone: () => void }>>
  scene: () => Promise<{ default: ThemeScene }>
  /** A layer over the whole window, interface included. The reader can turn it off. */
  Screen?: ComponentType
  /** What the reader sees and what it means in this theme. */
  legend: { sign: string; meaning: string }[]
}
