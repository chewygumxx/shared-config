---
name: extending-hk-config
description: >-
  Changes how a repository lints, formats and runs its Git hooks through
  hk and the steps of @chewygumxx/hk-config: amending or adding a step in
  .config/hk.pkl, picking steps, adding cache inputs, skipping a step in
  the pre-commit hook, diagnosing a failing or stale step, and bumping hk
  or a linter the steps run. Use when editing .config/hk.pkl, when
  `mise run lint` or the pre-commit hook fails or skips something
  unexpectedly, or when upgrading hk, Biome or another linter.
license: (0BSD OR CC0-1.0)
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/hk-config/skills/extending-hk-config/SKILL.md
   -
   -->

# Extending hk-config

`.config/hk.pkl` amends hk's `Config.pkl` and imports the shared steps
from `node_modules/@chewygumxx/hk-config/steps.pkl`. The module exports
each step by name, `lint` (every step), `format` (the steps that fix) and
`hooks`, which a repository usually takes whole:

```pkl
amends "package://github.com/jdx/hk/releases/download/v2.14.0/hk@2.14.0#/Config.pkl"

import "../node_modules/@chewygumxx/hk-config/steps.pkl" as shared

local cgxx = (shared) {}

hooks = cgxx.hooks
```

`mise run lint` runs the `check` hook and `mise run format` the `fix`
hook, through `cgxx-hk`, which picks the files. The pre-commit hook lints
the staged files and skips the steps that check the whole project
(`compose`, `headers`, `knip`, `packages`, `reuse`, `sort_package_json`,
`tsc`, `vendor`): CI runs those, with the tests, as `mise run check --all`.
The commit-msg hook runs commitlint.

## Change a step or add one

Amend the hook's mapping. Never spread a mapping and redefine one of its
keys: Pkl rejects it.

```pkl
hooks = (cgxx.hooks) {
    ["check"] {
        steps = (cgxx.lint) {
            ["biome"] { exclude = List("generated/**") }
            ["mine"] = new Step {
                check = "./scripts/check-mine"
                cache = true
                cache_inputs = List("scripts/**", "bun.lock")
            }
        }
    }
}
```

A step that also fixes belongs in `["fix"]`'s `steps = (cgxx.format)`
too; without it `mise run format` leaves the step out.

When overriding a command that inherits the `bun run` prefix, start it
with the CLI's name, or set `prefix = null` and write the whole command.

To change what a linter enforces, change its configuration rather than
amending the step. jactionlint and yamllint take the repository's own
`.github/jactionlint.yaml` or `.yamllint.yaml`, which `extends` the
shared file. ShellCheck and editorconfig-checker cannot extend one, so
`.shellcheckrc` and `.editorconfig-checker.json` are written from the
shared file and the repository's own additions: never edit them, but
consult the skill on overlaying shared configurations, if installed.

The `markdownlint` step passes markdownlint-cli2 the base options of
`@chewygumxx/markdownlint-cli2-config` with `--config`, beneath the
repository's own `.markdownlint-cli2.jsonc`. They load the custom rules
that package ships, such as `relative-link-prefix`, so never list those
in `customRules`; turn one off with `"relative-link-prefix": false`
beside `extends` in the repository's `config`.

## Amend the module, not `super`

hk evaluates Pkl itself, and `super` on the module's hidden properties
fails with `cannot add Object ... and List`. Set the `extra` properties
instead:

```pkl
local cgxx = (shared) {
    // Cache inputs for every step, beyond bun.lock and the mise config.
    extraInputs = List("vendor-config/**")
    // Steps of this repository's own for the pre-commit hook to skip.
    extraPreCommitSkip = List("slow")
}
```

## When a step misbehaves

- Run it alone: `mise run lint --step <name> --all --verbose`. hk writes
  each command's output to `.git/hk/output.log`.
- A step "passed before, unchanged" is cached. Its inputs are its files,
  its configuration, `bun.lock` and `.config/mise/config.toml`; hk ignores
  gitignored files, so configuration in `node_modules` counts only
  through `bun.lock`. Add what else it reads to `cache_inputs`.
- A change to a path in `$CGXX_WIDEN_ON` (the lockfile, `.config` and the
  root configuration files) widens lint and format to every file.
- `packages` skips a private package; a published one must pass publint,
  and attw when it has `index.d.ts`.
- `zsh` passing while the shared CI's zsh job fails, or the reverse, means
  the two disagree on a file's selection, dialect or shuck version. The
  step takes the same files as the job, parses them as Zsh and runs
  `shuck format --diff` as well as `shuck check`. Compare `shuck --version`
  with the pin in chewygumxx/.github's `actions/mise.toml`. A file indented
  with spaces that shuck wants tabbed needs a `.shuck.toml` with `[format]`
  settings, as shuck reads no `.editorconfig`.
- `zsh` fix naming a script "shuck's layout would change what it means"
  left it alone: rewrite the construct the README lists, rather than
  apply `shuck format` by hand. A check that fails again after every fix
  is a continued line inside a nested substitution; hold it in a variable.

## Bump hk or a linter

hk's version appears three times, and all must agree: the pin in
hk-config's `tools.toml`, the `Config.pkl` URLs in `steps.pkl`, and the
`amends` URL of every `hk.pkl`. Bump them together.

The npm CLIs the steps run are optional peer dependencies of hk-config,
and the validation collection pins them. After bumping one, check its
version still satisfies hk-config's peer range, and change the step if
the CLI's flags changed. Biome's version also names the schema in
`@chewygumxx/biome-config`.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
