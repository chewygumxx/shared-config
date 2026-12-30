---
ctime: 2026-12-10
mtime: 2026-12-10
spdx: (0BSD OR CC0-1.0)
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

## Sections of a file of your own

A file written by hand, such as `AGENTS.md`, can hold a section a package
owns: a shared practice, corrected once in the package and updated in each
repository by `mise run format`. The repository names each section it
takes in `.config/sections.toml`, so no installed package can add one by
itself, and marks where it goes:

```toml
[[section]]
id     = "ci-verification"
file   = "AGENTS.md"
source = "@chewygumxx/agentic-library/fragments/ci-verification.md"
```

```markdown
<!-- section:ci-verification -->
<!-- /section:ci-verification -->
```

`generate` writes the source's text between the two markers, without the
source's own front matter, banner and modeline, and leaves every byte
outside them alone; a second run changes nothing. `check` fails when the
text differs, as after the package's update. Both fail, and write nothing,
when the file, the source or a marker is missing, when a marker appears
more than once or not on a line of its own, or when the end comes first:
removing the markers cannot switch the check off, as the declaration
still names the section. The version is the one the lockfile resolves.

A repository that keeps its own text instead records an exception, with
the digest of the package's text it reviewed and why:

```toml
exception = { digest = "sha256:…", reason = "Why this repository differs" }
```

`bun run cgxx-compose digest [id…]` prints the digest of each section's
text as the package now gives it. The section is then left as it is, until
the package's text changes:
`check` and `generate` then fail until someone reviews the change and
updates the digest. hk-config's `compose` step runs both, and fails when
`.config/sections.toml` exists without this package.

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
