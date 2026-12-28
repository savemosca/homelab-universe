import { about } from '../core/about.ts'
import { useStore } from '../core/store.ts'
import { mayManage } from './Door.tsx'
import { Facts, Out, StatusDot } from './bits.tsx'

const REPO = 'https://github.com/savemosca/homelab-universe'

export function About() {
  const { mode, generatedAt, sources } = useStore((s) => s.universe!)
  const light = useStore((s) => s.light), open = useStore((s) => s.connection === 'open')
  const built = new Date(about.built).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <>
      <p className="lead">Homelab universe is a live map of a homelab: what runs, where it runs, and what stops when a machine does. It only reads, and changes nothing.</p>
      <Facts rows={[
        ['Version', <><Out to={`${REPO}/releases/tag/v${about.version}`}>{about.version}</Out>{about.commit && <span className="quiet">commit <Out to={`${REPO}/commit/${about.commit}`}>{about.commit}</Out></span>}</>],
        ['Built', built],
        ['Author', <Out to="https://github.com/savemosca">savemosca</Out>],
        ['Source', <Out to={REPO}>{REPO.slice(8)}</Out>],
        ['Licence', <Out to={`${REPO}/blob/main/LICENSE`}>AGPL-3.0-or-later</Out>],
      ]} />
      {!mayManage() && <><h3>Sources</h3>
      <ul className="rows">{sources.map((s) => <li key={s.id}><StatusDot status={s.ok ? 'healthy' : 'down'} /><span className="grow">{s.name}{s.message && <small>{s.message}</small>}</span><small>{s.ok ? 'Connected' : 'Not answering'}</small></li>)}</ul></>}
      <p className="fine">{mode === 'demo' ? 'These are invented data.' : open ? `Last reading at ${new Date(generatedAt).toLocaleTimeString('en-GB')}.` : 'The server is not answering.'} Detail is {light ? 'light' : 'full'}.</p>
      <div className="actions"><button className="button ghost" onClick={() => useStore.getState().set({ panel: undefined, phase: 'intro' })}>Replay the intro</button></div>
      <h3>Made with</h3>
      <p className="fine">
        <Out to="https://threejs.org">three.js</Out>, <Out to="https://r3f.docs.pmnd.rs">React Three Fiber</Out>, <Out to="https://react.dev">React</Out> and <Out to="https://fastify.dev">Fastify</Out>. Icons from <Out to="https://dashboardicons.com">Dashboard Icons</Out>, <Out to="https://selfh.st/icons/">selfh.st</Out>, <Out to="https://simpleicons.org">Simple Icons</Out> and <Out to="https://pictogrammers.com/library/mdi/">Material Design Icons</Out>; logos belong to their owners. Type: Figtree and IBM Plex Mono, SIL Open Font License. The music is played by the page itself, note by note.
      </p>
    </>
  )
}
