# Configuration

One file in YAML. In the container it is `/config/universe.yaml`; otherwise `UNIVERSE_CONFIG`, or `config/universe.local.yaml`, or `config/universe.yaml`.
Without any of them, or with `DEMO=1`, the demo starts. The container always looks for its file: without one there it needs `DEMO=1`. Changes are picked up while the server runs; a file with a mistake is reported, and the previous one stays.

`npm run check` (in the container `node server/check.ts`) reads the file, asks every source once, and says what is wrong.

The smallest file names one source. [The example](../config/universe.example.yaml) shows most of the rest.

## Settings

| | | |
| --- | --- | --- |
| `title` | `My homelab` | shown everywhere |
| `refreshSeconds` | `15` | at least 5; slow sources keep a pace of their own |
| `systems` | none | groups with a colour, and things written by hand |
| `links` | none | what runs on what, and what needs what |
| `remoteIcons` | `true` | whether pictures of products may be fetched from public catalogues |
| `iconHosts` | none | other hosts to take icons from |
| `iconBase` | none | where icons written as a path are served, usually your Homepage |
| `openbao` | none | where secrets are read: see [Sources](sources.md#credentials) |
| `access` | none | who may look: see [Access](access.md) |
| `music` | none | live stations, Navidrome and Music Assistant: see [Music](music.md) |
| `assistant` | none | a language model: see [Questions](assistant.md) |
| each source | none | see [Sources](sources.md) |

Environment: `HOST` (`127.0.0.1`, in the container `0.0.0.0`), `PORT` (`8420`), `ALLOWED_HOSTS` (names it answers to, separated by commas; IP addresses and
`access.publicUrl` always work), `HISTORY_DIR` (see below), `MODELS_DIR` ([models of your own](models.md)), `DEMO`, `UNIVERSE_CONFIG`.

## Systems

A system is a group with a name and a colour, such as Media or Infrastructure. Without any, the map makes groups by namespace and Compose project.

```yaml
systems:
  - id: media
    name: Media
    tagline: Streaming and photos
    color: "#e9ab67"
    namespaces: [media, photos]
```

`namespaces` are those of Kubernetes, and the names of Compose projects. Each belongs to one system at most. What no system claims goes to the first one. Empty systems are not shown.

## Things written by hand

```yaml
    bodies:
      - { id: nas, name: Archive, kind: device, url: "https://nas.example.lan", facts: { Storage: 4 TiB }, probe: { host: 192.0.2.5, port: 443 } }
      - { id: blog, name: Blog, kind: app, runsOn: nas }
```

- `id`, `name` and `kind` (`vm`, `network`, `device`, `app` or `node`) are needed. IDs are never the same twice. Those with a slash are used by sources: `namespace/name`, `node/name`, `vm/101`.
- `runsOn` names the machine under it. An app without one is shown among those whose place nobody said.
- `description`, `url`, `icon`, `facts` (any label and value), `cpuCores` and `memoryGb` are optional.
- `probe` opens a TCP connection, for two seconds at most, and tries twice before it says that something is down. Port 22 is refused, because sshd locks out addresses that
  connect without a login. Without a check a thing is *Not monitored*, never healthy.
- A machine that a source also finds is completed, not repeated: it is matched by its name, its ID or its `VM` fact.

## Links

```yaml
links:
  - { from: media/player, to: nas, kind: depends-on, label: Films }
```

`kind` is `depends-on`, `runs-on` or `shares-storage`. What you write wins over what was found. A link to something that is not on the map is reported beside *Inventory*.

## Icons

An icon is a name from [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons), a name from [selfh.st](https://selfh.st/icons/) as `sh-name`, an HTTPS address, or a path on `iconBase`.
Without one, the map looks for a match in the public lists of both collections: by name, by the database it is, or by the product it belongs to. The lists are downloaded once a day
and searched here, so nobody learns what you run beyond the pictures that are fetched. The server fetches them, never the browser, from `cdn.jsdelivr.net`, `static.ui.com` with UniFi,
`iconBase` and `iconHosts` only. With `remoteIcons: false` only the last two are left.

What has no logo but a common task, such as a file server, gets a picture of its own. The parts of a product, such as `product-worker`, get its icon with a mark for what they do.

## The past

The server keeps one of its own readings every five minutes for a day, then one an hour for 30 days, and every one in which something changed: about 35 MB for 150 apps, never more than some
300 MB. Set `HISTORY_DIR` to a folder that outlives the container. Without it one day is kept in memory, and starts again with the server.
The links for screens and the last logins are kept there too, in `access.json`, and what is set in the app in `settings.json`: see [Access](access.md#in-the-app). What this file sets wins over that.
