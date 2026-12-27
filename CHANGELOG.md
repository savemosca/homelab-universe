# Changelog

Versions follow [Semantic Versioning](https://semver.org). Before 1.0 a minor version may change the config.

## Unreleased

### New

- **Aquarium**, a theme in low poly, seen from inside the tank. The host is a wreck. Machines are shoals, each round an
  impossible leader, with a ring of light for memory. Apps are their fish: databases are octopuses, networks jellyfish, and what is down is bones. Whatever happens in the cluster
  happens in the water. One dives in through the screen of the old computer, and sees the tank, in a room at night, from outside only then. A shoal shows its details when it is chosen.
- In the aquarium the shoals swim through the whole tank, and the camera goes with them: with the one that you choose, or from one to the next when you
  touch nothing. *Moving camera* under Appearance turns the latter off.
- The aquarium has animals that are no fish, each with a meaning: a moray when something breaks, dolphins when all is well again, an eel for
  the battery, crabs for disks and backups. `docs/aquarium.md` lists what stands for what.
- A theme can name the signs and events in its own words: `words` in its `about.ts`. The assistant uses them too.
- A theme can bring music of its own: `music` in its `index.ts`. The aquarium has three pieces for under water.

### Changed

- The legend starts with what is on the map, and has a row of buttons that go to each of its parts. All themes are in one row under Appearance.

## 0.21.0

### New

- **Ask by voice**, and have answers read out, if you connect speech models of your own: `assistant.speech`. See [docs/assistant.md](docs/assistant.md#by-voice).
- The question ends by itself when you stop speaking. Answers that are read out are short, and each theme has a sound and a few words of its own: `sound` and `phrases` in its `about.ts`.

## 0.20.0

The first version made for homelabs other than the one it grew up in.

### New

- **Login** by password or OpenID Connect, and **kiosk** links for screens on a wall.
- Sources for **Docker** and for **Proxmox VE**, with the backups of Proxmox itself. Kubernetes Ingresses.
- Apps outside Kubernetes have a place: any machine that carries apps is one on the map. `runsOn` for things written by hand.
- Groups by namespace or Compose project when the config names no systems.
- `npm run check` reads the config and asks every source once.
- `remoteIcons: false` fetches no pictures from public catalogues.
- Images for amd64 and arm64.

### Changed

- `refreshSeconds` is at least 5.
- The summary for other dashboards says when things are not checked, instead of "All healthy".
- Two things with one ID, and links to nothing, are reported beside the source.
- `REPORTS=false` of the scan now means no.
- Machines that are switched off do not count as badly backed up any more.
- The licence is AGPL-3.0-or-later.

### For contributors

- A source is one folder in `server/sources/`, a theme one in `src/themes/`. Neither has to be registered.
