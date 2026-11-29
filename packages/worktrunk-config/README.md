---
ctime: 2026-11-29
mtime: 2026-11-29
spdx: GPL-3.0-only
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

- `wt.toml`, linked as a repository's `.config/wt.toml`, runs
  `mise install` as a `pre-start` hook, whose `postinstall` hook installs
  the packages and runs `setup`.
- `tools.toml` pins worktrunk; its `vendir` list declares worktrunk's
  source, for [`@chewygumxx/vendir-config`](../vendir-config).

## Usage

```sh
bun add --dev --exact @chewygumxx/worktrunk-config
ln -s ../node_modules/@chewygumxx/worktrunk-config/wt.toml .config/wt.toml
ln -s ../../../node_modules/@chewygumxx/worktrunk-config/tools.toml .config/mise/conf.d/70-cgxx-worktrunk.toml
```

worktrunk reads `.config/wt.toml` from the worktree a command runs in,
which has its packages installed. Project hooks need one-time approval:
`wt config approvals add`.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
