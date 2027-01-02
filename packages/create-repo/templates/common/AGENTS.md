<!--
   -
   - ~chewygumxx/repo-tmpl.git
   - ::: :/AGENTS.md
   -
   -->

# Repository Agent Instructions

## mise Is the Authority

`.config/mise/` states which development tools this repository has and
which one owns which concern. Consult it before reaching for a tool, run
work through its tasks rather than the tools behind them, and change it,
not a script elsewhere, to change what a task does.

- `mise tasks` lists every task, and `mise run <task> --help` its flags.
- `config.toml` holds what is needed before the packages install, and
  what this repository does differently.
- `conf.d/` links the files the `@chewygumxx` configuration packages ship:
  the standard tasks, the `cgxx:` templates they extend, and the tools
  they pin. The packages come with the collections in `package.json`.
- `tasks.toml` and `tasks/*.task.toml` hold this repository's own tasks. A
  task named as a shipped one replaces it.

| Concern | Task | Done by | Configured by |
| --- | --- | --- | --- |
| Tools, environment | `mise install` | mise | `.config/mise/` |
| Packages, provisioning | `install`, `setup` | Bun, then each package's `setup:*` step | `package.json`, `bun.lock` |
| Lint and format | `lint`, `format` | hk, running hk-config's steps | `.config/hk.pkl` |
| Tests | `test` | the runner the task names | `.config/mise/` |
| What CI runs | `check --all` | `lint` and `test` | `.github/workflows/` |
| Commits | `commit`, `commit:lint` | commitizen and commitlint | `.commitlintrc.mts` |
| Releases | `release:as` | Release Please | `.config/release-please.json` |
| Spelling | `words:add` | CSpell | `.config/cspell.json` |
| Agent skills | `skills` | the skills CLI | `skills-lock.json` |
| Dependency source | `vendor` | chezmoi, from archives, into `vendor/` | `.config/vendor.lock.toml` |
| Worktrees | | worktrunk, running `mise install` in each | `.config/overlay/wt.toml` |

Each tool reads a shared configuration from its `@chewygumxx` package,
which the file named here extends or imports; a setting of this
repository's own goes in that file. ShellCheck, editorconfig-checker and
worktrunk cannot extend one, so `mise run format` writes `.shellcheckrc`,
`.editorconfig-checker.json` and `.config/wt.toml` from the shared file
and this repository's overlay of the same name in `.config/overlay/`:
edit the overlay, never the written file.

`.config/mise/mise.lock` records the version, download and checksum of
every tool `.config/mise/` declares, the packages' included, and mise
installs only what it records. After changing a pin, run `mise lock` and
commit the lock with it. On Dependabot's pull requests, CI's `relock` job
does so itself, as a bump of a configuration package can move the tools
it pins.

## Continuous Granular Commits

Continuously granularly commit as you work. Compose single-line commit
messages whenever appropriate. If the granular commit does indeed warrant
further context, include such within the commit message body.

Commit messages are Conventional Commits, checked by commitlint against
`.commitlintrc.mts`, which lists the scopes this repository allows. Keep
the header within 50 characters and body lines within 72. Release Please
proposes each release from them.

## Hooks and CI

`mise install` installs the Git hooks. The pre-commit hook lints the
staged files; the commit-msg hook runs commitlint.

### Shared verification practice

The `ci-verification` section that `.config/sections.toml` names holds the
paragraph below, and `mise run format` keeps it current: edit around it,
never inside.

<!-- section:ci-verification -->
Let the hooks run and fix reported failures. During development, run the
smallest check that exercises the change. Leave routine full verification
to CI. When a job fails, identify which check failed and reproduce it
where supported.
<!-- /section:ci-verification -->

### Repository checks

Here, every push to `main` and every pull request runs
`mise run check --all`: every lint step over every file, Zsh's included,
and every test; the standard workflow's `lint-format` leaves its lints
to it. Push rather than run it first, watch the run with `gh run watch`,
and fix what it reports in a further commit. Reproduce a test with
`mise run test`, a lint step with `mise run lint --all --step <name>`,
and the workflow with `mise run act`.

## Skills and Sources

The packages ship agent skills, which every install links into
`.agents/skills/` and `.claude/skills/` and `skills-lock.json` records.
Read the skill that covers a task before starting it: committing, the
mise tasks, hk's steps, spelling, vendored sources, creating
repositories. After a package bump changes them, run `mise run skills`
and commit the lock.

`vendor/` holds the source of the tools this repository pins, at the
pinned versions. Read it rather than guessing at a tool's behaviour.

## Licensing

`REUSE.toml` gives every file `(0BSD OR CC0-1.0)` unless an annotation there
says otherwise, and `LICENSES/` holds each licence's text. Anything that is
not this repository's own, such as vendored code, needs an annotation of its
own and its licence's text in `LICENSES/`: the `reuse` step checks that the
texts are there, not who wrote what.

## Repository Metadata

`.repo-metadata.jsonc` holds the GitHub repository's description and
topics. CI applies it on every push to `main`, so edit those
settings there, never in GitHub's web interface: nothing rejects a web
edit, and the next push silently reverts it.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
