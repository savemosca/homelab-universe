/** Reads the config and asks every source once: `npm run check`. It changes nothing, and tells what to correct. */
import { loadConfig } from './config.ts'
import { snapshots } from './snapshot.ts'
import { gate } from './access.ts'
import { Settings } from './settings.ts'
import { openbao } from './openbao.ts'

try {
  const config = loadConfig()
  if (!config) console.log('No config was found, so the demo would start.')
  else {
    console.log('The config can be read.')
    await gate(config.access, config.openbao && openbao(config.openbao))
    const { sources, systems, links } = await snapshots(config).refresh(), all = systems.flatMap((s) => s.bodies)
    for (const s of sources) console.log(`${s.ok ? 'ok     ' : 'TROUBLE'} ${s.name}${s.message ? `: ${s.message}` : ''}`)
    console.log(`On the map: ${all.filter((b) => b.kind === 'app').length} apps, ${all.filter((b) => b.kind !== 'app').length} machines, networks and devices, ${links.length} links.`)
    const { users } = await new Settings(process.env.HISTORY_DIR).load()
    if (!config.access && !users.length) console.log('Nobody has to log in: fine on this computer, not on a network. See docs/access.md.')
    if (config.access?.oidc && !config.access.oidc.manage && !config.access.password && !users.length) console.log('Nobody may make links for screens in the app: name who may under `access.oidc.manage`. See docs/access.md.')
    if (sources.some((s) => !s.ok)) process.exitCode = 1
  }
} catch (error) { console.error(error instanceof Error ? error.message : error); process.exitCode = 1 }
process.exit()
