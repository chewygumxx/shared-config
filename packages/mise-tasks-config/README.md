---
ctime: 2026-11-20
mtime: 2026-11-29
spdx: (0BSD OR CC0-1.0)
title: "@chewygumxx/mise-tasks-config"
description: >-
  The standard mise tasks of chewygumxx repositories, and the cgxx: templates
  they extend, which hand linting and formatting to hk.
tags:
  - npm
  - config
  - mise
  - hk
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/mise-tasks-config/README.md
   -
   -->

# @chewygumxx/mise-tasks-config

The standard [mise](https://mise.jdx.dev) tasks of chewygumxx repositories,
each with the `cgxx:` template it extends. A repository links the two files
into `.config/mise/conf.d/` and has every task; it declares only what it
replaces or adds. The `lint` and `format` tasks run [hk](https://hk.jdx.dev)
with the steps of [`@chewygumxx/hk-config`](./../hk-config).

| Task | Aliases | Runs |
| --- | --- | --- |
| `install` | `i` | `bun ci`, then `setup` |
| `setup` | | every `setup:*` task: the packages' tools, hk's Git hooks, and what other packages add |
| `lint` | `l` | hk's check hook |
| `format` | `f`, `fmt` | hk's fix hook, leaving fixes unstaged |
| `test` | `t` | `bun test --pass-with-no-tests` |
| `check` | `c` | `lint` and `test` |
| `commit` | `cm`, `cz`, `czg` | Commitizen with the cz-git adapter |
| `commit:lint` | `lint:commit` | commitlint on a commit message file |
| `commit:rules` | | `cgxx-commit-rules`, from commitlint-config: the rules a message must meet |
| `skills` | | the skills CLI's sync of the packages' agent skills, quietly |
| `release:as` | | a commit with a `Release-As:` footer |
| `words:add` | | `cgxx-cspell-words add`, from cspell-config |
| `act` | `exec-ci` | the shared remote act task |

`std.task.toml` holds the standard tasks and also sets `min_version`, the
`experimental` setting the remote act task needs, and a pin of `usage`.
mise keeps its first copy of the remote act script until `mise cache
clear`: after chewygumxx/.github moves `v1`, run `mise cache clear` to
replace it. `mise run --no-cache act` runs a fresh copy once, and leaves the
cached one as it was.
`validate.task.toml` holds lint, format, test, check and `words:add`, and
the environment hk runs with. `cgxx:release:tag`, a template no task
extends, bumps the version, commits, tags and pushes, for a repository
without Release Please.

Lint and format select changed files by default. `check` passes its file
selection to lint and also runs the tests. Use `--staged` to select staged
files or `--all` to include every file Git tracks or leaves unignored. Use
`--step <name>` with lint or format to run one hk step, and `--verbose` for
hk's debug output. Every selected step runs even if another fails.

A change to a path in `$CGXX_WIDEN_ON`, by default `bun.lock`, `.config` and
the root configuration files of Biome, EditorConfig, knip, markdownlint and
secretlint, selects every file, as it can change the result for any of
them. Under `--staged`, only a staged change widens, and to every file in
the index, so untracked files stay out.

## Usage

```sh
bun add --dev --exact @chewygumxx/mise-tasks-config @chewygumxx/hk-config
mkdir -p .config/mise/conf.d
ln -s ../../../node_modules/@chewygumxx/mise-tasks-config/std.task.toml .config/mise/conf.d/50-cgxx-std.toml
ln -s ../../../node_modules/@chewygumxx/mise-tasks-config/validate.task.toml .config/mise/conf.d/60-cgxx-validate.toml
```

The build collection, `@chewygumxx/build-config`, brings this package.
mise loads the tasks through the links once the package is installed, so
`.config/mise/config.toml` pins Bun and installs the packages from its
`postinstall` hook, then runs `setup`:

```toml
[tools]
bun = "1.4.5"

[[hooks.postinstall]]
run = 'test -n "${CI-}" || { bun ci && mise run setup; }'
```

In CI, run `mise exec -- bun ci` after `mise install`. A `mise run` that
installs a tool mise has not yet installed fires the same hook.

`skills` needs the `skills` CLI, and does nothing without it. It links the
skills for `claude-code` and `codex`, or the agents `$CGXX_SKILLS_AGENTS`
names, and prints only a failure, or everything with `--verbose`. In CI it
fails when `skills-lock.json` is stale; `CGXX_SKILLS_UPDATE=1` lets it
write the lock there, as for a new repository. A `prepare` script runs it on
every install:

```json
"prepare": "! command -v mise > /dev/null || mise run --quiet skills"
```

## Extending

A task of the repository's own, in a file `[task_config] includes`
names, replaces the shipped task of the same name entirely. Extend the
template to keep what it does not set itself:

```toml
[test]
extends = "cgxx:test"
run     = "bun run vitest run"
```

A package adds provisioning by shipping a `setup:<name>` task, which runs
after `setup:tools` when it `depends` on it. The repository's
`.config/mise/config.toml` wins over the links for `[tools]`, `[env]` and
settings, so widen lint on more paths there:

```toml
[env]
CGXX_WIDEN_ON = "bun.lock .config packages"
```

`release:as <version>` commits nothing but the footer, which Release Please
applies to the root package. In a monorepo a commit belongs to the packages
whose files it touches, so stage a change under the package and pass its
directory and the header: `release:as 2.0.0 packages/x -m "feat(x): ..."`.

Its skills, under `skills/`, explain to an agent the tasks it ships
(`using-shared-mise-tasks`), how a repository's tasks are designed and
named (`configuring-mise-tasks`), the usage specs that describe their
arguments and flags (`writing-usage-specs`), and how test files are
mapped to tasks (`mapping-tests`). This package's `vendir` list declares
the sources of mise and usage, for
[`@chewygumxx/vendir-config`](./../vendir-config).

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
