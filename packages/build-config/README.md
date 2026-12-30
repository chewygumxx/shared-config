---
ctime: 2026-11-29
mtime: 2026-11-29
spdx: (0BSD OR CC0-1.0)
title: "@chewygumxx/build-config"
description: >-
  The development environment of chewygumxx repositories in one
  devDependency: the mise tasks, commits, worktrees and vendored sources.
tags:
  - npm
  - config
  - collection
  - tasks
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/build-config/README.md
   -
   -->

# @chewygumxx/build-config

The development environment of chewygumxx repositories in one devDependency,
each member pinned exactly:

- [`@chewygumxx/mise-tasks-config`](./../mise-tasks-config), the standard
  tasks and their templates
- [`@chewygumxx/vendir-config`](./../vendir-config), which vendors the
  source of dependencies for agents
- [`@chewygumxx/worktrunk-config`](./../worktrunk-config), which provisions
  each new worktree
- [`@chewygumxx/compose-config`](./../compose-config), which writes the
  configuration files a tool cannot extend from the shared files and the
  repository's overlays
- the commit tooling: [`@chewygumxx/commitlint-config`](./../commitlint-config)
  for its prompt, [`@chewygumxx/cz-commitlint`](./../cz-commitlint),
  commitizen and cz-git

## Usage

```sh
bun add --dev --exact @chewygumxx/build-config
```

Bun installs each member at the top of `node_modules`, so each configuration,
CLI and skill is where it would be as a dependency of the repository's own. The
members' versions move with the collection: a release of a member releases the
collection with its new pin. Its `skills` field lists the members that ship
agent skills, which the skills CLI follows.

The collection's own skill, `managing-git-worktrees`, under `skills/`, makes
git worktrees that come out whole, with the dependencies, hooks, skills and
ignored files of the main checkout, whichever tool makes them.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
