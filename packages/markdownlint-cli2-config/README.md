---
ctime: 2026-10-05
mtime: 2026-10-05
spdx: GPL-3.0-only
title: "@chewygumxx/markdownlint-cli2-config"
description: >-
  markdownlint's defaults, adjusted to agree with @chewygumxx/remark-preset and
  the house style.
tags:
  - npm
  - config
  - markdownlint
  - markdown
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/markdownlint-cli2-config/README.md
   -
   -->

# @chewygumxx/markdownlint-cli2-config

markdownlint's defaults, adjusted to agree with
[`@chewygumxx/remark-preset`](../remark-preset) and the house style:

- `#` (ATX) headings and `-` list bullets
- an 80-column limit on prose; code, headings, tables and unbreakable links may
  exceed it
- hard tabs allowed in code only
- a front matter `title` does not count as the document's heading, and a blank
  line separates front matter from the first heading
- duplicate headings allowed under different parents
- lists inside blockquotes not checked for the spaces after `>`.

## Usage

```sh
bun add --dev markdownlint-cli2 @chewygumxx/markdownlint-cli2-config
```

Extend it from the `config` property of a `.markdownlint-cli2.jsonc`:

```jsonc
{
  "config": {
    "extends": "@chewygumxx/markdownlint-cli2-config"
  }
}
```

In a chewygumxx repository, the validation collection,
`@chewygumxx/validate-config`, installs this package, and the `markdownlint`
step of [`@chewygumxx/hk-config`](../hk-config) runs markdownlint-cli2 by it on
the files hk selects. Elsewhere, pass it the tracked files:

```sh
git ls-files -z '*.md' | xargs -0 -r markdownlint-cli2
```

## Extending

Rules set beside `extends` take precedence. markdownlint merges the extended
file shallowly, so an overridden rule loses this package's options for that
rule; restate any you want to keep:

```jsonc
{
  "config": {
    "extends": "@chewygumxx/markdownlint-cli2-config",
    "MD013": {
      "line_length": 100,
      "code_blocks": false,
      "headings": false,
      "tables": false
    }
  }
}
```

The shared file is named `config.jsonc` rather than `.markdownlint.jsonc` so
that markdownlint-cli2 does not treat it as a nested configuration inside this
repository.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
