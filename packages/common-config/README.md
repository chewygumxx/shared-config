---
ctime: 2026-11-29
mtime: 2026-11-29
spdx: (0BSD OR CC0-1.0)
title: "@chewygumxx/common-config"
description: >-
  The tooling every chewygumxx repository shares beyond validation and the
  development environment, in one devDependency.
tags:
  - npm
  - config
  - collection
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/common-config/README.md
   -
   -->

# @chewygumxx/common-config

The tooling every chewygumxx repository shares beyond validation and the
development environment, in one devDependency, each member pinned
exactly:

- secretlint, with [`@chewygumxx/secretlint-rule-preset`](./../secretlint-rule-preset)
- sync-header-metadata, which checks and writes each file's header
- the skills CLI, which links the agent skills the packages ship

## Usage

```sh
bun add --dev --exact @chewygumxx/common-config
```

Bun installs each member at the top of `node_modules`, so each
configuration, CLI and skill is where it would be as a dependency of the
repository's own. The members' versions move with the collection: a
release of a member releases the collection with its new pin. A new pin of
secretlint, sync-header-metadata or the skills CLI, which are not
shared-config's, arrives with the collection's next release.

The collection's own skills, under `skills/`:

- `maintaining-bun-repositories` tells an agent how a repository the
  scaffolder set up fits together and is kept working: its collections
  and pins, bumping them and hk, Dependabot's majors, and checks that
  fail in CI alone.
- `publishing-to-npm` publishes any npm package from GitHub Actions by
  trusted publishing, with provenance: the first version by hand, the
  publisher made with `npm trust`, the release workflow, and a script
  that checks a package before it is published and the exact version
  after.

The repository scaffolder, [`@chewygumxx/create-repo`](./../create-repo),
joins once it ships checks of a repository's conformity. Its templates
depend on this collection, so until then each would release the other in
turn.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
