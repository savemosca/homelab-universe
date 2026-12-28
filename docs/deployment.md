# Installing

The image is `ghcr.io/savemosca/homelab-universe`, for amd64 and arm64. Tags are such as `v0.40.1`, `0.40` and `latest`. It runs as user 1000, needs no rights, writes nowhere but in `HISTORY_DIR`, and uses about 150 MB of memory.

## Docker

```bash
curl -O https://raw.githubusercontent.com/savemosca/homelab-universe/main/examples/compose.yaml
curl -O https://raw.githubusercontent.com/savemosca/homelab-universe/main/examples/universe.yaml
docker compose up -d
```

It listens on `127.0.0.1:8420` until you change that, for the reason in [Access](access.md). To check the config: `docker compose exec universe node server/check.ts`.

## Kubernetes

```bash
kubectl apply -k https://github.com/savemosca/homelab-universe/examples/kubernetes
kubectl -n homelab-universe port-forward svc/homelab-universe 8420:80
```

The ServiceAccount may only list what the map shows, and no Secrets. The config is a ConfigMap; mounted without `subPath`, changes arrive within a minute or so and need no restart. For real use copy the folder into your own
repository, name a version, and add an Ingress or a route.

## Without a container

Node 24 or later.

```bash
npm ci && npm run build && npm start
```

## Behind a proxy

- The server answers to IP addresses, `localhost`, the host of `access.publicUrl` and the names in `ALLOWED_HOSTS`. Any other name gets `421`. This stops web pages from reaching it through your browser.
- `/api/events` is a stream: switch off buffering for it. Nginx does so by itself, as the server asks for it.
- Keep the header `Host` as it came.
- Headsets work over HTTPS only: see [In a headset](guide.md#in-a-headset). If the proxy sends a `Permissions-Policy`, it must allow `xr-spatial-tracking`.
- It has to be at the root of a name, such as `universe.example.com`, not under a path.

With [Caddy](https://caddyserver.com), which also gets the certificate, this is the whole `Caddyfile`:

```
universe.example.com {
	reverse_proxy 127.0.0.1:8420
}
```

Set `access.publicUrl` to `https://universe.example.com`, and [a login](access.md).

## Watching it

`/api/health` answers when the server runs. `/api/universe` lists the state of each source under `sources`. *Settings*, *System status* shows the rest: a config that was refused, a history that cannot be written, models that are not used, settings that are not safe. See [who may manage](access.md#who-may-manage).

## Updating

Read [CHANGELOG.md](../CHANGELOG.md), then change the version. Before 1.0 a minor version may change the config, and the changelog says how. An older history is read by newer versions.
