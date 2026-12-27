# Configuring Homelab Universe

Copy [the example](../config/universe.example.yaml) to `config/universe.local.yaml` and restart the API after edits. Paths are relative to the process working directory. `DEMO=1` forces the simulated universe. Otherwise an explicit `UNIVERSE_CONFIG` selects one file. Without it, the API tries `config/universe.local.yaml`, then `config/universe.yaml`, then demo. Invalid files and missing explicit files stop startup.

## Inventory

Set `title` and an ordered `systems` list. `refreshSeconds` defaults to 15. A refresh still running at the next tick skips that tick. Empty systems are hidden.

- Each system needs a unique `id`, `name`, `tagline` and quoted hex `color` such as `"#66baff"`. Assign each Kubernetes namespace to at most one system with `namespaces`.
- Optional `bodies` need a globally unique `id`, `name` and `kind` (`vm`, `network`, `device`, `app` or `node`). Use letters, digits, dots, underscores and hyphens in IDs. Reserve `namespace/name` and `node/name` for discovered bodies.
- Optional fields include `description`, HTTP(S) `url`, `icon`, scalar label/value pairs in `facts`, `cpuCores` and `memoryGb` (GiB). A `probe` with `host` and TCP `port` checks connectivity within two seconds, and tries twice before reporting a failure. Port 22 is refused: sshd locks out addresses that keep connecting without a login. Unprobed bodies have unknown status.
- Optional `links` take body IDs in `from` and `to`, a `kind` of `depends-on`, `runs-on` or `shares-storage`, and an optional `label`. Both ends must be present to display the link.

## Kubernetes

Omit `kubernetes` for inventory only. Set `enabled: true` to activate the example. The section defaults to enabled and requires `nodesSystem` and `defaultSystem` referencing systems for nodes and unmapped namespaces. `nodesRunOn` names the body (a hypervisor, say) that every node runs on. `storageHosts` maps the server name in SMB or NFS volume paths to a body. Both feed the "Where it runs" view and the failure simulation. Filter discovery with `ignoreNamespaces` and `ignoreWorkloads` (entries like `media/player`). `publicRoutes` lists the marks (`annotation=value` or `label=value`) that your HTTPRoutes carry when the internet can reach them; the "Reach" colours use it.

Outside Kubernetes, specify a trusted `kubeconfig` path (`~/` expands) and optionally its `context`. Otherwise the selected file's current context applies. There is no implicit kubectl config lookup. With `KUBERNETES_SERVICE_HOST` set, omit both fields to use the mounted ServiceAccount.

Grant only cluster-wide **list** access to these resources.

| API group | Required | Optional |
| --- | --- | --- |
| core | pods, nodes, persistentvolumeclaims, services | |
| apps | deployments, statefulsets, daemonsets | |
| core | | persistentvolumes |
| batch | | cronjobs |
| gateway.networking.k8s.io | | httproutes |
| metrics.k8s.io | | pods, nodes |
| snapshot.storage.k8s.io | | volumesnapshots, only with `volumeCopies` |

No Secret access is needed. A required failure retains the last good cluster data and reports its age. Missing optional lists appear in the source message.

HTTPRoutes supply the first hostname and `gethomepage.dev/name`, `gethomepage.dev/description` and `gethomepage.dev/icon` via backend Service selectors. Icons accept dashboard-icons slugs, optionally ending in .png or .svg, or `sh-foo.png` for selfh.st. Both use jsDelivr. Otherwise the server looks for a match in the public lists of both collections, which it downloads once a day: by workload, by name, by the database it is, or by the product it belongs to. The lists are searched locally. An icon written as a path, such as `/icons/app.png`, is taken from `iconBase`, usually the address of your Homepage. UniFi devices show the picture of their model from `static.ui.com`, found by hardware ID. What has no logo but a common task, such as a file server or a domain controller, gets a picture from `public/icons`. The parts of a product, such as `product-worker`, get the icon of the product with a mark for what they do; the marks are in the legend. The proxy ignores mdi-/si- names and only downloads HTTPS images from `cdn.jsdelivr.net`, `static.ui.com` when UniFi is configured, the host of `iconBase` and the hosts listed in `iconHosts`, without redirects. Restrict outbound access and trust route authors and configuration writers.

## Running

