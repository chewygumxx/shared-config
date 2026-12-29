---
name: overlaying-shared-configs
description: >-
  Changes the configuration files that @chewygumxx/compose-config writes
  from a shared file and the repository's overlay: .shellcheckrc,
  .editorconfig-checker.json and .config/wt.toml. Use when a ShellCheck
  directive, an editorconfig-checker exclusion or a worktrunk hook is
  needed, when one of those files is about to be edited, or when the
  compose lint step fails.
license: GPL-3.0-only
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/compose-config/skills/overlaying-shared-configs/SKILL.md
   -
   -->

# Overlaying shared configs

ShellCheck, editorconfig-checker and worktrunk each read one file and
cannot extend a shared one. `cgxx-compose` writes those files from the
shared file a configuration package declares and the repository's own
additions in `.config/overlay/`. The written files are committed, and a
comment at the top of each says where it comes from.

| File                         | Edit instead                                |
| ---------------------------- | ------------------------------------------- |
| `.shellcheckrc`              | `.config/overlay/shellcheckrc`              |
| `.editorconfig-checker.json` | `.config/overlay/editorconfig-checker.json` |
| `.config/wt.toml`            | `.config/overlay/wt.toml`                   |

Never edit the written file: the `compose` step fails on any difference,
and the next `mise run format` overwrites it.

## Make a change

1. Write only the addition in the overlay, creating it if need be. Keep
   the shared file's settings out of it.
2. Run `mise run format`, which rewrites the file.
3. Commit the overlay and the file together.

How each overlay merges:

- `shellcheckrc` lines follow the shared ones. Explain each `disable=` in
  a comment above it; the comment is carried into `.shellcheckrc`.
- `editorconfig-checker.json` merges by key, and its arrays, such as
  `Exclude`, add to the shared ones.
- `wt.toml` merges by table. A key replaces the shared one of the same
  name, as `install` in `[pre-start]` would. A `[[pre-start]]` pipeline
  runs after the shared `pre-start` hooks, for steps that need the tools
  installed first.

A suppression that concerns one script belongs in the script, as a
`# shellcheck disable=SC2086` directive, not in the overlay.

## Sections of a file written by hand

`.config/sections.toml` lists the sections of the repository's own files,
such as `AGENTS.md`, that a package owns, each between
`<!-- section:<id> -->` and `<!-- /section:<id> -->`. Edit the text
around a section freely; never inside it, which `mise run format`
rewrites from the package. To differ from the package on purpose, add an
`exception` with the digest of the package's text you reviewed and the
reason, which the compose step's message gives when the text changes.

## When the compose step fails

`mise run lint` reports a file that differs from its sources: a package
update changed a shared file, an overlay changed, or the file was edited
by hand. Move any hand edit into the overlay, run `mise run format` and
commit the result. A package that was removed leaves its file behind;
delete it.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
