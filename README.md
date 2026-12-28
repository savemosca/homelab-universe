# Homelab Universe

A living map of your homelab. It shows where everything runs, how much room it takes, what needs attention, and what would happen if a machine stopped.

![A demo homelab as planets around their host](docs/planets.jpg)

- **One picture of everything**: machines, virtual machines, containers, networks and devices, with what runs on what and what needs what.
- **What if it stops?** Choose a machine and see what stops, what restarts elsewhere, and what loses its data or its address. Nothing is touched.
- **A to-do list, worst first**: faults and where they began, old backups, disks that fill up, known security holes, certificates that run out.
- **Look back** over the last day, week or month, with the whole map as it was, or let the map tell the story of the month.
- **Ask** in any language, if you connect a language model of your own. It explains what the map has worked out, and can only handle the map. With speech models of your own, also by voice.
- **For a screen on the wall**: tours that never end, and kiosk links that need no login.
- **Four themes**: planets, an island at night, an engineering drawing, an aquarium. [What stands for what](docs/events.md) compares them.

| | |
| --- | --- |
| ![Aquarium](docs/aquarium.jpg) | ![Night island](docs/island.jpg) |
| ![Blueprint](docs/blueprint.jpg) | ![What if a machine stops?](docs/simulation.jpg) |

It only reads. There is no agent to install and no database.

| Works with | Shows |
| --- | --- |
| Kubernetes | workloads, nodes, volumes, jobs, routes and Ingresses |
| Docker | containers and Compose projects, on any number of hosts |
| Proxmox VE | hosts, virtual machines, containers, disks, and its own backups |
| vSphere, Veeam | virtual machines, disks, backups |
| UniFi | gateway, switches, access points, and the traffic of each network |
| Prometheus, VictoriaMetrics | UPS, GPU, traffic, how fast disks fill up |
| Renovate, Trivy | updates that wait, known security holes |
| A file | everything else, by hand, with an optional check that it answers |

Something missing? [A source is one folder](docs/writing-a-source.md).

## Try it

The demo is an invented homelab, and contacts nothing.

```bash
docker run --rm -p 127.0.0.1:8420:8420 -e DEMO=1 ghcr.io/savemosca/homelab-universe
```

Open <http://localhost:8420>.

## Use it

Write `universe.yaml`. For one computer with Docker this is all of it:

```yaml
title: My homelab
docker:
  hosts:
    - { name: attic, url: "http://socket-proxy:2375" }
```

[examples/compose.yaml](examples/compose.yaml) starts the map with the read-only proxy that it asks. For a cluster, take [examples/kubernetes](examples/kubernetes).

**There is no login until you add one.** Whoever reaches the page sees names, addresses, versions and weak spots of your homelab. Set a password or your own
identity provider before you open it to a network: [docs/access.md](docs/access.md).

## Documentation

| | |
| --- | --- |
| [Reading the map](docs/guide.md) | signs, keys, tours, simulation, screens on a wall |
| [What stands for what](docs/events.md) | every event and state, and its sign in each theme |
| [Aquarium](docs/aquarium.md) | places in the tank, the camera, the hour |
| [Installing](docs/deployment.md) | Docker, Kubernetes, reverse proxies, updating |
| [Configuration](docs/configuration.md) | systems, machines and links written by hand, settings |
| [Sources](docs/sources.md) | each integration, and the least rights it needs |
| [Models of your own](docs/models.md) | other 3D models in place of ours |
| [Access](docs/access.md) | users, password, OpenID Connect, screens on a wall, and the Settings in the app |
| [Music](docs/music.md) | live stations, playlists of a Navidrome, speakers of the house |
| [Questions to a model](docs/assistant.md) | which models, and what they are sent |
| [Security holes](docs/scan.md) | the nightly scan |
| [Architecture](docs/architecture.md) | how it is built, and where things go |
| [Headsets](docs/headsets.md) | how VR and AR work, what a theme has to do, making a control room |
| [Writing a source](docs/writing-a-source.md), [writing a theme](docs/themes.md) | for contributors |

## Taking part

New sources and themes are the most welcome, and are made so that they touch nothing else. [CONTRIBUTING.md](CONTRIBUTING.md) says how to begin.
Weak spots are reported [in private](SECURITY.md).

## Licence

[AGPL-3.0-or-later](LICENSE). Use it as you like, at home or at work. Whoever offers a changed version to others, also over a network, shares the changes.
Pictures and other people's work: [ASSETS.md](ASSETS.md).
