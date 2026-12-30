---
ctime: 2026-10-05
mtime: 2026-10-05
spdx: (0BSD OR CC0-1.0)
title: "@chewygumxx/editorconfig-checker-config"
description: >-
  editorconfig-checker's defaults with the indent size check off, leaving
  indentation to the formatters.
tags:
  - npm
  - config
  - editorconfig
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/editorconfig-checker-config/README.md
   -
   -->

# @chewygumxx/editorconfig-checker-config

editorconfig-checker's defaults with the indent size check off, which the
shared CI of chewygumxx/.github takes from this package: YAML sequences,
Markdown list continuations and verbatim licence text break it
legitimately, and the formatters own indentation. Indent style, charset,
line endings, trailing whitespace and final newlines are still checked,
except in `LICENSES/`, where REUSE keeps each licence's text as published.

## Usage

editorconfig-checker is pinned with mise, as CI pins it:

```sh
mise use aqua:editorconfig-checker/editorconfig-checker@4.0.2
bun add --dev @chewygumxx/editorconfig-checker-config
```

In a chewygumxx repository, the validation collection,
`@chewygumxx/validate-config`, installs this package, and
[`@chewygumxx/compose-config`](./../compose-config), from the build collection,
writes it into the repository's own `.editorconfig-checker.json`, which
editorconfig-checker finds by itself. The `editorconfig` step of
[`@chewygumxx/hk-config`](./../hk-config) names this file itself only without
one. Elsewhere, pass it the tracked files:

```sh
editorconfig-checker -config node_modules/@chewygumxx/editorconfig-checker-config/config.json
```

The file has no `Version`, so that it applies to whichever version of
editorconfig-checker runs it.

## Extending

editorconfig-checker reads one file, which cannot extend another. Put a
repository's additions, such as an `Exclude` pattern, in
`.config/overlay/editorconfig-checker.json`, which compose-config merges into
this file, its arrays added to these, then run `mise run format`:

```json
{ "Exclude": ["^vendor/"] }
```

Never edit `.editorconfig-checker.json` itself.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
