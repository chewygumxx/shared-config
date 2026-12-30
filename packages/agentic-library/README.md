---
ctime: 2026-11-29
mtime: 2026-11-29
spdx: (0BSD OR CC0-1.0)
title: "@chewygumxx/agentic-library"
description: >-
  Agent assets for chewygumxx repositories beyond those the configuration
  packages ship with their tools: the skill for writing agent skills.
tags:
  - npm
  - config
  - collection
  - agents
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/agentic-library/README.md
   -
   -->

# @chewygumxx/agentic-library

Agent assets for chewygumxx repositories beyond those the configuration
packages ship with the tools they are about: for now, the
`authoring-agent-skills` skill, under `skills/`, which writes, checks,
evaluates, reviews and releases agent skills, with its checker script and a
miner of past sessions' corrections.

A skill about a package's tool ships in that package's own `skills/`; this
collection keeps those that span the agents themselves.

`fragments/` holds practices that span repositories, for a repository's
`AGENTS.md` to hold as sections that compose-config keeps current:
`ci-verification.md`, the practice for verifying a change. A repository
names each one it takes in `.config/sections.toml`, as
[`@chewygumxx/compose-config`](./../compose-config) describes.

```sh
bun add --dev --exact @chewygumxx/agentic-library
```

The checker script bundles [yaml](https://eemeli.org/yaml/), which is ISC,
with its notice in `yaml.LICENSE` beside it. So the package, and the skill, are
`(0BSD OR CC0-1.0) AND ISC`, where every other package is `(0BSD OR CC0-1.0)`.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
