# Sources

Each source is a section of the config under its name, and can be left out. All of them only read. When one does not answer, its last good reading stays on the map with its age,
and the to-do list says so.

| Section | Reads | How often |
| --- | --- | --- |
| [`kubernetes`](#kubernetes) | a cluster | every refresh |
| [`docker`](#docker) | containers on any number of hosts | every refresh |
| [`proxmox`](#proxmox) | hosts, machines, containers, disks; backups every 10 minutes | every refresh |
| [`vsphere`](#vsphere) | virtual machines and datastores | every refresh |
| [`unifi`](#unifi) | network devices and clients | once a minute |
| [`metrics`](#metrics) | Prometheus or VictoriaMetrics | every refresh |
| [`veeam`](#veeam) | backups of virtual machines | every 10 minutes |
| [`renovate`](#renovate) | updates that wait | every 15 minutes |
| [`certificates`](#certificates) | the last day of each certificate | once an hour |

`system`, where a source takes it, is the ID of the [system](configuration.md#systems) that gets what it finds. Without it that is the first.

## Credentials

They are never written in the config. Every source that logs in takes one of these:

- `credentialsDir`: a folder with one file for each field, the way Kubernetes and Docker mount secrets.
- `secret`: a KV v2 secret in OpenBao or Vault, as `mount/path`, with the fields as keys.

```yaml
openbao: { url: https://openbao.example.lan, tokenFile: /run/openbao/token }
```

The token of OpenBao comes from `tokenFile`, a file that only the server can read and whose token it renews, or from `keychain`, the name of a password in the macOS keychain. All it needs is
`path "secret/data/proxmox/reader" { capabilities = ["read"] }` for each secret. Both are read again at every login, so a new password works at once.

Certificates must be valid. For an authority of your own, set `NODE_EXTRA_CA_CERTS` to its file.

## Kubernetes

```yaml
kubernetes: {}
```

That is enough inside a cluster, with a ServiceAccount that may list what the table says. [examples/kubernetes](../examples/kubernetes) has it ready. Outside, name a `kubeconfig` (`~/` works), and a
`context` if it is not the current one. The current context of `kubectl` is never used by itself, because it may point to another cluster.

| API group | List |
| --- | --- |
| core | pods, nodes, services, persistentvolumeclaims; persistentvolumes (optional) |
| apps | deployments, statefulsets, daemonsets |
| batch | cronjobs (optional) |
| networking.k8s.io | ingresses (optional) |
| gateway.networking.k8s.io | httproutes (optional) |
| metrics.k8s.io | pods, nodes (optional) |
| snapshot.storage.k8s.io | volumesnapshots, only with `volumeCopies` |

Secrets and ConfigMaps are not read, except the one of `findings`.

- `nodesSystem`, `defaultSystem`: systems for the nodes, and for namespaces that no system claims.
- `nodesRunOn`: the body under every node, such as a hypervisor. With Proxmox and vSphere it is found.
- `storageHosts`: server names in SMB and NFS paths, and the body each stands for.
- `ignoreNamespaces`, `ignoreWorkloads` (`namespace/name`).
- `publicRoutes`: marks, as `annotation=value` or `label=value`, of routes that the internet can reach.
- `volumeCopies`: lists every volume that nobody copies elsewhere, except those on a file share, in `elsewhere`, or in `disposable`, all as `namespace/claim`. Backups of machines do not cover
  the volumes of a cluster, and snapshots are on the same disks.
- `findings`: the result of the [scan](scan.md).

**Names and addresses** come from routes and Ingresses, and from the annotations `gethomepage.dev/name`, `description` and `icon` on them.

**Apps that call each other** are found in the settings of their containers: names of Services, host names of routes, and the `IP` facts of machines. Only the match is kept, never a value. Such a
link is shown as *Calls*, and its loss makes an app degraded. One from `links` is shown as *Needs*, and its loss stops it.

## Docker

```yaml
docker:
  hosts:
    - { name: attic, url: "http://socket-proxy:2375" }
    - { name: cellar, url: "http://192.0.2.7:2375", runsOn: vm/101, ignore: [test] }
```

**Do not give it the socket of Docker.** Whoever can write there owns the machine, and mounting it read-only does not change that. Put a proxy in between that lets only two kinds of
question through, such as [socket-proxy](https://github.com/linuxserver/docker-socket-proxy) with `CONTAINERS=1`, `INFO=1` and `POST=0`, and let nobody else reach it: what it answers includes the settings of
your containers. [examples/compose.yaml](../examples/compose.yaml) does this.

- Each service of a Compose project is an app, and its containers are its copies. A container without a project is an app too.
- `runsOn` is the ID of the machine, if another source or the config has it. Otherwise the host is added.
- `ignore` takes names of containers and of projects.
- Volumes, folders and `depends_on` are taken from Compose. Addresses and names come from the labels `homepage.href`, `homepage.name`, `homepage.icon` and `homepage.description`, or from a rule of Traefik.
- A container that stopped with code 0, 137 or 143 was stopped by somebody, unless Docker says that it ran out of memory. Any other code is a fault.

## Proxmox

```yaml
proxmox: { url: "https://pve.example.lan:8006", credentialsDir: /run/proxmox }
```

One address is enough for a whole cluster. The field `token` is `user@realm!name=secret`. The role **PVEAuditor** on `/` is all it needs:

```bash
pveum user add universe@pve
pveum acl modify / --users universe@pve --roles PVEAuditor
pveum user token add universe@pve map --privsep 0
```

Virtual machines and Linux containers hang from their host. Machines that are nodes of a Kubernetes cluster are recognised by name and stay nodes, without a word on their backups: a node can be made again.

**Backups.** The map reads how each machine came through the runs of `vzdump` in the last 40 days, to a disk or to Proxmox Backup Server, and which machines are in no job.
`backups: { maxAgeHours: 48 }` says when a copy is too old: raise it if you copy once a week. `backups: false` leaves them out.

With PVEAuditor this comes from the logs, which tell that a copy was made, not that it is still there. Proxmox shows the copies themselves only to those who may also start a backup
(`VM.Backup` and `Datastore.AllocateSpace`). With such a token the map goes by the copies: one that was deleted, or that failed the verification of Proxmox Backup Server, does not count.

## vSphere

```yaml
vsphere: { url: https://vcenter.example.lan, runsOn: esxi, credentialsDir: /run/vsphere }
```

vCenter 7 or later, with `username` and `password` of an account that has the built-in role **Read-only**. `runsOn` is the body under the machines. A login that was refused is not tried again until the
credentials change, so that a wrong password cannot lock the account.

## UniFi

```yaml
unifi: { url: https://unifi.example.lan, gateway: gateway, credentialsDir: /run/unifi }
```

`api_key` of a **View Only** administrator. `gateway` is the body that stands for the gateway, if the config has one, and `site` is `default` unless you have several.

Each device depends on the one it is plugged into, so a simulated failure cuts off what is behind it. A network in the config is matched by its `VLAN` fact, and a device by its `IP` fact.
Clients are counted, never listed: their names and addresses do not leave the server.

## Metrics

```yaml
metrics: { url: "http://victoria-metrics.monitoring.svc:8428" }
```

`metrics` is a Prometheus or VictoriaMetrics without a login. What it does not know is left out of the picture:

- `network_ups_tools_*` (NUT exporter): the power, on the star.
- `cs_alerts` and `cs_active_decisions` (CrowdSec): attacks turned away, on the planet of the app named `crowdsec`.
- `nvidia_smi_utilization_gpu_ratio`: the volcano. With more than one GPU node it is not known whose it is, and nothing is shown.
- `kubelet_volume_stats_*`: how full each volume is, and when it will be full at the pace of the last seven days.
- `container_memory_working_set_bytes`: the most memory each app used in seven days, against what it reserves. Asked for once an hour, as is the pace of the volumes.
- `container_network_transmit_bytes_total`: what each app sends.
- `kube_node_spec_unschedulable`: days without a break in the readings, seen every five minutes.

## Veeam

```yaml
veeam: { url: "https://veeam.example.lan:9419", maxAgeHours: 48, credentialsDir: /run/veeam }
```

Veeam Backup & Replication 13, with `username` and `password`. A machine is matched by its name in the hypervisor. A copy older than `maxAgeHours`, or whose latest run failed, is no protection.
With the backups of Proxmox as well, one good copy is enough.

## Renovate

```yaml
renovate: { repo: owner/repository, credentialsDir: /run/renovate }
```

Reads the dashboard issue on GitHub with a fine-grained token (`token`) that has only **Issues: read** on that repository. An update is matched to an app by image, name or chart, in Kubernetes and in Docker.
Updates that were turned down are left out.

## Certificates

```yaml
certificates: true
```

Opens a TLS connection to each `https` address on the map and reads the last day of its certificate. Nothing is sent.
