# Security

Please do not open an issue. Report it in private with [Report a vulnerability](https://github.com/savemosca/homelab-universe/security/advisories/new) on GitHub. Fixes are made for the newest version.

The most serious would be: getting past the login or out of what a kiosk may see, managing without the right to, reading a secret or having one shown, making the server send requests to a place of your choice, changing anything in the homelab, and running script
in the page through names, labels or answers of a model.

What is meant to be so: without `access` there is no login, and a map that is open to a network shows all it knows. See [docs/access.md](docs/access.md).

## What the server does

- It only reads, with the least rights that each program allows: [docs/sources.md](docs/sources.md).
- Credentials come from files or OpenBao. They are not logged and never reach the page.
- The page loads nothing from other hosts. Icons come through the server, from a short list of hosts.
- With a language model, a description of the homelab is sent to the address you name, and nowhere else.
- Links for screens, passwords and client secrets are never written down: of a link only its SHA-256 is kept, in a file that only the server's user can read.
- Orders are taken only from the page itself, by its `Origin`, and only from those who may [manage](docs/access.md#who-may-manage).
- The last logins, with the names that the provider gives, are kept in `HISTORY_DIR`. Only those who may manage see them.
- Users made in the app have scrypt hashes instead of passwords. The first one needs a code from the log of the server, so that it is not whoever comes by first. A client secret set in the app is kept as it is in `settings.json`, readable only by the user of the server, and is never shown again.
- There is no telemetry and no check for updates.
