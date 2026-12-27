import { lazy } from 'react'
import { Crt } from '../crt/Crt.tsx'
import type { ThemeParts } from '../types.ts'
import { Badge, Wait } from './Desk.tsx'
import preview from './preview.webp'

export default {
  preview, Badge, Wait,
  swatch: ['#04050c', '#ffc940', '#c8ff1f'],
  scheme: 'dark',
  vars: {
    '--bg': '#020308', '--ink': '#f4f6f2', '--dim': '#a5ada6', '--line': '#ffffff24',
    '--panel': '#090b16eb', '--raise': '#ffffff12', '--accent': '#c8ff1f', '--on-accent': '#0b1000',
    '--healthy': '#7fe8a4', '--degraded': '#ffb038', '--down': '#ff5a4d', '--dormant': '#9ecbe8', '--unknown': '#98a0a8',
    '--radius': '4px', '--glow': '0 0 34px #c8ff1f38', '--shade': '#020308',
    '--display': "'Figtree Variable', system-ui, sans-serif", '--mono': "'IBM Plex Mono', ui-monospace, monospace",
  },
  place: { name: 'Control room', note: 'In the headset: a table that projects the galaxy, in a room round it. Off, you are in the galaxy', hall: () => import('./room/index.ts') },
  Intro: lazy(() => import('./Intro.tsx')),
  scene: () => import('./scene.tsx'),
  Screen: Crt,
} satisfies ThemeParts
