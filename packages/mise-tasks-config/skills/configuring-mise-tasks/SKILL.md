---
name: configuring-mise-tasks
description: >-
  Designs a repository's own mise tasks: what is a task and what stays in
  the runtime's manifest, where tasks live, how they are named and
  written, how they hand work to the tools made for it, and how git and
  worktree hooks reach them. Use when adding, renaming, reviewing or
  laying out a repository's tasks, deciding what belongs in package.json
  scripts or the runtime's equivalent, or wiring hooks through mise.
license: (0BSD OR CC0-1.0)
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/mise-tasks-config/skills/configuring-mise-tasks/SKILL.md
   -
   -->

# Configuring mise tasks

Repositories offer the same tasks under the same names, written the
same way, so `mise run check` means one thing everywhere. Here is how a
repository's own tasks are designed: where an action is defined, how a
task is named and written, how it hands work to the tools made for it,
and how hooks reach it. Where a package ships standard tasks ready-made,
consult the skill for using that package's tasks, if installed, for
which exist and how to replace one.

## mise as the switchboard

mise is a repository's switchboard: it pins the tools, sets the
environment, and names the tasks a developer or agent runs. A task does
none of the work itself. It hands it to the tool made for it, and adds no
logic the tool already has:

| Work                                         | Tool                      |
| -------------------------------------------- | ------------------------- |
| Linting, formatting, file selection, caching | [hk](https://hk.jdx.dev)  |
| Git worktrees                                | worktrunk                 |
| Workspaces and agent delegation              | herdr                     |
| Agent skill sync                             | `@vercel-labs/skills-cli` |
| CI, locally                                  | act                       |

So a task never selects files, stashes edits or caches results for a tool
that does so itself: `lint` is `hk check`, not a list of linters, and it
passes `--staged` or `--all` on rather than naming a file. No task
declares `sources`: skipping unchanged work is the tool's, keyed in the
tool's own configuration.

## mise or the runtime

`mise` is the primary interface for development. It cannot be relied on
wherever the project runs beyond the developer's own machine or CI, such as
an end user's install. The project's runtime tool (Bun, uv, cargo and the like)
is what is there everywhere.

- An action that must run without mise is defined in the runtime's
  layer: a script in `scripts/`, or an entry in the runtime's manifest.
- A lifecycle script the package manager runs, such as `prepare` on
  `bun install`, must succeed where mise is absent. It reaches mise only
  behind a guard, for work the install itself does not need, as
  `! command -v mise > /dev/null || mise run --quiet skills` does.
- Every other action is a mise task alone.
- Each action has one definition. The other layer may wrap it; nothing
  wraps in both directions, as a task reaching a script that runs
  `mise run` back is a loop.

The manifest's scripts (`package.json`'s, for Bun) hold only:

1. Lifecycle scripts, such as `prepare`;
2. Runtime entry points, such as `dev` or `start`;
3. Names something outside the repository calls, such as a shared CI
   workflow's `bun run check`. Where that caller has mise, the entry is
   `"check": "mise run check --all"`, as CI checks every file.

Remove any other entry, and change its mentions from `bun run <name>` to
`mise run <name>`.

## Where tasks live

- `.config/mise/config.toml` includes the tasks with:

  ```toml
  [task_config]
  includes = [".config/mise/tasks/*.task.toml"]
  ```

  The include path is relative to the repository root. mise 2026.11.6
  takes a glob there.

- `.config/mise/tasks/` holds every task, as TOML, one file per task
  family, so a task is found by the first part of its name:

  | File                  | Tasks                                       |
  | --------------------- | ------------------------------------------- |
  | `standard.task.toml`  | `install`, `test`, `check`                  |
  | `lint.task.toml`      | `lint` and every `lint:*`                   |
  | `format.task.toml`    | `format` and every `format:*`               |
  | `<runtime>.task.toml` | Those wrapping the runtime                  |
  | `other.task.toml`     | Every other task, such as `commit` or `act` |

  Tasks that map single test files, `test:<subject>`, are the exception:
  they live beside the tests, in `tests/tasks.toml` and a test
  directory's own `tasks.toml`, which the include's glob lists too, as a
  skill on mapping tests, if installed, sets out.
  The runtime's file is named for it, such as `bun.task.toml`, and holds
  `dev`, `start` and `build` and any task that runs one of its scripts,
  such as `eval`. Each file opens with the house header naming its own
  path. Leave out a file with no tasks.

- A task a package ships and the repository changes keeps the package's
  name, so the repository's definition replaces the shipped one; set only
  what differs.

