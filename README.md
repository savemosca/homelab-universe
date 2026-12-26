# homelab-universe

Explore a homelab as a living 3D universe, and see where everything runs.

- **Where it runs**: every node is a star, and the apps orbiting it are the ones running on it now. A dashed circle
  encloses all that shares one physical machine. When a pod moves, its planet flies to the new node.
- **What it does**: the same worlds grouped by purpose.
- **What if it stops?** Pick a node, a hypervisor or a file server and see which apps stop, which lose a copy, and
  whether the other workers have the memory to take over. It only simulates; nothing is touched.

Everything that moves means something, and themes are swappable.

![Every node of a homelab as a solar system, inside the machine they share](docs/system.jpg)

## Run

Needs Node 24 or later.

```bash
npm install
npm run build
DEMO=1 npm start      # an invented homelab, nothing is contacted
```

Open <http://localhost:8420>. For the real one, copy `config/universe.example.yaml` to `config/universe.local.yaml`
(ignored by git), edit it, and run `npm start`. See [docs/configuration.md](docs/configuration.md).

`npm run dev` serves the interface on port 5173 with hot reload. `npm test` and `npm run typecheck` check the code.

## Use

Click a system, then a world, or press **Start the tour**. The address bar always holds the current place, so any view
can be bookmarked.

| Key | Does |
| --- | --- |
| `←` `→` | previous or next system or world |
| `Esc` | go back one level |
| `/` or `⌘K` | search by name, namespace, address or status |
| `V` | switch between where it runs and what it does |
| `?` | what each sign in the sky means |

## What the data comes from

- **Kubernetes**, read only: workloads, pods, nodes, volumes, CronJobs, HTTPRoutes and metrics. It only lists, and never
  reads Secrets. Names, icons and descriptions come from the `gethomepage.dev/*` annotations when present.
- **Inventory**: machines, devices and networks written in the config, with an optional TCP check. Without a check a
  world is shown as "Not monitored", never as healthy.

The kubeconfig must be named in the config. The current `kubectl` context is never used on its own, because it may point
to a different cluster.

## Limits of the simulation

It follows pod placement, share servers named in `storageHosts`, and the `links` in the config. A dependency nobody
declared, such as an app that needs a database, is not seen. The room left on other workers is judged on memory in use,
while Kubernetes schedules on requests, node selectors and GPUs.

## Access

There is no login. The server listens on `127.0.0.1` only; put an authenticating proxy in front before exposing it.

## Layout

```
shared/universe.ts   the contract: all that a theme knows about the homelab
server/              collectors, snapshot loop, icon proxy, live events
src/core/            layout of the universe, state, navigation
src/scene/           camera, orbits, picking, labels: the same for every theme
src/ui/              captions, details, search; coloured by the theme
src/themes/          one folder per theme
```

To add a theme, see [docs/themes.md](docs/themes.md).
