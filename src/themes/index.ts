import { lazy } from 'react'
import { Crt } from './deep-space/Crt.tsx'
import type { Theme } from './types.ts'

export const themes: Theme[] = [
  {
    id: 'deep-space',
    name: 'Deep space',
    blurb: 'Low-poly worlds around burning stars, started from an old CRT.',
    swatch: ['#020304', '#ffc940', '#c8ff1f'],
    scheme: 'dark',
    vars: {
      '--bg': '#020304', '--ink': '#f4f6f2', '--dim': '#a5ada6', '--line': '#ffffff24',
      '--panel': '#080d0ceb', '--raise': '#ffffff12', '--accent': '#c8ff1f', '--on-accent': '#0b1000',
      '--healthy': '#7fe8a4', '--degraded': '#ffb038', '--down': '#ff5a4d', '--dormant': '#9ecbe8', '--unknown': '#98a0a8',
      '--radius': '4px', '--glow': '0 0 34px #c8ff1f38', '--shade': '#020304',
      '--display': "'Figtree Variable', system-ui, sans-serif", '--mono': "'IBM Plex Mono', ui-monospace, monospace",
    },
    Intro: lazy(() => import('./deep-space/Intro.tsx')),
    scene: () => import('./deep-space/scene.tsx'),
    Screen: Crt,
    legend: [
      { sign: 'Star', meaning: 'Where it runs: the machine its planets run on. What it does: the purpose they share' },
      { sign: 'Arc around a star', meaning: 'Memory used on that node; amber above 85%' },
      { sign: 'Dashed circle', meaning: 'One physical machine: everything inside stops together' },
      { sign: 'Planet size', meaning: 'Memory in use' },
      { sign: 'Spin and flying birds', meaning: 'CPU in use' },
      { sign: 'Buildings and trees', meaning: 'More memory, more life' },
      { sign: 'Moons', meaning: 'One for each running replica' },
      { sign: 'White ring', meaning: 'Persistent storage; a second ring means it is shared' },
      { sign: 'Flag', meaning: 'It has a web page you can open' },
      { sign: 'Comet', meaning: 'It has a scheduled job' },
      { sign: 'Falling meteors', meaning: 'A container restarted in the last 24 hours' },
      { sign: 'Amber, pulsing air', meaning: 'Degraded' },
      { sign: 'Scorched, red air', meaning: 'Down' },
      { sign: 'Frozen and still', meaning: 'Asleep, scaled to zero' },
      { sign: 'Asteroid belt', meaning: 'Claimed storage: more rocks, more space' },
      { sign: 'Skyline', meaning: 'A Kubernetes node: taller means more memory in use' },
    ],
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
    Intro: lazy(() => import('./blueprint/Intro.tsx')),
    scene: () => import('./blueprint/scene.tsx'),
    legend: [
      { sign: 'Disc', meaning: 'The machine its globes run on, or the purpose they share' },
      { sign: 'Arc around a disc', meaning: 'Memory used on that node; red above 85%' },
      { sign: 'Dashed circle', meaning: 'One physical machine' },
      { sign: 'Globe size', meaning: 'Memory in use' },
      { sign: 'Rotation', meaning: 'CPU in use' },
      { sign: 'Small circles', meaning: 'One for each running replica' },
      { sign: 'Outer ring', meaning: 'Persistent storage' },
      { sign: 'Red cross', meaning: 'Down' },
      { sign: 'Amber square', meaning: 'Degraded' },
      { sign: 'Faint globe', meaning: 'Asleep, scaled to zero' },
    ],
  },
]

export const themeById = (id: string) => themes.find((t) => t.id === id) ?? themes[0]
