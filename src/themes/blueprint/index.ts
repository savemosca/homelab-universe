import { lazy } from 'react'
import type { ThemeParts } from '../types.ts'
import { Badge, Wait } from './Desk.tsx'
import preview from './preview.webp'

export default {
  preview, Badge, Wait,
  swatch: ['#e9eff5', '#1d4fa0', '#e4481f'],
  scheme: 'light',
  vars: {
    '--bg': '#e9eff5', '--ink': '#10294f', '--dim': '#4a6085', '--line': '#1d4fa04d',
    '--panel': '#f6f9fcf2', '--raise': '#1d4fa014', '--accent': '#1d4fa0', '--on-accent': '#ffffff',
    '--healthy': '#1c7a4c', '--degraded': '#a86100', '--down': '#cc2f14', '--dormant': '#5b7796', '--unknown': '#66758a',
    '--radius': '0px', '--glow': 'none', '--shade': '#e9eff5',
    '--display': "'Figtree Variable', system-ui, sans-serif", '--mono': "'IBM Plex Mono', ui-monospace, monospace",
  },
  look: {
    background: '#e9eff5', free: '#1d4fa0', board: '#f8fbfd', boardEdge: '#1d4fa0', chassis: '#dfe8f2', chassisEdge: '#1d4fa0',
    overhead: '#cddaea', faded: '#e6edf5', dead: '#c9ced6', down: '#e4481f', degraded: '#f0a02c', healthy: '#1c9a5c', dormant: '#b7c4d4',
    cable: '#e4481f', water: '#e9eff5', rock: '#dfe8f2', shore: '#dfe8f2', grass: '#d5ecdc', tree: '#1c9a5c', road: '#e9eff5', window: '#ffffff', ink: '#0c1c38', flat: '#1d4fa0', light: 0,
    // The paper under the window by day, and under the lamp at night.
    hours: { usual: 'day', night: { background: '#ece8e0' }, glow: { background: '#eeeae6' }, day: { background: '#e9eff5' } },
  },
  // Daylight from the north, as in a drawing office.
  headset: { light: '#dde8ff' },
  Intro: lazy(() => import('./Intro.tsx')),
  scene: () => import('./scene.tsx'),
} satisfies ThemeParts
