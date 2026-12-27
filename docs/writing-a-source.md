# Writing a source

A source is one folder in `server/sources/` with an `index.ts`. Nothing has to be registered: its name becomes a section of the config, checked by its schema.

```ts
import { z } from 'zod'
import { credentials, getJson, id, makeBody, ONE, oneOf, secure, source } from '../source.ts'

interface Listed { uuid: string; hostname: string; running: boolean }

export default source({
  id: 'example',          // the name of the folder
  name: 'Example',
  order: 20,              // 10 to 30 finds things, 40 to 60 completes them, 90 looks at the finished map
  schema: z.strictObject({ url: secure, system: id.optional(), ...credentials }).refine(oneOf, ONE),
  systems: ({ system }) => ({ system }),
  open: (settings, lab) => ({
    async read(signal) {
      const { data: { token } } = await lab.secrets(settings, 'token')
      const list = await getJson<Listed[]>('Example', new URL('/api/machines', settings.url), { headers: { authorization: `Bearer ${token}` }, signal })
      return (draft) => draft.add(list.map((m) => makeBody({
        id: `vm/${m.uuid}`, systemId: settings.system ?? lab.place(), kind: 'vm', name: m.hostname, status: m.running ? 'healthy' : 'dormant',
      })))
    },
  }),
})
```

[`server/sources/source.ts`](../server/sources/source.ts) is the whole contract, with a comment on every part. The two steps matter:

- **`read` asks.** It may take its time and may fail. Throw `new Trouble('…')` with words that a reader understands; the message of any other error is not shown.
- **What it returns writes.** It runs at every refresh, also when a later `read` has failed, so it must not change what it holds. It may return one sentence for the reader.

## Good to know

- `lab.place(namespace)` gives the system that claims a namespace, or the first.
- Machines of a hypervisor go through `mergeMachines` in [`machines.ts`](../server/sources/machines.ts), which completes those that are already on the map.
- An app is placed by its moons: give each copy the `nodeId` of its machine.
- `draft.runs.set(id, { images, names })` lets other sources know what an app runs.
- `every` slows the readings down. `forget: true` drops the last reading when a new one fails, for things that must not be old, such as a battery.
- Give `signal` to every request.

## Before the pull request

- **Only reading.** If the program has a role that can only read, say in the docs which one. If it has none, say what else the token could do.
- **Nothing private leaves.** People, their devices and their addresses are counted, not named.
- **Do not lock accounts.** After a refused login wait for new credentials; `version` of `lab.secrets` tells when they change.
- **Test the part that maps**, with invented answers: `server/sources/proxmox/proxmox.test.ts` is a short example. Never paste answers from your own homelab without changing names, addresses and IDs.
- Add a section to [sources.md](sources.md) and a line to the table in the README.
