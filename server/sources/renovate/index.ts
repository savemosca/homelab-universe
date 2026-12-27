import { z } from 'zod'
import { Trouble } from '../../trouble.ts'
import { credentials, ONE, oneOf, source, text } from '../source.ts'

export interface Update { title: string; /** Images or packages it is about. */ names: string[]; to?: string }
const EVERY = 15 * 60000

/** Without the parts that all names of Docker Hub may leave out. */
export const plainImage = (ref: string) => ref.split('@')[0].replace(/:[^/:]*$/, '').replace(/^(?:index\.)?docker\.io\//, '').replace(/^library\//, '').toLowerCase()

/** The updates that Renovate lists as waiting or open on its dashboard; those that someone turned down are left out. */
export function waiting(dashboard: string): Update[] {
  const out: Update[] = []
  for (const [, action, rest] of dashboard.split('## Detected Dependencies')[0].matchAll(/^ *- \[[ x]\] <!-- (\w+)-branch=\S+ -->(.+)$/gm)) {
    if (action === 'recreate') continue
    const title = rest.replace(/^\[(.+)\]\(\S+\)/, '$1').replace(/^\w+(?:\([^)]*\))?!?: */, '').trim(), said = title.replace(/ \(`.*$/, '')
    const listed = [...title.matchAll(/`([^`]+)`/g)].map(m => m[1])
    const one = said.match(/^update (?:helm release |dependency )?(\S+?)(?: docker tag| docker digest| digest)? to (\S+)/i)
    out.push({ title: said, names: listed.length ? listed : one ? [one[1]] : [], to: one?.[2] })
  }
  return out
}

/** An update names images, or a chart; then the chart's name is on what it installed. */
export function updateFor(updates: Update[], { images, names }: { images: string[]; names: string[] }) {
  const plain = images.map(plainImage)
  const u = updates.find(u => u.names.some(n => plain.includes(plainImage(n)) || names.includes(n.toLowerCase())))
  return u && (u.to ?? 'a newer version')
}

export default source({
  id: 'renovate', name: 'Renovate', order: 60,
  schema: z.strictObject({
    repo: text.regex(/^[\w.-]+\/[\w.-]+$/, 'Expected owner/name'), dashboard: text.default('Dependency Dashboard'),
    /** `token`. */
    ...credentials,
  }).refine(oneOf, ONE),
  open: (settings, lab) => ({
    every: EVERY,
    async read(signal) {
      const { data: { token } } = await lab.secrets(settings, 'token')
      const reply = await fetch(`https://api.github.com/repos/${settings.repo}/issues?state=open&creator=app/renovate&per_page=100`, { headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'homelab-universe' }, redirect: 'error', signal }).catch(() => { throw new Trouble('GitHub is not answering') })
      if (!reply.ok) throw new Trouble(`GitHub answered ${reply.status}`)
      const board = (await reply.json() as { title: string; body: string | null; pull_request?: unknown }[]).find(i => !i.pull_request && i.title === settings.dashboard)
      if (!board) throw new Trouble('there is no dashboard issue')
      const updates = waiting(board.body ?? '')
      return ({ find, runs }) => { for (const [id, what] of runs) { const app = find(id), to = updateFor(updates, what); if (app && to) app.update = to } }
    },
  }),
})