- A task's `run` is one line, or a short list of one-line commands.
  Anything longer is a script in `scripts/`, which runs without mise. No
  file tasks with `#MISE` comments.
- Every task has a `description`, which `mise tasks` shows. Otherwise a
  task file carries labels, and at most a one-line why where a setting is
  not obvious. Longer reasoning goes in the directory's guidance file.
- Tools mise pins run by name. Tools the runtime installs run through it,
  as `mise run` puts no `node_modules/.bin` on `PATH`: `bun run <cli>` for
  Bun, with `[run] bun = true` in `bunfig.toml`, so a CLI whose shebang
  names `node` runs on Bun. `bun run` never installs, and a
  `package.json` script of the CLI's name runs in its place, so name no
  script after a CLI. Not `bunx`, which runs such a CLI on Node without
  `--bun`, and without `--no-install` fetches the package named for the
  CLI, which need not be the one locked.

## The standard set

| Task      | Alias | Runs                                  | Writes |
| --------- | ----- | ------------------------------------- | ------ |
| `install` | `i`   | The locked dependency install         | yes    |
| `lint`    | `l`   | Every linter and format check         | no     |
| `format`  | `f`   | Every formatter                       | yes    |
| `test`    | `t`   | The tests                             | no     |
| `check`   | `c`   | Everything CI runs: `lint` and `test` | no     |

Where they apply, `dev`, `start` and `build` too, wrapping the runtime's
own entry points, and `act`, which runs CI locally.

- Linters and formatters are the lint tool's steps, not tasks: `lint`
  and `format` run every step, and `-S <step>` one, as
  `mise run lint -S tombi`.
- Any other sub-task is named for its parent and its kind, such as
  `commit:lint`.
- `test:<subject>` tasks, each running one test file to record what it
  covers for `mise tasks` and `mise mcp`, are not sub-tasks: `test` never
  depends on a `test:<subject>`, as it runs every test itself and would
  then run each twice.
- A format check is a lint: a step that checks formatting does so under
  `lint`, so `format` only ever writes.
- The five parents take the one-letter aliases above.
- `lint`, `test` and `check` never write files; CI and the pre-commit
  hook rely on that.
- `commit:lint` takes the commit message file as an argument, so `lint`
  does not depend on it; only the `commit-msg` hook runs it.
- A task outside the set takes a name that cannot be mistaken for one in
  it, such as `commit` or `skills`.

## Hooks

A git hook is one step, calling a task, whichever manager runs it:

- `pre-commit`: lint the staged files, as `mise run lint --staged`
- `commit-msg`: `mise run commit:lint <file>`, with the message file the
  manager passes

The step names no files: the task picks its own. Pin the hook manager
among mise's tools, and install its hooks from mise's configuration, so
`mise install` sets them up. Consult the lint tool's skill, if
installed, for its hook file.

Until a package that ships task templates or lint steps is installed,
no task that extends one loads, and the hook manager cannot read its
steps. So `mise install` installs the packages before the hooks. CI
installs the packages itself, from a lockfile a release may yet refresh,
and needs no hooks:

```toml
[[hooks.postinstall]]
run = 'test -n "${CI-}" || { bun ci && hk install --mise; }'
```

Worktree tools' hooks, such as worktrunk's in `.config/wt.toml`, call
`mise run <task>` likewise. A hook needs only the `mise` binary on `PATH`,
as `mise run` puts the pinned tools there itself; hk's, installed with
`--mise`, run `mise x -- hk`. Where even that is missing, as in a git
GUI, the hook manager's per-user startup file adds it, or the GUI is
started from a shell with mise on `PATH`.

As `check` runs the tests, the pre-commit hook runs them with git's own
variables set, such as `GIT_INDEX_FILE`. A test that runs git in a
scratch repository drops every `GIT_*` variable from its environment, or
it writes to the real repository's index and branch.

## Trust

Includes and templates make mise refuse the configuration until it is
trusted. `mise run` and `mise install` trust the active configuration
themselves, so a new checkout needs nothing by hand. Never run
`mise trust` on the user's behalf.

A test that replaces `HOME` hides the user's trust from a mise shim on
`PATH`, which refuses any untrusted config above it, such as the main
checkout's above a worktree nested within it. Run what a test spawns
from its temporary directory, outside every checkout, where a mise shim
finds no config to refuse.

## Remote tasks

`act`, and any CI task that depends on a remote script, are the one
exception to TOML-only tasks. Read [Remote tasks](./references/remote-tasks.md)
before adding one.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
