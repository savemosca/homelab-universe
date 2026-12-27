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

For maintainers. A version goes out through a pull request like any change, and the tag comes after it.

1. On a branch from `main`, rename *Unreleased* in the changelog to the version, and run `npm version 1.2.3 --no-git-tag-version`.
2. Open the pull request, and merge it when the checks pass.
3. Look at what is in `main` now: something else may have been merged meanwhile, and goes out too. Its line in the changelog must stand under this version.
4. Tag the merge commit and push the tag: `git tag -a v1.2.3 <commit> -m v1.2.3 && git push origin v1.2.3`.

The tag starts the release: GitHub checks that it equals the version in `package.json`, builds the image for both platforms, and writes the release. Merging alone publishes nothing.

A branch that was open during a release needs a look at the changelog after it takes in `main`: git may leave its lines under the version that is already out. Move them to *Unreleased*.
