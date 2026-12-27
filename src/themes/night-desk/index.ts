import { lazy } from 'react'
import { Crt } from '../crt/Crt.tsx'
import type { ThemeParts } from '../types.ts'
import { Badge, Wait } from './Desk.tsx'
import preview from './preview.webp'

export default {
  preview, Badge, Wait,
  swatch: ['#0b2740', '#ffc940', '#c8ff1f'],
  scheme: 'dark',
  vars: {
    '--bg': '#050b1a', '--ink': '#f4f6f2', '--dim': '#a5ada6', '--line': '#ffffff24',
    '--panel': '#0a1226eb', '--raise': '#ffffff12', '--accent': '#c8ff1f', '--on-accent': '#0b1000',
    '--healthy': '#7fe8a4', '--degraded': '#ffb038', '--down': '#ff5a4d', '--dormant': '#9ecbe8', '--unknown': '#98a0a8',
    '--radius': '4px', '--glow': '0 0 34px #c8ff1f38', '--shade': '#050b1a',
    '--display': "'Figtree Variable', system-ui, sans-serif", '--mono': "'IBM Plex Mono', ui-monospace, monospace",
  },
  look: {
    background: '#050b1a', free: '#d9ffd0', board: '#2b3550', boardEdge: '#50666a', chassis: '#26314a', chassisEdge: '#c8ff1f',
    overhead: '#4b5876', faded: '#2a3450', dead: '#191d2b', down: '#ff3b24', degraded: '#ffab2e', healthy: '#8dffb0', dormant: '#56627e',
    cable: '#c8ff1f', water: '#0d3550', rock: '#3d3f63', shore: '#7a7568', grass: '#2f7a55', tree: '#3f9a68', road: '#151c2e',
    window: '#ffcf7a', ink: '#fbf8f0', light: 1.7,
  },
  Intro: lazy(() => import('./Intro.tsx')),
  scene: () => import('./scene.tsx'),
  Screen: Crt,
} satisfies ThemeParts
