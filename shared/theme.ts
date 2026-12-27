/** What is known about a theme without drawing it: plain data, read by the page and by the server. */
import type { SkyWords } from './rules/words.ts'

/** One thing that is seen, what it means, and a drawing of it: path in a 40 by 24 box, colour, and width if it is a line. */
export interface Sign { name: string; text: string; art: [path: string, color: string, line?: number][] }
export interface LegendGroup { title: string; signs: Sign[] }

/** Whoever answers questions, and the words for the wait. */
export interface Desk { name: string; greeting: string; /** The line above an answer. */ from: string; aim: string; asking: string; reading: string; thinking: string }

/** How a voice sounds that reads an answer out. */
export interface Sound {
  /** The lowest and highest tone that gets through, in Hz: a telephone is 300 to 3400. */
  band: [low: number, high: number]
  /** 0 is clean, 1 an old radio. More than 0.4 is hard to understand. */
  grit?: number
  /** How much echo of a room, 0 to 1, and how long it lasts in seconds. */
  room?: [level: number, seconds: number]
  /** A tone before the first word and after the last, in Hz. */
  tones?: [before: number, after: number]
}

export interface ThemeAbout {
  /** Same as the name of its folder. */
  id: string
  /** Place in the list. The first is where everybody starts. */
  order: number
  name: string
  blurb: string
  /** Every sign that the picture uses, in groups. */
  legend: LegendGroup[]
  /** It shows the events and signs of the sky: comets, craters, barrier tape. See server/signs.ts. */
  sky?: boolean
  /** What those events and signs are called here. Without it, as on the planets. */
  words?: SkyWords
  desk?: Desk
  /** How the assistant speaks here: who it is, and what the words of this theme stand for. */
  voice?: string
  /** How that voice sounds. Without it as the speech model made it. */
  sound?: Sound
  /** Turns of phrase for answers that are read out. Two are offered each time, so that they do not wear out. They must be true whatever the answer is. */
  phrases?: Record<'it' | 'en', string[]>
}

export const grey = '#98a0a8', white = '#e9edf0', lime = '#b4e61c', amber = '#ffb038', red = '#ff5a4d', gold = '#ffc940', blue = '#7db8ff', violet = '#b07cf0', green = '#35b487', orange = '#ff8a3c'
export const disc = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0z`

/** For themes that recolour the city: `land` is what a machine is called there. */
export const cityLegend = (land: string, down: string): LegendGroup[] => [
  { title: 'Buildings', signs: [
    { name: 'Building', text: 'An app. A larger plot is more memory.', art: [['M3 4h19v17H3z', gold], ['M26 12h9v9h-9z', violet]] },
    { name: 'Height and lit windows', text: 'How much CPU it uses.', art: [['M6 2h11v20H6z', blue], ['M23 15h11v7H23z', blue], ['M8.500 5h2v3h-2zM12.500 5h2v3h-2zM8.500 11h2v3h-2z', '#fff3c0']] },
    { name: 'Colour', text: 'Its group, as in the list on the main page.', art: [['M3 6h9v12H3z', gold], ['M15.500 6h9v12h-9z', violet], ['M28 6h9v12h-9z', green]] },
  ] },
  { title: 'Land', signs: [
    { name: land, text: 'A machine, with everything that runs on it.', art: [['M3 9l6-5h22l6 5v6l-6 5H9l-6-5z', grey]] },
    { name: 'Green land', text: 'Free memory.', art: [['M2 16h36v6H2z', green], ['M11 3l6 13H5zM28 6l5 10H23z', '#3f9a68']] },
    { name: 'Long hall', text: 'Memory used by the system and by the agents on every node.', art: [['M3 10h34v11H3z', grey], ['M8 5h4v5H8zM16 5h4v5h-4z', white]] },
    { name: 'Cars', text: 'More apps, more cars. More CPU, more speed.', art: [['M2 18h36', grey, 1.6], ['M8 11h9v5H8zM24 11h9v5h-9z', gold]] },
  ] },
  { title: 'State', signs: [
    { name: 'Amber building', text: 'The app is degraded.', art: [['M13 4h14v18H13z', amber]] },
    { name: 'Red building or edge', text: 'It is down, or would fit nowhere in a simulation.', art: [['M13 4h14v18H13z', down]] },
    { name: 'Cables', text: 'What the chosen app needs, and what needs it.', art: [['M5 20q15-32 30 0', lime, 2], [disc(5, 20, 2.4), lime], [disc(35, 20, 2.4), lime]] },
    { name: 'Building in flight', text: 'The app has moved to another node.', art: [['M5 21Q18 2 28 7', grey, 1.4], ['M27 3h9v9h-9z', violet]] },
  ] },
]
