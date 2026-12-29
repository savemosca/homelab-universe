# Access

Without `access`, whoever reaches the server sees everything. That is meant for one computer, where it listens on `127.0.0.1`, or for a proxy in front that asks for a login. The map shows names, addresses,
versions, weak spots and what is not backed up: treat it like a password list.

There are two ways to set a login, and they go together:

- **In the app**, under [Settings](#in-the-app): users with a password each, and an identity provider. Nothing to write.
- **In the config file**, for those who keep everything in Git. What the file says wins. The app shows it in grey and does not change it.

Always serve the map over HTTPS: a reverse proxy does that, see [Installing](deployment.md#behind-a-proxy).

## In the app

This needs `HISTORY_DIR`, a folder that outlives the container. The examples for Docker and Kubernetes have one.

1. Look in the log of the server for the line `To make the first user, open Settings in the app and give this code: …`. With Docker: `docker compose logs universe`.
2. Open *Settings*, *Users*. Give the code, a name and a password of 12 characters or more. From then on everybody has to log in.
3. Under *General*, set the public address. Single sign-on needs it. Open the map at that address first.

![Settings, with its users](settings-users.jpg)

Everybody sees *Appearance*, *Sound*, *Account* and *About*. Administrators also see:

| Section | What it does |
|---|---|
| *General* | Title, public address, refresh interval, session length, product icons, and the public summary |
| *Users* | An *administrator* changes settings, a *viewer* sees the whole map. Add, edit, disable or delete them |
| *Single sign-on* | An [identity provider](#openid-connect). It is tested before it is saved |
| *Wall screens* | Links for [screens that nobody logs in to](#kiosks) |
| *Activity* | Who came in, who was refused, and what was changed. *Log everyone out* |
| *System status* | A refused config, the history, sources and 3D models |
| *Configuration file* | What the file says, to read |

![Settings, with what the config file has decided in grey](settings-general.jpg)

A user who is deleted, disabled or given another password is out at once. Everybody can change their own password under *Account*. The last administrator cannot be removed while nobody else could manage.

All of it is kept in `settings.json` in `HISTORY_DIR`, which only the user of the server can read. Passwords are kept as scrypt hashes. **The client secret of a provider is kept as it is**, because it has to be sent there: protect backups of
this file, or give the secret in the config file instead.

If the file is lost, the users are lost too, and without a login in the config the map would be open again. This line keeps it closed; the code in the log then makes a new first user:

```yaml
access: { users: true }
```

A damaged file stops the start. **Forgot the only password?** Stop the server, remove `settings.json`, and begin again with the code. That also removes the other users, the provider and what *General* had set.

Sources, systems and the language model are set in the config file only.

## In the config file

```yaml
access:
  publicUrl: https://universe.example.com
  password: { credentialsDir: /run/access }
```

Secrets are given [as everywhere](sources.md#credentials). They are read when the server starts, and a missing one stops the start instead of letting everybody in.

## Password

The field `password`, 12 characters or more. After eight wrong tries in a minute the next ones wait. It is one door with one key, and has no name: where users are set too, leave the name empty.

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

Password, provider and users can be used together. Where the provider is the only way in, the map goes there by itself, and afterwards opens what the address had asked for.

## Who may manage

These may change the settings:

- Of the **users** made in the app, the administrators.
- Whoever has the **password** may manage.
- Of those who come from an **identity provider**, only those whom `manage` names. It takes `groups`, `emails` and `subjects`, as `allow` does, and gives no way in by itself: `allow` has to let them in too.
- A **kiosk** never may, and does not see it.

```yaml
access:
  oidc:
    # … as above
    allow: { groups: [homelab] }
    manage: { groups: [homelab-admins] }
```

Somebody who may manage can make a link that works until it is removed, even after their own login has ended. Name few. After a change of `manage`, log in again.

*Activity* lists the last 60 events: who came in, who was refused, wrong passwords, and what was changed. *Log everyone out* throws everybody out at once, you too; screens stay. Use it when a
device is lost or somebody has left the group. The same events are in the log of the server, on lines that begin with `Access:`.

## Kiosks

A link for a screen on a wall that nobody logs in to. A kiosk sees the map, its events and [your own models](models.md). It sees no security holes, no history and no chat.

### In the app

1. Open *Settings*, *Wall screens*, and press *Add screen*.
2. Give it a name, choose what it shows, and press *Create link*.
3. Open the link once on the screen, or point its camera at the QR code. It is shown only now.

*Edit* gives it another name or view. The link stays, and a screen that is open follows at once. *Reload* opens the page anew on a screen that is online. *Remove screen* shuts it out. Make one link for each screen, so that a lost tablet does not cost you the others.

This needs `HISTORY_DIR`, a folder that outlives the container. The file `access.json` there keeps names and marks of the links, never the links. Without the file those screens are shut out, and need new links.
A damaged file stops the start: remove it to begin without screens.

### In the config

For those who keep everything in Git. Such screens are shown under *Settings*, but only the config changes them. A screen that is open follows a new `view` by itself.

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

In a container: `docker compose exec universe node server/kiosk.ts "Living room" https://universe.example.com`, or `kubectl -n homelab-universe exec deploy/homelab-universe -- node server/kiosk.ts …`.

`view` is what stands behind the `?` of an address: `tour=wall` goes round by itself, `tour=themes` does so through all themes, `tour=mine` through the [saved views](guide.md), `view=…` opens one of them, `music=theme` plays what goes with the theme ([Music](music.md)), `repeat=off` lets it go round once, `pace=slow` or `pace=fast` changes how long it stays, `clean` hides everything but the scene, `intro=off` opens on the whole map, `theme=aquarium` and `quality=light` do what they say.
`intro=on&tour=wall&clean` begins at the computer: a touch switches it on and allows the sound, and then the tour goes round. After a minute and a half without a touch the tour begins by itself, so that a screen comes back after a power cut.
`awake` keeps the screen on outside of a tour too, as on a screen that shows the whole map: `view: intro=off&awake`. During a tour it always stays on.
`night=22-7` makes the screen dark between these hours, by its own clock. A touch lifts that for a minute.

### Good to know

Whoever has the link can look, so do not send it around. A browser that has opened one *is* that screen from then on: to use it as yourself again, press *Log in as yourself* in the overview or under *Settings*, *Account*. A screen stays logged in for 400 days after its last visit. A new password or client secret ends its login too: open the link again.

## More

Taking `access` out of the config needs a restart: while the server runs, such a file is refused.

`sessionHours` (168) is how long a login lasts. A new password or client secret ends all of them. Somebody who leaves a group at the provider can look until then, unless you log everyone out. `openSummary: true` lets another dashboard read the four numbers of `/api/summary` without a login.
