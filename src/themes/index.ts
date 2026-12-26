import { lazy } from 'react'
import { Crt } from './night-desk/Crt.tsx'
import type { Theme } from './types.ts'

export const themes: Theme[] = [
  {
    id: 'night-desk',
    name: 'Night desk',
    blurb: 'Lit blocks on dark boards, seen through an old CRT.',
    swatch: ['#020304', '#ffc940', '#c8ff1f'],
    scheme: 'dark',
    vars: {
      '--bg': '#020304', '--ink': '#f4f6f2', '--dim': '#a5ada6', '--line': '#ffffff24',
      '--panel': '#080d0ceb', '--raise': '#ffffff12', '--accent': '#c8ff1f', '--on-accent': '#0b1000',
      '--healthy': '#7fe8a4', '--degraded': '#ffb038', '--down': '#ff5a4d', '--dormant': '#9ecbe8', '--unknown': '#98a0a8',
      '--radius': '4px', '--glow': '0 0 34px #c8ff1f38', '--shade': '#020304',
      '--display': "'Figtree Variable', system-ui, sans-serif", '--mono': "'IBM Plex Mono', ui-monospace, monospace",
    },
    look: {
      background: '#030506', free: '#8fb39a', board: '#1b2729', boardEdge: '#50666a', chassis: '#070c0d', chassisEdge: '#c8ff1f',
      overhead: '#232e30', faded: '#141c1e', dead: '#1a1413', down: '#ff3b24', degraded: '#ffab2e', healthy: '#9dffb0', dormant: '#5e7280',
      cable: '#c8ff1f', light: 2.1,
    },
    Intro: lazy(() => import('./night-desk/Intro.tsx')),
    scene: () => import('./night-desk/scene.tsx'),
    Screen: Crt,
  },
  {
    id: 'blueprint',
    name: 'Blueprint',
    blurb: 'The same homelab as an engineering drawing on paper.',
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
      cable: '#e4481f', flat: '#1d4fa0', light: 0,
    },
    Intro: lazy(() => import('./blueprint/Intro.tsx')),
    scene: () => import('./blueprint/scene.tsx'),
  },
]

export const themeById = (id: string) => themes.find((t) => t.id === id) ?? themes[0]
