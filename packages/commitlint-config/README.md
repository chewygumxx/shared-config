---
ctime: 2026-10-04
mtime: 2026-10-05
spdx: GPL-3.0-only
title: "@chewygumxx/commitlint-config"
description: >-
  Conventional Commits with a 50-character header, a 72-character body, fixed
  types and optional scopes.
tags:
  - npm
  - config
  - commitlint
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/commitlint-config/README.md
   -
   -->

# @chewygumxx/commitlint-config

Conventional Commits with a 50-character header, a 72-character body, a shared
list of types and an optional list of scopes. Dependabot's signed-off version
bumps are exempt.

```sh
bun add --dev @commitlint/cli @chewygumxx/commitlint-config
```

```ts
// .commitlintrc.mts
import { defineConfig } from "@chewygumxx/commitlint-config";

export default defineConfig({
  scopes: [
    { name: "claude", fullName: "Claude", description: "Claude Code assets" },
  ],
});
```

Without `scopes`, any scope is accepted, and
`extends: ["@chewygumxx/commitlint-config"]` works too. Pass a nonempty list of
`types` to `defineConfig` to replace the shared types in the lint rules and
commit choices. The shared `types` list is exported for reuse.

The configuration's `prompt` serves both commitlint's own prompt and the
cz-git adapter for commitizen: its choices list each type and scope by
title and description, and allow a breaking change on any type.

The `writing-conventional-commits` skill, under `skills/`, gives an agent
the rules, how releases follow from the messages, and the `Release-As`
footer.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
