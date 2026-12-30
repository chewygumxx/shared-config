---
ctime: 2026-10-05
mtime: 2026-10-05
spdx: (0BSD OR CC0-1.0)
title: "@chewygumxx/shellcheck-config"
description: >-
  ShellCheck's default checks plus the optional ones that catch mistakes rather
  than enforce a style.
tags:
  - npm
  - config
  - shellcheck
  - shell
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/shellcheck-config/README.md
   -
   -->

# @chewygumxx/shellcheck-config

Every check ShellCheck runs by default, plus the optional checks that catch
mistakes rather than enforce a style:

- `[[ ]]` over `[ ]` in bash and ksh
- a `case` without a default branch
- `[ "$var" ]` without `-n`
- exit codes masked by command substitutions and pipelines, beyond the
  default checks
- uppercase variables used but never assigned
- `which`, and unquoted variables that only look safe.

Sourced files are followed, and found relative to the script that sources
them.

## Usage

ShellCheck is not an npm package; pin it with mise beside this one:

```sh
mise use aqua:koalaman/shellcheck@0.11.0
bun add --dev @chewygumxx/shellcheck-config
```

In a chewygumxx repository, the validation collection,
`@chewygumxx/validate-config`, installs this package, and
[`@chewygumxx/compose-config`](./../compose-config), from the build collection,
writes it into the repository's own `.shellcheckrc`. ShellCheck finds that
file by itself, so editors, the `shellcheck` step of
[`@chewygumxx/hk-config`](./../hk-config) and the shared CI's shell job all
apply the house checks. hk-config's `jactionlint` step gives ShellCheck the
same file for workflows' `run:` scripts. Without `.shellcheckrc`, the
`shellcheck` step names this file itself. Elsewhere, pass it the tracked files:

```sh
git ls-files -z | xargs -0 -r shfmt -f | tr '\n' '\0' | xargs -0 -r shellcheck --rcfile node_modules/@chewygumxx/shellcheck-config/config.shellcheckrc
```

## Extending

ShellCheck reads one file, which cannot extend another. Put a repository's own
directives in `.config/overlay/shellcheckrc`, which compose-config adds after
these, with the comments that explain them, then run `mise run format`:

```sh
# Sourced files such as ~/.profile are not in the repository to follow.
disable=SC1091
```

Never edit `.shellcheckrc` itself. A suppression that concerns one script
belongs in the script, as a `# shellcheck disable=SC2034` directive.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
