# Taking part

Thank you. The most useful things are new [sources](docs/writing-a-source.md), new [themes](docs/themes.md), and reports from homelabs that look different from ours.

For anything larger than a source, a theme or a fix, open an issue first, so that nobody works for nothing.

## Set up

Node 24 or later. No homelab is needed: the demo has one.

```bash
npm ci
DEMO=1 npm run dev     # the page on port 5173, with reload
npm test
npm run build          # checks the types too
```

With a config in `config/universe.local.yaml`, which git ignores, leave out `DEMO=1`. `npm run check` asks every source once.

[docs/architecture.md](docs/architecture.md) says where things go.

## What a change should be

- **One thing**, as small as it can be, with a test for rules and mappings.
- **Read only.** Nothing here changes a homelab. Changes that write to one will not be merged.
- **Light.** A new dependency needs a good reason, and the server needs an even better one.
- **Useful.** A new sign on the map stands for something true, is in the legend, and does not crowd out the rest.
- **Without private data.** No real names, addresses, IDs or screenshots of your homelab. Use the demo, `example.lan` and `192.0.2.0/24`.
- **Documented** where a user would look for it, in the same pull request.

Code is written to be read: short, with comments that say why. There is no formatter; follow the file you are in. Commit messages follow [Conventional Commits](https://www.conventionalcommits.org).
Changes that users notice get a line under *Unreleased* in the [changelog](CHANGELOG.md).

Help from a language model is fine. You answer for the result: read it, run it, and be able to explain it.

What you contribute is under the licence of the project, AGPL-3.0-or-later, and stays yours.

## Releases

A maintainer moves *Unreleased* to a version, runs `npm version`, and pushes the tag. GitHub builds the image for both platforms.
