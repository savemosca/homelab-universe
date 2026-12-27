# Changelog

Versions follow [Semantic Versioning](https://semver.org). Before 1.0 a minor version may change the config.

## Unreleased

### New

- **Ray tracing** on the night island, off unless you switch it on under *Appearance*: soft shadows, dark corners, windows and alarms that light the walls and the ground around them, and islands that stand in the water. Where it is not smooth, *Automatic* detail switches it off again.
- **Take a photo**: hold the view still and it develops by path tracing, then save it as PNG.
- **Upscaling** with AMD FSR 1, for graphics chips of any make: a smaller picture is drawn and sharpened.
- **Frame rate**: a switch shows how many pictures a second are drawn.

## 0.26.0

### New

- **Ultrawide screens**, up to 32:9: the orbits spread over the width, the curved glass takes no more from the sides than on 16:9, and the computer of the intro shows its whole screen.
- **A new rack on the desk** of the intro, still of the old days: jacks at one pitch, each cable in its own port, and everything screwed in place.

## 0.25.0

### New

- **Headsets**: *VR* and *AR* in the bar on top, where a browser with WebXR finds one: Meta Quest, HTC Vive and others through SteamVR, without settings for each make. The map becomes a model in front of you, to walk round, take in your hands, turn and stretch, with the panels beside it. In AR it stands in your own room. A bar over the map says whether you see now, the past or a simulation, and has *Back*, *Recentre*, *Find* with a keyboard in the scene, and *Speak* to ask by voice. It needs HTTPS: see [docs/guide.md](docs/guide.md#in-a-headset).

## 0.24.0

### Changed

- **Day and night on the planets come from their star**, not from the clock: the side that faces it has day, and as a planet turns, night passes over its countries and their lights come on. The other themes still follow the hour. The switch is now called *Day and night*.

## 0.23.0

### New

- **Lights at night.** On the planets, the land of apps that run is lit: the more of it, the more CPU they use. On the island there are street lamps, dark around a machine that has stopped, and headlights. All are in the legend.
- By day the sun crosses the island and clouds cast shadows on the sea; at night the stars are brighter, and the blueprint lies under a lamp.

## 0.22.0

### New

- **Light of the hour**: every theme has a sunrise, a day, a sunset and a night, on the clock of your browser, and *Look back* shows the light of that hour. Names and signs stay as easy to read at every hour. Switch it off under *Appearance*.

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
