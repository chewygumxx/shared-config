---
ctime: 2026-12-10
mtime: 2026-12-10
spdx: (0BSD OR CC0-1.0)
title: "@chewygumxx/jactionlint-config"
description: >-
  jactionlint's correctness checks for GitHub workflows, composite actions and
  Dependabot's configuration.
tags:
  - npm
  - config
  - jactionlint
  - github-actions
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/jactionlint-config/README.md
   -
   -->

# @chewygumxx/jactionlint-config

[jactionlint](https://jactionlint.jdx.dev)'s `correctness` profile: the
checks of actionlint, which jactionlint was forked from, and jactionlint's
own bug detectors, over GitHub workflows, composite actions and
`.github/dependabot.yml`. The default profile's security and policy rules,
such as pinning every action to a commit SHA, are left off until the
repositories pass them, then turned on here one at a time.

It replaces `@chewygumxx/actionlint-config`: jactionlint is maintained, and
its knowledge of actions is current, so it needs no ignore patterns.

## Usage

jactionlint is not an npm package; pin it with mise beside this one:

```sh
mise use jactionlint@2.7.1
bun add --dev @chewygumxx/jactionlint-config
```

In a chewygumxx repository, the validation collection,
`@chewygumxx/validate-config`, installs this package, and the `jactionlint`
step of [`@chewygumxx/hk-config`](./../hk-config) checks and fixes the files hk
selects by it. Elsewhere, name it:

```sh
jactionlint --config-file node_modules/@chewygumxx/jactionlint-config/config.yaml
```

jactionlint runs ShellCheck on each `run:` script with no rc file unless told
of one. The `jactionlint` step passes the repository's `.shellcheckrc`, or
[`@chewygumxx/shellcheck-config`](./../shellcheck-config)'s file without one,
so those scripts get the house checks too.

## Extending

A repository that needs more, such as its self-hosted runner labels or a
rule of the default profile, keeps its own `.github/jactionlint.yaml` and
extends this file, which the `jactionlint` step then stops naming:

```yaml
extends:
    - ../node_modules/@chewygumxx/jactionlint-config/config.yaml
self-hosted-runner:
    labels:
        - linux-arm
rules:
    missing-timeout: error
```

A relative path in `extends` starts from the directory of the file that lists
it. Keys merge by rule, glob and sub-key, the repository's file winning.

A repository still on actionlint's `.github/actionlint.yaml` keeps it: the
`jactionlint` step reads it with the `correctness` profile, as it sets none.
Rename it to `.github/jactionlint.yaml` and extend this file to move on.

## Skill and sources

The `composing-github-workflows` skill, under `skills/`, explains to an agent
how a chewygumxx repository composes its CI from the reusable workflows and
actions of [chewygumxx/.github](https://github.com/chewygumxx/.github), and
how to write workflows that pass jactionlint. This package's `vendir` list
declares the sources of jactionlint, at the version mise pins, and of
`jdx/mise-action` and `actions/checkout`, at the majors the workflows use,
for [`@chewygumxx/vendir-config`](./../vendir-config).

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
