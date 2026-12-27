# homelab-universe

See where everything in a homelab runs, how much room it takes, and what happens when a machine stops.

![A demo homelab as planets around their host](docs/planets.jpg)

The physical machine is a sun, and what runs on it goes round it inside the dashed line, the control plane
closest and fastest. They wait while you point at one or visit it. Every node is a planet, and every
app is a country on it. Each machine has a world of its own, with its own sea,
rivers, plants and things to see: ocean, desert, ice, savanna, reef and more.

| Sign | Means |
| --- | --- |
| Size of a planet | memory of the machine (planets without a ring are groups, sized by what they hold) |
| Size of a country | memory in use (the smallest apps are drawn a little larger, to stay clickable) |
| Empty ground, and the gap in the ring | memory not in use; the ring turns amber above 85% |
| Grey land with towers | memory used by the system and the node agents |
| Colour | purpose, or another question chosen above the list; apps of one group are neighbours |
| Amber count under a planet | apps on it that are down or degraded |
| Speed at which a planet turns, lights at its poles | how busy its CPU is |
| Moon | a graphics card, with an arc around it for each share that apps can take; taken ones shine |
| Rings around Networks | one band for each network |
| Glowing disc, in a simulation | apps that would fit nowhere |
| Smoke | down |
| Shooting star | restarted in the last 24 hours |
| Craft in orbit | more apps, more craft; more CPU, more speed |

Close to a planet the names of the largest apps stand still beside it, each tied to its country by a line that follows as the
planet turns. Choose one and the planet turns it to the front and stops. Drag the planet to turn it yourself. Point at any country to read the others.

Apps build on their land, and what they build tells what they are:

| Building | Meaning |
|---|---|
| Lighthouse | has a page that people can open |
| Stack of discs | a database |
| Silos | its volumes, larger for more room |
| Windmill | has scheduled jobs; it turns if one ran in the last ten minutes |
| Twin towers | runs more than one copy |
| Crane | younger than a week |
| Road | joins apps on one planet that need each other or share files |

What moves is work that was really seen: a **rocket** leaves when a scheduled job finishes, a **geyser** rises when an app suddenly
uses much more CPU, and **carts** run on the roads, faster when both apps work harder.

The sky has events of its own. Some mean something:

| Rare sight | Meaning |
|---|---|
| Comet | a job that runs once a day or less has finished |
| Nova | an app that was down is healthy again (amber), or a new app was born (blue) |
| Light through three planets | their orbits have really brought them into line |
| Arches of fire on the star | more frequent when the nodes work harder |
| Storm over a country | the app is degraded |

Others are only for those who stay a while: an old probe on its way out, a shooting star, and many of them on the nights of the
real meteor showers. Add `?sky=comet` (or `nova`, `alignment`, `probe`, `shower`) to the address to see one now.

All of this is in the app as well, behind the **Legend** button or the `L` key. `F` is full screen, `M` music, `/` search.

**Moving.** A click goes in, a click on empty space or `Esc` goes one step out, and the arrow keys go to the next app or machine. **Tour** (`T`) moves
by itself: one tour ends, the others repeat, by machine, by largest app, along the cables, or keeping watch on what needs attention.

**Tablets and older machines.** *Appearance*, *Detail* has three choices. *Full* shows everything and never changes. *Light* shows the same facts
with fewer pixels and polygons and without glow. *Automatic* starts full, and turns light on a small iPad or where the picture is not smooth.
`?quality=light` or `?quality=full` decides for one page, also together with `?tour=wall`. On an iPad, *Add to Home Screen* opens it without the bars of Safari.

**On a phone.** A tap takes the nearest planet or name, so it need not be exact. The bar on top of the panel folds it, by a tap or a pull, and leaves the
window to the scene.

**Clean view.** During a tour only the scene is left, with a line about each stop; a touch brings back the controls. It is a switch in the *Tour* menu, the
eye next to the controls, the key `H`, or `&clean` in the address. For a tablet on the wall: `?tour=wall&clean`, added to the home screen from Safari.

**A card on another dashboard.** `/api/summary` answers with `apps`, `status`, `freeMemoryBytes` and `clients`.

**A screen that is always on.** Open the page with `?tour=wall`: every machine and every app without end, with what needs attention in between.
Controls and pointer hide, the screen stays awake, and the page finds its way back after a server restart, an update, or two minutes after somebody
used it. `?tour=` takes `grand`, `worlds`, `apps`, `links` and `watch` too.

**Tours by theme.** `nodes`, `doors` (apps with an address), `data` (largest volumes), `jobs` (what ran last), `busy` (most CPU), `new` (youngest apps),
and one for every purpose in your configuration, `purpose:<id>`. Each stop says why it is there.

A few things are not in the legend. They are yours to find.

Two more themes tell the same story. **Night island** is a city at sea: buildings are apps, their height and lit windows are
CPU, green land is free memory. **Blueprint** is the same city as an engineering drawing.

