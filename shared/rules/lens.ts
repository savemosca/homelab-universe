import type { Body, Universe } from '../universe.ts'
import { resilience } from './impact.ts'

/** The questions by which the homelab can be coloured. Each puts every body in one group. */
export const lenses = [
  { id: 'purpose', name: 'Purpose', text: 'What each thing is for.' },
  { id: 'data', name: 'Data', text: 'Where each app keeps what it must not lose.' },
  { id: 'reach', name: 'Reach', text: 'From where each app can be opened.' },
  { id: 'spare', name: 'Spare', text: 'What happens to each app if its machine stops.' },
] as const
export type LensId = (typeof lenses)[number]['id']
export interface Group { id: string; name: string; color: string }

const machine: Group = { id: 'machine', name: 'Machines and networks', color: '#6f7d92' }
const idle: Group = { id: 'idle', name: 'Not running', color: '#a9bccb' }
const lost: Group = { id: 'somewhere', name: 'Nobody said where they run', color: '#8f86b8' }
const agent: Group = { id: 'agent', name: 'Node agents, one on every node', color: '#57677f' }
const groups = {
  data: {
    files: { id: 'files', name: 'On a shared file server', color: '#f2a93b' },
    both: { id: 'both', name: 'On a file server and a disk', color: '#e8604c' },
    disk: { id: 'disk', name: 'On a disk of its own', color: '#4f93ff' },
    none: { id: 'none', name: 'Keeps nothing', color: '#4fbf8b' },
  },
  reach: {
    internet: { id: 'internet', name: 'From the internet', color: '#ff5f6d' },
    home: { id: 'home', name: 'From the home network', color: '#4f93ff' },
    inside: { id: 'inside', name: 'No address of its own', color: '#4fbf8b' },
  },
  spare: {
    stays: { id: 'stays', name: 'Stays up, on another copy', color: '#4fbf8b' },
    moves: { id: 'moves', name: 'Restarts on another node', color: '#f2c53b' },
    stops: { id: 'stops', name: 'Stops: no place for it elsewhere', color: '#ff5f6d' },
  },
} satisfies Record<string, Record<string, Group>>

/** Every group of a lens in order, and which one a body is in. */
export function group(u: Universe, lens: LensId): { groups: Group[]; of: (b: Body) => Group } {
  if (lens === 'purpose') { const byId = new Map(u.systems.map((s) => [s.id, s])); return { groups: u.systems, of: (b) => byId.get(b.systemId)! } }
  const { data, reach, spare } = groups, fate = lens === 'spare' ? resilience(u) : undefined
  const app = (b: Body): Group => {
    if (lens === 'data') {
      const files = b.volumes.some((v) => v.source?.startsWith('//')), disk = b.volumes.some((v) => !v.source?.startsWith('//'))
      return files ? (disk ? data.both : data.files) : disk ? data.disk : data.none
    }
    if (lens === 'reach') return b.reach === 'internet' ? reach.internet : b.url ? reach.home : reach.inside
    return b.perNode ? agent : fate!.has(b.id) ? spare[fate!.get(b.id)!] : b.moons.length ? lost : idle
  }
  return { groups: [...Object.values(groups[lens]), agent, lost, idle, machine], of: (b) => (b.kind === 'app' ? app(b) : machine) }
}
