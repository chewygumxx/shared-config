<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/hk-config/README.md
   -
   -->

# @chewygumxx/hk-config

The [hk](https://hk.jdx.dev) steps every chewygumxx repository lints and
formats with, in one Pkl file. hk selects the files each step runs on
(changed, staged, or every file git does not ignore), stashes unstaged edits
in hooks, and skips a step whose files and configuration have not changed
since it last passed.

The shared steps extend [hk's built-ins](https://hk.jdx.dev/builtins) where
available and apply the repository's tool options and cache inputs.

| Step                | Checks                                     | Fixes |
| ------------------- | ------------------------------------------ | ----- |
| `biome`             | Biome's languages, formatting included     | yes   |
| `cspell`            | Spelling                                   |       |
| `editorconfig`      | `.editorconfig`                            |       |
| `emdash`            | No em dash (U+2014)                        |       |
| `jactionlint`       | Workflows, actions and Dependabot's config | yes   |
| `markdownlint`      | Markdown, with the markdownlint rules      | yes   |
| `prettier`          | YAML formatting                            | yes   |
| `remark`            | Markdown, with the remark preset           |       |
| `secretlint`        | Secrets                                    |       |
| `shellcheck`        | Shell scripts                              |       |
| `shfmt`             | Shell formatting                           | yes   |
| `tombi`             | TOML, formatting included                  | yes   |
| `tombi_config`      | tombi's own config excludes lock sidecars  |       |
| `yamllint`          | YAML                                       |       |
| `zsh`               | Zsh scripts, formatting included, by shuck | yes   |
| `compose`           | Files compose-config writes are current    | yes   |
| `headers`           | Each file's repository and path header     | yes   |
| `knip`              | Unused files and dependencies              |       |
| `packages`          | publint, and attw for typed packages       |       |
| `reuse`             | REUSE compliance, by `reuse lint`          |       |
| `sort_package_json` | `package.json` key order                   | yes   |
| `tsc`               | Types                                      |       |
| `vendor`            | The vendor lock is current                 |       |

The last eight check the whole project on every run. The rest take the
selected files. `lint` maps every step and `format` every step that fixes.
`packages` skips a private package, `vendor` passes without
the vendor lock, `reuse` without `REUSE.toml`, and `compose` without
[`@chewygumxx/compose-config`](./../compose-config).

`reuse` checks that every file has a copyright holder and a licence,
whether in its own header or from `REUSE.toml`, and that `LICENSES/` holds
the text of each licence used. A repository opts in by adding
`REUSE.toml`; `tools.toml` pins [reuse](https://reuse.software) through uv,
as it does yamllint. reuse reads every file git does not ignore, so the step
runs alone, with no other step writing files beside it. Ignore what other
processes write into the tree, such as `*.tgz` for npm's tarballs, since
the step cannot wait for them.

`markdownlint` runs markdownlint-cli2 with the base options of
[`@chewygumxx/markdownlint-cli2-config`](./../markdownlint-cli2-config),
beneath the repository's own `.markdownlint-cli2.jsonc`, so the rules that
package ships apply without the repository naming them. The step needs that
package installed, as the validation collection does.

`tombi` runs offline, so schemas come only from tombi's cache. A file
SchemaStore's catalog names a schema for, which the cache lacks, draws a
warning of the environment rather than of the file; `--error-on-warnings`
would fail on it, so the step fails on the diagnostics tombi writes for
the files alone, and then shows its report. It never hands tombi the
`pyproject.toml` and `uv.lock` sidecars
`mise lock` writes for each pipx tool, under `.config/mise/locks/` or
`.mise/locks/` beside the lock, since the lock records their digests.
tombi run outside hk, by an editor or the shared CI's `lint-toml`, reads
them unless the repository's configuration excludes them. A repository's
own `.tombi.toml`, `tombi.toml`, `.config/tombi.toml` or `[tool.tombi]`
replaces [`@chewygumxx/tombi-config`](./../tombi-config), and `extends`
brings none of its `[files]`, so `tombi_config` runs `cgxx-lint-tombi`,
which fails a configuration whose `[files] exclude` leaves a sidecar to
tombi: one under either directory at the root, or any Git tracks in a
nested root. It names the patterns to add, `**/.config/mise/locks/**` and
`**/.mise/locks/**`, and on GitHub Actions annotates the file.

`emdash` runs `cgxx-lint-emdash`, which prints each em dash as
`file:line:text` and, on GitHub Actions, also annotates it. The shared lint
actions of [chewygumxx/.github](https://github.com/chewygumxx/.github) run
it too, for repositories without this package.

`zsh` runs `cgxx-lint-zsh`, which checks the Zsh scripts the same way as
the zsh job of chewygumxx/.github's shared CI, so
`mise run lint --all --step zsh` reproduces that job's verdict locally:

- **Which files.** It takes every file and picks out the Zsh scripts by
  extension, startup-file name, shebang or modeline, as the shared CI does.
  hk's file types read no modeline, so a step relying on them would miss an
  extensionless completion.
- **Which dialect.** It parses each script as Zsh whatever a `.shuck.toml`
  maps, so a configuration written for formatting alone cannot make shuck
  read a completion as sh and rewrite `$+functions[x]` into arithmetic. It
  gives shuck no other shell script: those stay with `shellcheck` and
  `shfmt`.
- **What it checks.** It runs `shuck check` and then `shuck format --diff`,
  failing on either, and changes nothing; the `fix` hook formats instead.
- **What it will not write.** shuck's formatter, at 0.2.3 and 0.2.7, can
  change what a script means: it has rewritten `>>|` to `>>`, doubled the
  pipe of a pipeline continued over backslashed lines, moved the brace of a
  quoted pattern such as `${PS1//"\${x}"/}`, and mangled a quoted default
  such as `"${*:-"..."}"`. The fix formats each script alone, and keeps the
  result only when zsh parses it and prints it back as before, but for
  whitespace outside quotes, `${…}` and `$'…'`. It leaves the script as it
  was, names it and fails when the layout differs otherwise, when shuck
  fails, when zsh cannot read the script, or when zsh is missing; the
  check, without `--fix`, still shows shuck's diff. This catches each
  mislaid construct above, but proves no equivalence: the comparison can
  miss changes to argument boundaries, such as `print -- a b` becoming
  `print -- ab`, to literal here-document text, or to whitespace inside
  arithmetic, such as `a - -1` becoming `a--1`. Review the diff after
  formatting.
  shuck also deepens the indentation of a line continued inside a command
  substitution nested in an expansion on every pass, so its check never
  settles; hold such a substitution in a variable first.

A repository mapping a `zsh` step of its own into the check hook should
also replace or remove the shared one in the fix hook, which otherwise
formats every Zsh script it finds with shuck.

shuck comes from `tools.toml`, which the shared CI's lint actions also
install it from, so the step and the CI's zsh job share one version. With
`check-lints: true`, chewygumxx/.github leaves the zsh job to the
repository's `check` from v1.3.0, once its lockfile resolves this package
at 0.9.0 or later; with an earlier version, or without `check-lints`, the
job still runs, and a repository without this package keeps it unchanged.

`hooks` holds the hooks a repository's `hk.pkl` takes whole: `check` and
`fix`, which `mise run lint` and `mise run format` run; `pre-commit`, which
lints the staged files, skipping the whole-project steps, which CI runs with
the tests; and `commit-msg`, which runs commitlint.

## Usage

The validation collection, `@chewygumxx/validate-config`, brings this
package and the npm CLIs its steps run, which are its optional peer
dependencies, run with `bun run`. `tools.toml` pins hk and the linters that
are not npm packages; link it into `.config/mise/conf.d/`:

```sh
bun add --dev --exact @chewygumxx/hk-config
ln -s ../../../node_modules/@chewygumxx/hk-config/tools.toml .config/mise/conf.d/40-cgxx-hk.toml
```

Import the steps into `.config/hk.pkl`, amending the hk configuration at the
version they are written for, and take the hooks:

```pkl
amends "package://github.com/jdx/hk/releases/download/v2.14.0/hk@2.14.0#/Config.pkl"

import "../node_modules/@chewygumxx/hk-config/steps.pkl" as shared

local cgxx = (shared) {}

hooks = cgxx.hooks
```

Steps read their configuration from the other `@chewygumxx` packages in
`node_modules`, and from `.config/prettierrc.json` and
`.config/remarkrc.json`. A repository's own `.github/jactionlint.yaml` or
`.yamllint.yaml` extends the shared file. ShellCheck and editorconfig-checker
read `.shellcheckrc` and `.editorconfig-checker.json`, which
[`@chewygumxx/compose-config`](./../compose-config) writes from the shared files
and the repository's overlays; without them, the steps name the shared files.
jactionlint gives ShellCheck the same rc file for `run:` scripts.

`hk.pkl` can load the shared steps only once the packages are installed, so
hk's hooks are installed after `bun ci`: the `setup` task of the
[mise setup](./../mise-tasks-config#usage) runs `hk install --mise`.

The shared mise tasks run hk quietly by default. Warnings and failure
diagnostics remain visible. Use `mise run lint --verbose` or
`mise run format --verbose` for hk debug output. For a direct invocation,
use `hk check --quiet` or `hk fix --quiet`.

## Extending

Amend a hook's mapping to change a step or add one of your own:

```pkl
hooks = (cgxx.hooks) {
    ["check"] {
        steps = (cgxx.lint) {
            ["packages"] { check = "bun run cgxx-lint-packages packages/*/" }
            ["mine"] { check = "./scripts/check-mine" }
        }
    }
}
```

Or pick steps one by one rather than all of them:

```pkl
["check"] {
    steps {
        ["biome"] = cgxx.biome
        ["tombi"] = cgxx.tombi
    }
}
```

When overriding a command that inherits a `bun run` prefix, write the
command starting with the CLI name, or set `prefix = null` to supply the
whole invocation yourself. Use a string prefix for shell commands and an
argv list for structured commands.

A step's cache keys on its files, its configuration, `bun.lock` and
`.config/mise/config.toml`. Amend the module to add inputs for every step,
or steps for the pre-commit hook to skip; hk's Pkl cannot amend the
module's own lists through `super`:

```pkl
local cgxx = (shared) {
    extraInputs = List("vendor-config/**")
    extraPreCommitSkip = List("slow")
}
```

hk's version appears in `tools.toml`, in `steps.pkl`'s imports and in every
`hk.pkl`, and all three must agree. This package's `vendorSources` list
declares hk's source, for [`@chewygumxx/vendor-source`](./../vendor-source),
and the `extending-hk-config` skill, under `skills/`, explains all of this to
an agent.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
