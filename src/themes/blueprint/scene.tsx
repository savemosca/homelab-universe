import type { Rect } from '../../core/layout.ts'
import type { ThemeScene } from '../types.ts'

/** Drafting paper. */
const Backdrop = ({ bounds }: { bounds: Rect }) => (
  <gridHelper args={[320, 160, '#a9c0de', '#d3dfed']} position={[bounds.x, -1.35, bounds.z]} />
)

export default { Backdrop, Effects: () => null } satisfies ThemeScene