- **Select an app** to see its node, the host under it, where its data lives and what it needs, with lines to each.
- **What if it stops?** On a node, the planet goes dark and its apps fly to the nodes that may run them and have memory left to reserve;
  the others end on a red planet of their own. The answer tells apart what stops, what restarts elsewhere, what goes on with fewer copies, what loses its address and what misses something it calls.
  Behind a switch, machines go on but are cut off. It only simulates; nothing is touched.
- **To do**: one list of everything that asks for something, worst first: faults, holes, old backups, disks that fill up, copies that share a node, memory
  reserved and never used. Each line says why it matters and how to begin, and lights up on the map what it is about.
- **Where a fault began**: what is down because something else is down is told as its consequence, not as one more fault.
- **How to switch it off**: with *What if it stops?*, the steps in order to stop a node, the host or a switch with the least trouble. It only tells; you do.
- **Look back**: a line to drag, or to play, over the last day, week or month, that brings back the whole map as it was, with a mark at each change. After
  an hour away, the overview says what changed since your last visit.
- **Ask**: questions in any language about what is on the map, answered by a language model of your choice from facts that the map has worked out. Names in the
  answer are links, and what it speaks of lights up.
- **Four ways to colour it**: by purpose, by where the data is, by who can open it, and by what happens to each app if its machine stops.
- When a pod really moves, its app flies to the new node.

![Simulated loss of a node: it is dark, and its apps have moved](docs/simulation.jpg)
![The same homelab as an island at night](docs/island.jpg)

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

Click a node, then an app. Click a purpose in the list to highlight its apps. Every visit, and every reload,
starts at the desk and then shows the whole homelab; `?intro=off` skips the desk.

Drag to move, drag with the right button (or two fingers) to turn, scroll to zoom where you point. Click the name at the top left
to return to the whole picture.

| Key | Does |
| --- | --- |
| `←` `→` | previous or next node or group, or app inside it |
| `Esc` | go back one level |
| `A` | ask about the homelab |
| `M` | music on or off |
| `/` or `⌘K` | search by name, node, share, address or status |

The music is written by the app while it plays (`src/core/music.ts`): wide and slow over the whole picture, busier close to a
machine, dark during a simulated failure. Five pieces
take turns, starting from a random one at every visit; pick one under Appearance. Browsers let it start at the first click. Volume, CRT and theme are under Appearance.

## What the data comes from

- **Kubernetes**, read only: workloads, pods, nodes, volumes, CronJobs, HTTPRoutes and metrics. It only lists, and never
  reads Secrets. Names, icons and descriptions come from the `gethomepage.dev/*` annotations when present.
- **UniFi** (optional), read only: gateway, switches and access points with what each is plugged into, and for every network its clients and traffic.
  Clients are counted, never named.
- **Metrics** (optional), read only, from Prometheus or VictoriaMetrics: UPS, attacks turned away, GPU, traffic of apps, volumes and memory over the last week.
- **Veeam** (optional), read only: the newest copy of each virtual machine, and whether the latest run failed.
- **Security holes** (optional), from a nightly scan with Trivy, and **updates** that Renovate has waiting.
- **Certificates** (optional): the last day of the certificate of each address.
- **vSphere** (optional), read only: the list of virtual machines with size, power state, address and system. The account comes from
  OpenBao or Vault and is never written in the config.
- **A language model** (optional), behind an OpenAI-compatible address, for questions. It is sent facts and has no access to anything.
- **Inventory**: machines, devices and networks written in the config, with an optional TCP check. Without a check a
  machine is shown as "Not monitored", never as healthy.

Everything is read again every few seconds, and changes appear without a reload. So do changes to the config file.

The kubeconfig must be named in the config. The current `kubectl` context is never used on its own, because it may point
to a different cluster.

## Limits of the simulation

It follows pod placement, share servers named in `storageHosts`, cables seen by UniFi, and the `links` in the config. A
dependency nobody declared, such as an app that needs a database, is not seen; a call found in the settings of an app counts
as something it would miss, not as a reason to stop. An app moves only where its node selector, affinity, tolerations and
devices such as GPUs allow, and where its memory fits both what is not reserved and what is not in use. Apps are placed
largest first, each on the node with the most room. CPU requests, priorities and disruption budgets are not considered.
A machine with two network cables is taken to have the one UniFi sees.

## Access

There is no login. The server listens on `127.0.0.1` only; put an authenticating proxy in front before exposing it.

## Layout

```
shared/universe.ts   the contract: all that a theme knows about the homelab
server/              collectors, snapshot loop, icon proxy, live events
src/core/            what goes where, layout, failure simulation, state
src/scene/           the city, and what every world shares: camera, labels, lines
src/ui/              side panel, search; coloured by the theme
src/themes/          one folder per theme
```

To add a theme, see [docs/themes.md](docs/themes.md).