Use `npm run dev` for development or `npm run build` then `npm start` to serve the built UI. The API defaults to `HOST=127.0.0.1` and `PORT=8420`. Protect it with an authenticated reverse proxy before exposing inventory. Disable proxy buffering for `/api/events`. The health endpoint reports process readiness. Check `sources` in `/api/universe` for collector health.

Changes to the config file are picked up while the server runs. A file with a mistake is reported and the previous config stays.

## UniFi

`unifi` reads the devices, clients and networks of a UniFi gateway once a minute, with an API key of a **View Only** administrator.

```yaml
unifi: { url: https://unifi.example.lan, system: network, gateway: gateway, secret: secret/unifi/reader }
```

- `system` receives the switches, the access points, and every network that the config does not name. A network in the config is
  matched by its `VLAN` fact and `gateway` is the ID of the body that stands for the gateway; both are completed, not repeated.
- Each device depends on the one it is plugged into, so a simulated failure cuts off what is behind it. A device of the config that UniFi sees as a wired client hangs from that switch too.
- Clients are counted, never listed: their names and addresses do not leave the server.
- The key `api_key` comes from `secret` in OpenBao (see below) or from a file of that name in `credentialsDir`. The certificate must be valid.
- `site` is `default` unless you have several.

## Dependencies between apps

Apps that call each other are found in the settings of their containers (`env`, `args`, `command`): names of Services, host names of routes,
and the `IP` facts of machines in the config. Only the match is kept, never a value. ConfigMaps and Secrets are not read, so an address
that is only there has to be written in `links`. A dependency that was found is shown as **Calls**, and its loss makes an app *degraded*. One from
`links` is shown as **Needs**, makes it *down*, and wins over the other.

## Metrics, backups and certificates

All three are optional, and only read.

```yaml
metrics: { url: http://victoria-metrics.monitoring.svc:8428 }
veeam: { url: https://veeam.example.lan, secret: secret/veeam/reader, maxAgeHours: 48 }
certificates: true
```

`metrics` is a Prometheus or VictoriaMetrics without a login. What it does not know is left out of the picture:

- `network_ups_tools_*` (NUT exporter): the power, on the star.
- `cs_alerts` and `cs_active_decisions` (CrowdSec): attacks turned away, on the planet of the app named `crowdsec`.
- `nvidia_smi_utilization_gpu_ratio`: the volcano. With more than one GPU node it is not known whose it is, and nothing is shown.
- `kubelet_volume_stats_*`: how full each volume is, and when it will be full at the pace of the last seven days.
- `container_memory_working_set_bytes`: the most memory each app used in seven days, against what it reserves. Asked for once an hour, as is the pace of the volumes.
- `container_network_transmit_bytes_total`: what each app sends.
- `kube_node_spec_unschedulable`: days without a break in the readings, seen every five minutes.

`veeam` reads backup objects and restore points of Veeam Backup & Replication 13 every ten minutes, and logs out again. A machine is matched by its
name in vCenter. A copy older than `maxAgeHours`, or whose latest run failed, counts as no protection. Credentials work as for vSphere: `secret` or `credentialsDir`.
Refused credentials are not tried again until they change.

`certificates` opens a TLS connection to each `https` address once an hour and reads the last day of its certificate.

## Security holes and updates

