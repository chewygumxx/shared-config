---
ctime: 2026-10-05
mtime: 2026-10-05
spdx: (0BSD OR CC0-1.0)
title: "@chewygumxx/cspell-config"
description: >-
  CSpell's defaults with the house vocabulary, in British and American English
tags:
  - npm
  - config
  - cspell
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/cspell-config/README.md
   -
   -->

# @chewygumxx/cspell-config

CSpell's defaults with the house vocabulary:

- British and American English, so prose in British English and code naming
  American APIs both pass
- the words in [`en.utf-8.add`](./en.utf-8.add): tools, their authors and the
  repositories' own terms that cspell's dictionaries lack
- vim modelines and `--diff-filter=` flags not checked
- `.gitignore`d files, `LICENSE`s and REUSE's `LICENSES/` texts, lockfiles,
  vendir's among them, and compiled Vim spell files skipped.

## Usage

```sh
bun add --dev cspell @chewygumxx/cspell-config
```

Import it from `.config/cspell.json`:

```json
{
  "import": ["@chewygumxx/cspell-config"]
}
```

In a chewygumxx repository, the validation collection,
`@chewygumxx/validate-config`, installs this package, and the `cspell` step of
[`@chewygumxx/hk-config`](./../hk-config) checks the files hk selects.
Elsewhere, pass CSpell the tracked files:

```sh
git ls-files -z | xargs -0 -r cspell --no-progress --no-summary --no-must-find-files
```

## Extending

Words only one repository uses belong beside the import rather than in the
shared list:

```json
{
  "import": ["@chewygumxx/cspell-config"],
  "words": ["commitlintconfig"]
}
```

`en.utf-8.add` is one word per line with `#` comments: a Vim word list, named
as Neovim's `spellfile` requires, so Neovim can list it after its own word list
and check against the same vocabulary.

## Adding words

`cgxx-cspell-words add <word>...` adds words to `.config/cspell.json`'s
`words`, or to the word list or configuration `--file` names, sorted without
regard to case and skipping any already known. `--commit` commits the file
alone, as `<type>: Know <words>`, with `--type` giving the type and scope,
`chore` by default. The `words:add` task of
[`@chewygumxx/mise-tasks-config`](./../mise-tasks-config) runs it.

The `adding-spelling-words` skill, under `skills/`, tells an agent when a
word belongs to the repository, when to the house list, and when it is a
misspelling.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
