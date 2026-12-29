# Security holes

`server/scan.ts` looks at every image that runs in the cluster with [Trivy](https://trivy.dev), once, and ends. Run it from a nightly CronJob with the same
image as the server, and a `trivy` program beside it. It keeps what each image contains on a volume (`SCAN_DIR`, 8 GB with Trivy's own data), so only new
images are downloaded. The result is a ConfigMap, `homelab-universe-findings` unless `RESULT` says otherwise, in `NAMESPACE`; there is no database. Counts go to `METRICS_URL` if set.
It needs to list pods, and to create and update that ConfigMap.

```yaml
kubernetes: { findings: homelab-universe/homelab-universe-findings }
```

An app whose image changed after the last scan loses its old holes at once, and its panel says that the new image was not looked at yet. The reports and the counts wait for the next scan.
As only new images are downloaded, the scan can also run every hour.

Kernel headers are left out, as a container runs on the kernel of its node. Of the rest, only two kinds are kept: holes on the CISA list of those that attackers use, and critical ones with a fix. The map marks the first everywhere, the second only on apps open to the internet.
The server needs to `get` that one ConfigMap.

With `REPORTS=true` the scan also writes everything it found as `VulnerabilityReport` objects, the format of [Trivy Operator](https://github.com/aquasecurity/trivy-operator),
so that a web page made for it, such as [trivy-ui](https://github.com/locustbaby/trivy-ui), can show them without the operator and without a second scan. The cluster needs that
resource definition, and the scan needs to list, create, update and delete `vulnerabilityreports.aquasecurity.github.io` everywhere. There is one report for each image in a namespace: it is
rewritten when it changes and otherwise about once a day, so that its date says when it was last looked at, and removed when the image is gone. They live in etcd, so there are limits: 500 KB for each, 20 MB in all, and low and unknown holes are counted but not listed.
What does not fit is counted too: holes that attackers use come first, whatever their severity, then the worst, and of those the ones with a fix.
The title of a hole that attackers use begins with `[Exploited]`, so a search for `exploited` finds them.
Reports carry the labels of Trivy Operator for the app and the container (`trivy-operator.resource.kind`, `.resource.name`, `.container.name`).

## Settings

| Variable | | |
| --- | --- | --- |
| `NAMESPACE` | needed | where the result goes |
| `KUBECONFIG` | needed outside a cluster | which cluster to read |
| `RESULT` | `homelab-universe-findings` | its name |
| `SCAN_DIR` | `/scan` | the volume |
| `TRIVY` | `trivy` | the program |
| `SCAN_PLATFORM` | that of the scan itself | which variant of each image, such as `linux/arm64` |
| `REPORTS` | `false` | also write `VulnerabilityReport` objects |
| `METRICS_URL` | none | a store that takes `/api/v1/import/prometheus` |
| `ONLY` | none | only images whose name matches this pattern, to try it out |
| `DRY_RUN` | `false` | print, write nothing |

For now it reads the images of Kubernetes only.
