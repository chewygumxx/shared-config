---
name: using-shared-mise-tasks
description: >-
  Runs, overrides and adds to the mise tasks that
  @chewygumxx/mise-tasks-config and the other configuration packages ship
  through .config/mise/conf.d/: install, setup, lint, format, test, check,
  commit, skills, release:as, words:add and the rest. Use when deciding
  which command to run in a chewygumxx repository, when a task is missing
  or does the wrong thing, when giving a repository a task of its own,
  replacing a shipped one, or changing a tool pin, and when a fresh clone
  or worktree is not yet provisioned.
license: (0BSD OR CC0-1.0)
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/mise-tasks-config/skills/using-shared-mise-tasks/SKILL.md
   -
   -->

# Using the shared mise tasks

mise is each repository's switchboard. `.config/mise/` says which tool
does what: `config.toml` holds what the repository needs before its
packages install and what it does differently, and `conf.d/` links the
files the configuration packages ship, each with its tasks, the `cgxx:`
templates those extend, and the tool pins it owns:

| Link | From | Holds |
| --- | --- | --- |
| `40-cgxx-hk.toml` | hk-config `tools.toml` | hk and the linters |
| `50-cgxx-std.toml` | mise-tasks-config `std.task.toml` | the standard tasks, `usage` |
| `60-cgxx-validate.toml` | mise-tasks-config `validate.task.toml` | lint, format, test, check |
| `70-cgxx-vendor.toml` | vendor-source `tasks.toml` | chezmoi, `vendor` |
| `70-cgxx-worktrunk.toml` | worktrunk-config `tools.toml` | worktrunk |

`mise tasks` lists every task and `mise run <task> --help` its flags.

| Task | Does |
| --- | --- |
| `check` | `lint`, then `test`: what CI runs, with `--all` |
| `lint`, `format` | hk's check and fix hooks; changed files by default, `--staged`, `--all`, `--step <name>`, `--verbose` |
| `test` | `bun test --pass-with-no-tests`, unless the repository says otherwise |
| `install`, `setup` | `bun ci`, then every `setup:*` step: tools, hk's Git hooks, vendored sources |
| `commit`, `commit:lint`, `commit:rules` | compose a commit with cz-git; lint a message file; print the rules a message must meet |
| `skills` | link the packages' agent skills into `.agents/` and `.claude/` |
| `vendor` | lock the dependencies' source, then restore `vendor/` |
| `release:as` | set the version Release Please proposes next |
| `words:add` | add words to the spell check |
| `act` | run CI locally |

## Selecting files

`lint`, `format` and `check` hand file selection to hk, through
`cgxx-hk`:

| Flag       | Files                                                   |
| ---------- | ------------------------------------------------------- |
| None       | The changed files: staged, unstaged and untracked       |
| `--staged` | The staged files alone                                  |
| `--all`    | Every file git does not ignore, untracked ones included |

`check` passes its flag on to `lint`. A change to a path in
`$CGXX_WIDEN_ON`, the lockfile, `.config` and the root configuration files
by default, selects every file, or with `--staged` the whole index, as it
can change the result for any of them. Every step runs, however many
fail, and `format` leaves its fixes unstaged for review.

## A fresh clone or worktree

Run `mise install`. It installs the tools `config.toml` pins, and its
`postinstall` hook runs `bun ci`, whose `prepare` script runs `skills`,
then `mise run setup`. Until `bun ci` has run, the links in `conf.d/`
point at nothing, so no shared task exists: `mise run install` fails on
a fresh clone, and `mise install` is the answer. A `mise run` that has to
install a newly pinned tool fires the same hook. In CI the hook does
nothing, and the workflow installs the packages itself.

## Replace a task or add one

A task of the repository's own, in `.config/mise/tasks.toml` (or a
`.config/mise/tasks/*.task.toml` it includes), replaces the shipped task
of the same name entirely. Extend the template to keep what you do not
set:

```toml
[test]
extends = "cgxx:test"
run     = "bun run vitest run"
```

Give a repository its own tasks the same way, under its own names. For
how to name, place and write them, consult the skill on designing a
repository's mise tasks, if installed.

A package contributes provisioning by shipping a `setup:<name>` task;
`setup` runs every one. Order one after the tools with
`depends = [ "setup:tools" ]`.

## Precedence

`.config/mise/config.toml` wins over `conf.d/` for `[tools]`, `[env]`
and settings. To pin a tool at another version, or to widen lint on
other paths, set it there:

```toml
[env]
CGXX_WIDEN_ON = "bun.lock .config packages .biome.json"
```

## Releases

Release Please proposes versions from Conventional Commits. To choose the
next version, `mise run release:as 2.0.0` makes an empty commit with a
`Release-As:` footer for the root package. A package of a monorepo gets
only the commits that touch it, so stage a change under it first:
`mise run release:as 2.0.0 packages/x -m "feat(x): ..."`.

A repository without Release Please can extend `cgxx:release:tag`, which
bumps `package.json`, commits, tags and pushes.

## Skills

`skills` runs the skills CLI's sync for `claude-code` and `codex`, or the
agents in `$CGXX_SKILLS_AGENTS`, printing nothing unless it fails or gets
`--verbose`. In CI it fails when `skills-lock.json` is stale: run
`mise run skills` and commit the lock.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
