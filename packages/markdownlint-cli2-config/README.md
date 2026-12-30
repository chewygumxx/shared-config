---
ctime: 2026-10-05
mtime: 2026-10-05
spdx: (0BSD OR CC0-1.0)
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
[`@chewygumxx/remark-preset`](./../remark-preset) and the house style:

- `#` (ATX) headings and `-` list bullets
- an 80-column limit on prose; code, headings, tables and unbreakable links may
  exceed it
- hard tabs allowed in code only
- a front matter `title` does not count as the document's heading, and a blank
  line separates front matter from the first heading
- duplicate headings allowed under different parents
- lists inside blockquotes not checked for the spaces after `>`
- relative link destinations beginning with `./`, by the
  [`relative-link-prefix`](#relative-link-prefix) rule this package ships.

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

The rules this package ships reach a repository only through markdownlint-cli2
options, as `customRules`, which `config.extends` does not carry. Pass the base
options, `base.markdownlint-cli2.jsonc`, with `--config`. They load the rules
and extend `config.jsonc`, beneath any `.markdownlint-cli2.jsonc` the
repository keeps, so a repository needs no file of its own and one that keeps
one need not name the rules:

```sh
git ls-files -z '*.md' |
    xargs -0 -r markdownlint-cli2 \
        --config node_modules/@chewygumxx/markdownlint-cli2-config/base.markdownlint-cli2.jsonc
```

In a chewygumxx repository, the validation collection,
`@chewygumxx/validate-config`, installs this package, and the `markdownlint`
step of [`@chewygumxx/hk-config`](./../hk-config) passes the base options on
the files hk selects, so a new rule arrives with an update of the collection.
An editor or other tool that runs markdownlint-cli2 by itself needs the same
`--config` to report the rules.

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

Each rule this package ships is on by default, and a rule set to `false`
beside `extends` turns it off.

The shared files are named `config.jsonc` and `base.markdownlint-cli2.jsonc`
rather than `.markdownlint.jsonc` and `.markdownlint-cli2.jsonc` so that
markdownlint-cli2 does not treat them as nested configuration inside this
repository.

## Rules

### `relative-link-prefix`

A relative link destination begins with `./`, so it reads as a path from the
document. Links, images and reference definitions are checked, those in angle
brackets included; a destination with a scheme, beginning with `/`, `#` or
`?`, or in raw HTML is left alone. `--fix` inserts the `./`:

| Before                  | After                     |
| ----------------------- | ------------------------- |
| `[text](file.ext)`      | `[text](./file.ext)`      |
| `[text](../file.ext)`   | `[text](./../file.ext)`   |
| `![alt](<my file.png>)` | `![alt](<./my file.png>)` |
| `[ref]: other.md#part`  | `[ref]: ./other.md#part`  |
| `[text](.)`             | `[text](./)`              |

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
