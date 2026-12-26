import { lazy } from 'react'
import { Crt } from './crt/Crt.tsx'
import type { Theme } from './types.ts'

export const themes: Theme[] = [
  {
    id: 'planets',
    name: 'Planets',
    blurb: 'Every machine is a planet, and its apps are the countries on it.',
    swatch: ['#04050c', '#ffc940', '#c8ff1f'],
    tab: '<rect width="32" height="32" rx="7" fill="#07090a"/><circle cx="16" cy="16" r="6" fill="#c8ff1f"/><ellipse cx="16" cy="16" rx="13" ry="5" fill="none" stroke="#c8ff1f" stroke-width="1.6" transform="rotate(-24 16 16)"/>',
    scheme: 'dark',
    vars: {
      '--bg': '#020308', '--ink': '#f4f6f2', '--dim': '#a5ada6', '--line': '#ffffff24',
      '--panel': '#090b16eb', '--raise': '#ffffff12', '--accent': '#c8ff1f', '--on-accent': '#0b1000',
      '--healthy': '#7fe8a4', '--degraded': '#ffb038', '--down': '#ff5a4d', '--dormant': '#9ecbe8', '--unknown': '#98a0a8',
      '--radius': '4px', '--glow': '0 0 34px #c8ff1f38', '--shade': '#020308',
      '--display': "'Figtree Variable', system-ui, sans-serif", '--mono': "'IBM Plex Mono', ui-monospace, monospace",
    },
    legend: [
      ['M8 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0z', 'Planet: a machine, sized by its memory'],
      ['M6 5l8-3 9 2 5 7-4 8-9 3-8-3-3-7z', 'Country: an app, coloured by purpose'],
      ['M2 8q5-5 10 0t10 0 10 0v5q-5 5-10 0t-10 0-10 0z', 'Empty ground, and gap in the ring: free memory'],
      ['M10 12a6 6 0 1 0 12 0a6 6 0 1 0-12 0z M28 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0z', 'Moon: a GPU. Lights at the poles: busy CPU'],
    ],
    Intro: lazy(() => import('./planets/Intro.tsx')),
    scene: () => import('./planets/scene.tsx'),
    Screen: Crt,
  },
  {
    id: 'night-desk',
    name: 'Night island',
    blurb: 'A small city at sea by moonlight, seen through an old CRT.',
    swatch: ['#0b2740', '#ffc940', '#c8ff1f'],
    tab: '<rect width="32" height="32" rx="7" fill="#0b2740"/><circle cx="24" cy="8" r="3" fill="#f4efd8"/><path d="M3 24q13-7 26 0q-13 6-26 0z" fill="#2f6a4a"/><path d="M8 22V13h5v9zM14.500 21.500V8h5v13.500zM21 22v-7h4v7z" fill="#ffc940"/>',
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
    legend: [
      ['M1 3h21v18H1z M25 12h9v9h-9z', 'Building size: memory'],
      ['M4 2h11v20H4z M21 15h11v7H21z', 'Height and lit windows: CPU'],
      ['M12 4l7 16H5z M28 8l6 12H22z', 'Green land: free memory'],
    ],
    Intro: lazy(() => import('./night-desk/Intro.tsx')),
    scene: () => import('./night-desk/scene.tsx'),
    Screen: Crt,
  },
  {
    id: 'blueprint',
    name: 'Blueprint',
    blurb: 'The same homelab as an engineering drawing.',
    swatch: ['#e9eff5', '#1d4fa0', '#e4481f'],
    tab: '<rect width="32" height="32" rx="7" fill="#1d4fa0"/><path d="M6 6h20v20H6zM6 15h11M17 6v20M17 19h9" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M19 8h5v9h-5z" fill="#e4481f"/>',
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
    },
    legend: [
      ['M1 3h21v18H1z M25 12h9v9h-9z', 'Building size: memory'],
      ['M4 2h11v20H4z M21 15h11v7H21z', 'Height and lit windows: CPU'],
      ['M12 4l7 16H5z M28 8l6 12H22z', 'Green land: free memory'],
    ],
    Intro: lazy(() => import('./blueprint/Intro.tsx')),
    scene: () => import('./blueprint/scene.tsx'),
  },
]

export const themeById = (id: string) => themes.find((t) => t.id === id) ?? themes[0]
