# Access

Without `access`, whoever reaches the server sees everything. That is meant for one computer, where it listens on `127.0.0.1`, or for a proxy in front that asks for a login. The map shows names, addresses,
versions, weak spots and what is not backed up: treat it like a password list.

```yaml
access:
  publicUrl: https://universe.example.com
  password: { credentialsDir: /run/access }
```

Always serve it over HTTPS: a reverse proxy does that, see [Installing](deployment.md#behind-a-proxy). Secrets are given [as everywhere](sources.md#credentials). They are read when the server starts,
and a missing one stops the start instead of letting everybody in.

## Password

The field `password`, 12 characters or more. After eight wrong tries in a minute the next ones wait. There are no user names: it is one door with one key.

With [Docker](deployment.md#docker), beside `compose.yaml`:

```bash
mkdir -p secrets/access
openssl rand -base64 24 > secrets/access/password
chmod 644 secrets/access/password    # the server runs as user 1000 and has to read it
cat secrets/access/password          # this is what you type
```

Take the `#` away before `- ./secrets:/run/secrets:ro` in `compose.yaml`, add this to `universe.yaml`, and run `docker compose up -d --force-recreate universe`:

```yaml
access:
  publicUrl: https://universe.example.com
  password: { credentialsDir: /run/secrets/access }
```

With Kubernetes, make a Secret and mount it in the Deployment. `access` in the ConfigMap is as above:

```bash
kubectl -n homelab-universe create secret generic universe-access --from-literal=password="$(openssl rand -base64 24)"
```

```yaml
          volumeMounts:
            - { name: access, mountPath: /run/secrets/access, readOnly: true }
      volumes:
        - { name: access, secret: { secretName: universe-access } }
```

Then restart it: `kubectl -n homelab-universe rollout restart deployment/homelab-universe`.

## OpenID Connect

For Authentik, Authelia, Keycloak, Pocket ID, Zitadel and others.

```yaml
access:
  publicUrl: https://universe.example.com
  oidc:
    issuer: https://id.example.com/application/o/universe/
    clientId: universe
    name: Example ID                # on the button
    credentialsDir: /run/oidc       # the field `client_secret`; leave it out for a public client
    allow: { groups: [homelab] }
```

- Register `https://universe.example.com/api/oidc/callback` as the redirect address.
- `allow` is needed. It takes `groups`, `emails` and `subjects`: one match is enough. An address counts only if the provider says that it is verified. `everyone` means everyone who has an account there, which with a
  public provider is everyone in the world.
- `groupsClaim` is `groups`, and `scopes` are `openid`, `profile` and `email`, unless you say otherwise. Some providers need a scope for the groups.

Password and provider can be used together.

## Kiosks

A link for a screen on a wall that nobody logs in to.

```bash
node server/kiosk.ts "Living room" https://universe.example.com
```

It prints a link and a few lines for the config. Open the link once on the screen, and put the lines under `access`:

```yaml
  kiosks:
    - name: Living room
      token: sha256:…              # only the mark of the token, so the config is no secret
      view: tour=wall&clean        # what the screen opens on
```

Whoever has the link can look, so do not send it around. Take the lines out of the config, and the screen is shut out at once. A kiosk sees the map, its events and [your own models](models.md). It sees no security holes, no history and no chat.

## More

Taking `access` out of the config needs a restart: while the server runs, such a file is refused.

`sessionHours` (168) is how long a login lasts. A new password or client secret ends all of them. Somebody who leaves a group at the provider can look until then. `openSummary: true` lets another dashboard read the four numbers of `/api/summary` without a login.
