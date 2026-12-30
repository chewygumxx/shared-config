---
ctime: 2026-10-04
mtime: 2026-10-05
spdx: (0BSD OR CC0-1.0)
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

`cgxx-commit-rules` prints the rules of the repository's resolved
configuration, its types and scopes with their descriptions and the length
limits, as instructions for whoever writes a message. The shared mise task
`commit:rules` runs it, so a tool generating messages, such as worktrunk's
`commit.generation` command, can add the current rules to its prompt instead
of keeping a copy of them:

```sh
rules=$(mise run commit:rules 2>/dev/null </dev/null) || rules=
```

The `writing-conventional-commits` skill, under `skills/`, gives an agent
the rules, how releases follow from the messages, and the `Release-As`
footer.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
