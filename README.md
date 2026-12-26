# homelab-universe

Explore a homelab as a living 3D universe. Every group of services is a solar system, every app, node, machine and
network is a world, and what moves on it means something. Themes are swappable.

![A system seen up close](docs/system.jpg)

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
| `?` | what each sign in the sky means |

## What the data comes from

- **Kubernetes**, read only: workloads, pods, nodes, volumes, CronJobs, HTTPRoutes and metrics. It only lists, and never
  reads Secrets. Names, icons and descriptions come from the `gethomepage.dev/*` annotations when present.
- **Inventory**: machines, devices and networks written in the config, with an optional TCP check. Without a check a
  world is shown as "Not monitored", never as healthy.

The kubeconfig must be named in the config. The current `kubectl` context is never used on its own, because it may point
to a different cluster.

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
