import type { Hours } from '../../../shared/rules/daylight.ts'

/** Space stays dark. Only its tint and the light on the planets follow the hour. */
export const hours: Hours = {
  usual: 'day',
  night: { background: '#010206', sun: '#dfe6ff' },
  glow: { background: '#0b0510', sun: '#ffdcbc' },
  day: { background: '#040915', sun: '#fff4e2' },
}