`server/scan.ts` looks at every image that runs in the cluster with [Trivy](https://trivy.dev), once, and ends. Run it from a nightly CronJob with the same
image as the server, and a `trivy` program beside it. It keeps what each image contains on a volume (`SCAN_DIR`, 8 GB with Trivy's own data), so only new
images are downloaded. The result is a ConfigMap, `homelab-universe-findings` unless `RESULT` says otherwise, in `NAMESPACE`; there is no database. Counts go to `METRICS_URL` if set.
It needs to list pods, and to create and update that ConfigMap.

```yaml
kubernetes: { findings: homelab-universe/homelab-universe-findings }
renovate: { repo: owner/repository, secret: secret/github/renovate-reader }
```

Kernel headers are left out, as a container runs on the kernel of its node. Of the rest, only two kinds are kept: holes on the CISA list of those that attackers use, and critical ones with a fix. The map marks the first everywhere, the second only on apps open to the internet.
The server needs to `get` that one ConfigMap.

With `REPORTS=true` the scan also writes everything it found as `VulnerabilityReport` objects, the format of [Trivy Operator](https://github.com/aquasecurity/trivy-operator),
so that a web page made for it, such as [trivy-ui](https://github.com/locustbaby/trivy-ui), can show them without the operator and without a second scan. The cluster needs that
resource definition, and the scan needs to list, create, update and delete `vulnerabilityreports.aquasecurity.github.io` everywhere. There is one report for each image in a namespace: it is
rewritten only when it changes, and removed when the image is gone. They live in etcd, so there are limits: 250 KB for each, 20 MB in all, and low and unknown holes are counted but not listed.

`renovate` reads the dashboard issue every 15 minutes with a fine-grained token (`token` in the secret, or a file in `credentialsDir`) that has only **Issues: read** on that repository.
An update is matched to an app by image, workload name or chart. Updates that were turned down are left out.

## Questions to a language model

```yaml
assistant:
  url: http://litellm.example:4000/v1
  model: small-model
  deepModel: small-model-reasoning   # optional: the button "Think it over"
  credentialsDir: /run/assistant     # a folder with the file `key`, or `secret: mount/path` with `key` in OpenBao
```

Any server with the OpenAI chat API works. Without this block the button **Ask** is not there.

The server looks up what a question is about and sends only that, about 6,000 tokens at most, with the names of everything on the map and the last three
questions. The map's own rules do the counting: causes, *What if it stops?*, the steps to switch something off and the list of things to do.
The model explains them. It can read nothing else. Asked to, it handles the map as you would: opens, lights up and colours, simulates a stop, starts a tour, goes
back in time, changes the look (`server/acts.ts` has the whole list). Nothing on that list reaches the homelab.

It knows the legend, what lights up each sign now, and what was seen in the last hours (`server/signs.ts`). It does not judge: the worst, the safest and the fullest
are worked out from the readings, and a sentence that compares is held against them before it is shown (`server/verdicts.ts`).

What it is sent describes your homelab, holes and open addresses included: choose a model that runs at home, or a provider you trust with that.
Questions are answered one at a time, with up to three waiting. The server keeps none; the browser forgets them when the tab closes.

## Volumes without a copy

Backups of machines do not cover the volumes of a cluster unless something copies them, and the map cannot see that. With `volumeCopies` it lists every
volume of an app as without a copy elsewhere, except those on a file share, those that you name in `elsewhere` because something copies them to another
machine, and those in `disposable` that may be lost. Names are `namespace/claim`. Snapshots are shown, but do not count: they are on the same disks.

```yaml
kubernetes:
  volumeCopies: { elsewhere: [media/player-config], disposable: [ai/models] }
```

## The past

The server keeps one of its own readings every five minutes for a day, then one an hour for 30 days, and every one in which something changed. About 35 MB for a
homelab of 150 apps, and never more than some 300 MB. Set the environment variable `HISTORY_DIR` to a folder that outlives the container; without it one day is
kept in memory and starts again with the server.

What changed since the last visit is counted from a time that each browser keeps for itself.

## vSphere and OpenBao

`vsphere` lists every virtual machine known to vCenter 7 or later, over its REST API, at every refresh. `system` receives
machines that are not in the config, and `runsOn` names the body they run on. A machine already in the config is matched by its
`VM` fact, name or ID and gets its real size and power state. Kubernetes nodes are matched by name and left as they are.

Credentials are never written in the config. `secret` names a KV v2 secret in OpenBao (or Vault) with the keys `username` and
`password`, as `mount/path`. The built-in vCenter role **Read-only** is enough. `openbao.url` is the server. Its token comes from
one of two places, and is fetched for each request and not kept:

- `keychain`: the name (service) of a password in the macOS keychain.
- `tokenFile`: a file readable by the server alone. The server renews this token.

One policy is all the token needs: `path "secret/data/vsphere/reader" { capabilities = ["read"] }`.

Without `openbao`, set `vsphere.credentialsDir` instead of `vsphere.secret`: a folder with the files `username` and `password`, the way
Kubernetes mounts a Secret.

A login refused by vCenter is not repeated until the secret changes, so a wrong password cannot lock the account.

## Container

`docker build -t homelab-universe .` The image runs as user 1000, reads `/config/universe.yaml` and listens on 8420. Set `ALLOWED_HOSTS` to the
names it is reached by, separated by commas; requests for other names are refused. It has no login of its own and shows addresses and versions,
so let only your gateway reach it. In a cluster it uses its service account, which needs `list` on what the table above names.
