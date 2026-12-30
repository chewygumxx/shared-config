---
ctime: 2026-11-29
mtime: 2026-11-29
spdx: (0BSD OR CC0-1.0)
title: "@chewygumxx/validate-config"
description: >-
  The validation tooling of chewygumxx repositories in one devDependency:
  the configurations hk runs its steps by, the steps, and the CLIs they run.
tags:
  - npm
  - config
  - collection
  - lint
  - format
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/validate-config/README.md
   -
   -->

# @chewygumxx/validate-config

The validation tooling of chewygumxx repositories in one devDependency, each
member pinned exactly: what lints, formats, tests and type-checks.

- [`@chewygumxx/hk-config`](./../hk-config), the steps and hooks, with the
  configurations they read: Biome, prettier, remark, markdownlint,
  yamllint, CSpell, ShellCheck, editorconfig-checker, jactionlint, tombi,
  TypeScript and commitlint
- the CLIs the steps run, at the versions hk-config's peer ranges allow:
  Biome, prettier, remark, markdownlint-cli2, CSpell, knip, TypeScript,
  sort-package-json, commitlint, publint and attw
- Bun's types, for the type check

## Usage

```sh
bun add --dev --exact @chewygumxx/validate-config
```

Bun installs each member at the top of `node_modules`, so each configuration,
CLI and skill is where it would be as a dependency of the repository's own. The
members' versions move with the collection: a release of a member releases the
collection with its new pin. Its `skills` field lists the members that ship
agent skills, which the skills CLI follows.

Language servers are reserved for a later release.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
