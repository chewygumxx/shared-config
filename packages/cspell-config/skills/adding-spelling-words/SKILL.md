---
name: adding-spelling-words
description: >-
  Settles CSpell's unknown-word failures in chewygumxx repositories, which
  import @chewygumxx/cspell-config: fixing a misspelling, or adding a
  word to the repository's own .config/cspell.json or to the house word
  list every repository shares, with `mise run words:add`. Use when
  `mise run lint` or CI reports "Unknown word", or when introducing a
  name, tool or term the spell check does not know.
license: (0BSD OR CC0-1.0)
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/cspell-config/skills/adding-spelling-words/SKILL.md
   -
   -->

# Adding spelling words

The cspell step checks every file git does not ignore, in British and
American English with CSpell's software dictionaries. `.config/cspell.json`
imports `@chewygumxx/cspell-config`, whose house list,
`en.utf-8.add`, holds the words every repository uses. Neovim reads the
same list as a spellfile.

## Decide what the word is

1. **A misspelling**: fix it. Check identifiers too, which CSpell splits
   at case changes and underscores.
2. **A word of this repository's alone**, such as its own name or a term
   of its domain: add it to the repository.
3. **A word any chewygumxx repository may use**, such as a tool, a
   package or a command (`worktrunk`, `vendir`, `endfor`): add it to the
   house list in `chewygumxx/shared-config`, and to the repository too
   until a release of cspell-config brings it.

Do not reach for `cspell:disable` comments or `ignorePaths` to silence a
real word.

## Add it

```sh
mise run words:add <word>...           # .config/cspell.json
mise run words:add --commit <word>...  # and commit the file alone
```

The words stay sorted without regard to case, and a word already known
in any case is skipped. In `chewygumxx/shared-config`, `words:add`
targets the house list and commits it as `fix(cspell): Know <words>`, so
the next release carries it.

The command is `cgxx-cspell-words`, from cspell-config; `--file` names
another dictionary, a CSpell JSON configuration or a word list, and
`--type` the commit's type and scope.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
