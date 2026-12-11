---
ctime: 2026-12-10
mtime: 2026-12-10
spdx: GPL-3.0-only
title: "@chewygumxx/compose-config"
description: >-
  Generates the configuration files a tool cannot extend, from shared files and
  a repository's overlays.
tags:
  - npm
  - config
  - compose
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/compose-config/README.md
   -
   -->

# @chewygumxx/compose-config

Some tools read one configuration file and cannot extend a shared one, so a
repository that needs a change would otherwise copy the shared file and
watch it drift. `cgxx-compose` writes each such file instead, from the shared
file a configuration package declares and the repository's own additions in
`.config/overlay/`, and checks that the committed file is current.

| Writes                       | From                                                              | Overlay                                     |
| ---------------------------- | ----------------------------------------------------------------- | ------------------------------------------- |
| `.shellcheckrc`              | [`shellcheck-config`](./../shellcheck-config)                     | `.config/overlay/shellcheckrc`              |
| `.editorconfig-checker.json` | [`editorconfig-checker-config`](./../editorconfig-checker-config) | `.config/overlay/editorconfig-checker.json` |
| `.config/wt.toml`            | [`worktrunk-config`](./../worktrunk-config)                       | `.config/overlay/wt.toml`                   |

A file is written for every installed package that declares one, with or
without an overlay, so editors and CI read the house configuration from the
repository itself. The files are committed: edit the overlay, never the file.

## Usage

The build collection, `@chewygumxx/build-config`, installs this package, and
the `compose` step of [`@chewygumxx/hk-config`](./../hk-config) runs it:
`mise run format` writes the files, and `mise run lint` and CI fail when one
differs from its sources. Elsewhere:

```sh
bun add --dev --exact @chewygumxx/compose-config
bun run cgxx-compose generate   # write each file that differs
bun run cgxx-compose check      # fail if a file differs
```

## Overlays

Each overlay is merged by its file's format:

- **ShellCheck's rc file** gets the overlay's lines after the shared ones, as
  its directives accumulate. A comment explaining a `disable=` comes along.
- **JSON and TOML** merge the overlay into the shared file: tables by key, the
  overlay's value winning, and arrays joined, the shared items first. A table
  that meets an array becomes its first item, so an overlay's
  `[[pre-start]]` pipeline in `wt.toml` runs after the shared `pre-start`
  hooks.

A JSON or TOML file is compared by value, so its layout is left to Biome and
tombi, which format the file when it is written. A file's leading comments,
its modeline, licence and repository banner, are its own, and kept.

## Declaring a file

A package declares the files it composes in its `package.json`:

```json
"compose": [
    {
        "target": ".shellcheckrc",
        "source": "config.shellcheckrc",
        "overlay": "shellcheckrc",
        "format": "lines"
    }
]
```

`target` is the file written, relative to the repository; `source` the
shared file, relative to the package; `format` one of `lines`, `json` and
`toml`. `overlay` names the file in `.config/overlay/`, by default the
target's file name without a leading dot. Two packages may not compose one
file. The `overlaying-shared-configs` skill, under `skills/`, explains this
to an agent.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
