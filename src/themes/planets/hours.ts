import type { Hours } from '../../../shared/rules/daylight.ts'

/** Space stays dark. Only its tint and the strength of the light follow the hour: a blue moon would turn the pink of one group into the violet of another. */
export const hours: Hours = {
  usual: 'day',
  night: { background: '#010206', sun: '#f7f1ee', power: 1.95 },
  glow: { background: '#0b0510', sun: '#ffeedb', power: 2.2 },
  day: { background: '#040915', sun: '#fff4e2', power: 2.4 },
}
