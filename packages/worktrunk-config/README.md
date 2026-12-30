---
ctime: 2026-11-29
mtime: 2026-11-29
spdx: (0BSD OR CC0-1.0)
title: "@chewygumxx/worktrunk-config"
description: >-
  worktrunk hooks that provision each new worktree of a chewygumxx
  repository, and the worktrunk version they are written for.
tags:
  - npm
  - config
  - worktrunk
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/worktrunk-config/README.md
   -
   -->

# @chewygumxx/worktrunk-config

[worktrunk](https://worktrunk.dev) hooks that provision each new worktree
before anyone enters it, so an agent or a shell can commit straight away.

- `wt.toml`, which [`@chewygumxx/compose-config`](./../compose-config)
  writes into a repository's `.config/wt.toml`, runs `mise install` as a
  `pre-start` hook, whose `postinstall` hook installs the packages and runs
  `setup`.
- `tools.toml` pins worktrunk; its `vendir` list declares worktrunk's
  source, for [`@chewygumxx/vendir-config`](./../vendir-config).

## Usage

```sh
bun add --dev --exact @chewygumxx/worktrunk-config
ln -s ../../../node_modules/@chewygumxx/worktrunk-config/tools.toml .config/mise/conf.d/70-cgxx-worktrunk.toml
```

The build collection, `@chewygumxx/build-config`, installs this package and
compose-config, whose `mise run format` writes `.config/wt.toml`. The file is
committed, so a new worktree has its hooks before its packages are installed.
Project hooks need one-time approval: `wt config approvals add`.

## Extending

worktrunk reads one project file, which cannot extend another. Put a
repository's own hooks and settings in `.config/overlay/wt.toml`, which
compose-config merges into this file by table, then run `mise run format`. A
`[[pre-start]]` pipeline in the overlay runs after the shared `pre-start`
hooks, for steps that need the tools installed first:

```toml
[[pre-start]]
build = "mise run build"
```

Never edit `.config/wt.toml` itself. Commit messages need no
`[commit.generation]` here: the user's generation command reads the
repository's commitlint rules when it runs.

The `managing-worktrunk-worktrees` skill, under `skills/`, explains `wt` and
`.config/wt.toml`'s hooks, approvals and aliases to an agent.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
