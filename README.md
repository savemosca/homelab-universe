# homelab-universe

See where everything in a homelab runs, how much room it takes, and what happens when a machine stops.

A physical machine is an island in the sea. Every node on it is a district as wide as its memory, and every app is a
building.

| Sign | Means |
| --- | --- |
| Footprint of a building | memory in use (the smallest apps are drawn a little larger, to stay clickable) |
| Height and lit windows | CPU, on a logarithmic scale |
| Green land with trees | free memory, with the amount written on it |
| Grey hall | memory used by the system and the node agents |
| Colour | purpose; apps with the same purpose stand together |
| Red building, or amber blinking lights | down, or degraded |
| Masts on a roof | one per pod, blinking faster with more CPU |
| Cars around a district | more apps, more cars; more CPU, more speed |

- **Select an app** to see its node, the host under it, where its data lives and what it needs, with lines to each.
- **What if it stops?** On a worker, the lights go out and its apps fly to the green land of the other workers;
  those with no room end on an island of their own. On a host or a file server, everything that depends on it stops. It only simulates; nothing is touched.
- When a pod really moves, its building flies to the new node.

![A demo homelab as an island at night](docs/island.jpg)
![Simulated loss of a node: its lights are out, and apps with no room are red](docs/simulation.jpg)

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

Click a node, then an app. Click a purpose in the list to highlight its apps. The address bar always holds the current
place, so any view can be bookmarked.

| Key | Does |
| --- | --- |
| `←` `→` | previous or next node or group, or app inside it |
| `Esc` | go back one level |
| `/` or `⌘K` | search by name, node, share, address or status |

## What the data comes from

- **Kubernetes**, read only: workloads, pods, nodes, volumes, CronJobs, HTTPRoutes and metrics. It only lists, and never
  reads Secrets. Names, icons and descriptions come from the `gethomepage.dev/*` annotations when present.
- **Inventory**: machines, devices and networks written in the config, with an optional TCP check. Without a check a
  machine is shown as "Not monitored", never as healthy.

The kubeconfig must be named in the config. The current `kubectl` context is never used on its own, because it may point
to a different cluster.

## Limits of the simulation

It follows pod placement, share servers named in `storageHosts`, and the `links` in the config. A dependency nobody
declared, such as an app that needs a database, is not seen. The room left on other workers is judged on memory in use,
while Kubernetes schedules on requests, node selectors and GPUs. Apps are placed largest first, each on the worker with the
most free memory.

## Access

There is no login. The server listens on `127.0.0.1` only; put an authenticating proxy in front before exposing it.

## Layout

```
shared/universe.ts   the contract: all that a theme knows about the homelab
server/              collectors, snapshot loop, icon proxy, live events
src/core/            what goes where, layout, failure simulation, state
src/scene/           islands, buildings, traffic, lines, camera: the same for every theme
src/ui/              side panel, search; coloured by the theme
src/themes/          one folder per theme
```

To add a theme, see [docs/themes.md](docs/themes.md).
