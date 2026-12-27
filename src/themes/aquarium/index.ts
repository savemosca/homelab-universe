import { lazy } from 'react'
import { Crt } from '../crt/Crt.tsx'
import type { ThemeParts } from '../types.ts'
import { Badge, Wait } from './Desk.tsx'
import { pieces } from './music.ts'
import preview from './preview.webp'

export default {
  preview, Badge, Wait,
  music: pieces, cruise: true,
  swatch: ['#0b4a5e', '#ffc940', '#ff8f6b'],
  scheme: 'dark',
  vars: {
    '--bg': '#041824', '--ink': '#f2fbfb', '--dim': '#a3c2c9', '--line': '#bff4ff2b',
    '--panel': '#06222fee', '--raise': '#bff4ff14', '--accent': '#ff9d7c', '--on-accent': '#2a0c02',
    '--healthy': '#7fe8b4', '--degraded': '#ffb038', '--down': '#ff6a5c', '--dormant': '#a9c6d6', '--unknown': '#9aa9ae',
    '--radius': '12px', '--glow': '0 0 34px #ff8f6b38', '--shade': '#041824',
    '--display': "'Figtree Variable', system-ui, sans-serif", '--mono': "'IBM Plex Mono', ui-monospace, monospace",
  },
  place: { name: 'At home', note: 'In the headset: the tank stands on a table in a room at night. Off, you are in the water' },
  Intro: lazy(() => import('./Intro.tsx')),
  scene: () => import('./scene.tsx'),
  Screen: Crt,
} satisfies ThemeParts
