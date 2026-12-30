---
ctime: 2026-09-29
mtime: 2026-11-29
spdx: (0BSD OR CC0-1.0)
title: repo-tmpl
description: "TypeScript Repository Template"
tags:
  - repo
  - template
  - repository
  - typescript
---

<!--
   -
   - ~chewygumxx/repo-tmpl.git
   - ::: :/README.md
   -
   -->

# repo-tmpl

This repository exists as a template for the creation of other
repositories. Its source is TypeScript in `src/`, which Bun runs as it is,
with no build.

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

## GitHub Apps

CI applies `.repo-metadata.jsonc` as the metadata App, and Release
Please proposes releases as the Release Please App. A repository created
with `--no-metadata` or `--no-release` has the App's workflow skipped. To
turn one on, set its `*_APP_CLIENT_ID` variable and `*_APP_PRIVATE_KEY`
secret; after `--no-metadata`, also set `metadata-sync` in `ci.yaml` back
to `${{ vars.METADATA_APP_CLIENT_ID != '' }}`.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
