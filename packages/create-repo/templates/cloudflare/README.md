---
ctime: 2026-09-29
mtime: 2026-11-29
spdx: (0BSD OR CC0-1.0)
title: repo-tmpl
description: "Cloudflare Worker Template"
tags:
  - repo
  - template
  - repository
  - cloudflare
  - workers
---

<!--
   -
   - ~chewygumxx/repo-tmpl.git
   - ::: :/README.md
   -
   -->

# repo-tmpl

This repository exists as a template for the creation of other
repositories. It is a Cloudflare Worker in TypeScript, tested in the
Workers runtime and deployed by a workflow once CI passes.

## Using this template

This is a template bundled in
[`@chewygumxx/create-repo`](https://github.com/chewygumxx/shared-config/tree/main/packages/create-repo).
Create a repository from it with:

```sh
bun create @chewygumxx/repo my-thing
```

## Development

Run `mise install` to set the repository up, then `mise tasks` to see what
it can do. `mise run check --all` runs what CI runs. `AGENTS.md` maps each
concern to the tool that owns it, and `.config/mise/` is where each is
configured.

`mise run dev` serves the Worker locally and `mise run types` regenerates
`worker-configuration.d.ts` after a change to `wrangler.jsonc`, which the
lint fails until it is current.

## Deploying

`.github/workflows/deploy.yaml` deploys the Worker with `wrangler deploy`
after CI passes on `main`, and when run by hand. It stays skipped, which
GitHub counts as passing, until you set these in the repository's
settings:

- the variable `CLOUDFLARE_ACCOUNT_ID`, your Cloudflare account ID
- the secret `CLOUDFLARE_API_TOKEN`, an API token that can edit Workers

`create-repo` sets neither.

## GitHub Apps

CI applies `.repo-metadata.jsonc` as the metadata App, and Release
Please proposes releases as the Release Please App. A repository created
with `--no-metadata` or `--no-release` has the App's workflow skipped. To
turn one on, set its `*_APP_CLIENT_ID` variable and `*_APP_PRIVATE_KEY`
secret; after `--no-metadata`, also set `metadata-sync` in `ci.yaml` back
to `${{ vars.METADATA_APP_CLIENT_ID != '' }}`.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
