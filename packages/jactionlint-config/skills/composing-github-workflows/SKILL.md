---
name: composing-github-workflows
description: >-
  Writes, changes and fixes the GitHub Actions workflows and composite
  actions of chewygumxx repositories: setting up CI on chewygumxx/.github's
  reusable `standard` workflow at v1, adding a job such as a deploy after
  it, writing `run:` scripts that pass jactionlint and the house
  ShellCheck checks, and configuring jactionlint. Use when creating or
  editing anything under .github/workflows, an action.yml or
  .github/dependabot.yml, when CI or `mise run lint` reports a jactionlint
  or ShellCheck (SC) finding in a workflow, or when a workflow behaves
  differently on GitHub than expected; not for a test or build that merely
  fails in CI.
license: (0BSD OR CC0-1.0)
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/jactionlint-config/skills/composing-github-workflows/SKILL.md
   -
   -->

# Composing GitHub workflows

A chewygumxx repository composes its CI from the reusable workflows and
composite actions of [chewygumxx/.github](https://github.com/chewygumxx/.github),
pinned at `v1`, and jactionlint checks every workflow, composite action
and Dependabot configuration. Work in this order:

1. **Look before writing.** Read the repository's own `.github/workflows/`
   and `.config/mise/`: what runs, and which tasks exist. Never guess at a
   shared workflow's interface: [Shared workflows](./references/shared-workflows.md)
   says which to use and where its exact inputs and outputs are.
2. **Compose, don't rebuild.** Use `standard` for the checks, a shared
   workflow at `jobs.<id>.uses` or a shared action at `steps[].uses` for
   a part of them, and a job of the repository's own only for what is its
   own, such as a deploy.
3. **Gate deliberately** on what a failure of the jobs it needs means
   (below), and on the events and branch that may run it.
4. **Write scripts safely:** values through `env:`, never `${{ }}` in a
   `run:` script, and the house ShellCheck checks satisfied.
5. **Check, fix, check again**, then read the called workflow's
   declaration for every `with:` key, which no offline lint verifies.

## The default: one `standard` job

A repository made by `bun create @chewygumxx/repo` has this
`.github/workflows/ci.yaml`. Keep its CI one `standard` job:

```yaml
name: CI

on:
    push:
        branches:
            - main
    pull_request:
    workflow_dispatch: {}

permissions:
    contents: write
    pull-requests: read

concurrency:
    group: ${{ github.workflow }}-${{ github.ref }}
    cancel-in-progress: false

jobs:
    standard:
        uses: chewygumxx/.github/.github/workflows/standard.yaml@v1
        with:
            check: true
            check-lints: true
            metadata-sync: ${{ vars.METADATA_APP_CLIENT_ID != '' }}
            metadata-client-id: ${{ vars.METADATA_APP_CLIENT_ID }}
        secrets:
            metadata-private-key: ${{ secrets.METADATA_APP_PRIVATE_KEY }}
```

`standard` runs commitlint and the metadata sync on their own, and the
header sync, after which `lint-format` and, with `check: true`, the
repository's `check` package script run against the commit it pushed.
`lint-format` checks every file on every event, as its linters move with
`v1`.

- **`check: true` needs a `check` script and exactly one lockfile,**
  `bun.lock` or `package-lock.json`, from which `lint.yaml` installs with
  `bun install --frozen-lockfile` or `npm ci`. commitlint needs the same
  lockfile and the repository's commitlint configuration. A repository
  with no `package.json`, such as a dotfiles repository, sets
  `check: false` and `commitlint: false`, and is linted by `lint-format`.
- **`check-lints: true` hands the lints to `check`.** It tells
  `lint-format` that the `check` script runs `@chewygumxx/hk-config`'s
  lint steps, as `mise run check` does, so none runs there, zsh's
  included once the lockfile resolves hk-config 0.9.0 or later; before
  that, the zsh lint still runs, with a notice to bump hk-config.
  Set it only when that holds, all the steps and not a subset, and
  something runs `check`: `check: true`, or a job of the repository's
  own, such as one varying its script for releases. Without it, every
  lint runs in both.
- **The caller owns triggers, `permissions` and `concurrency`.** Grant
  the union of what the called jobs need, as above; each narrows its own.
  Keep `cancel-in-progress: false`: a newer run must not interrupt the
  header sync part-way through its commit.
- **Pass secrets by name,** never `secrets: inherit`, so a called
  workflow receives only what it is given.
- **A pull request from a fork** has a read-only token and no secrets:
  the header sync cannot push, and later jobs check out its commit as it
  is.

## Adding a job

A job of the repository's own follows `standard` and checks out the
commit the header sync pushed. When it pushed nothing, `sha` is empty and
the checkout takes the triggering commit, which is then the right one:

```yaml
    deploy:
        needs: standard
        if: github.event_name == 'push' && github.ref == 'refs/heads/main'
        runs-on: ubuntu-latest
        timeout-minutes: 15
        permissions:
            contents: read
        steps:
            - uses: actions/checkout@v7
              with:
                  ref: ${{ needs.standard.outputs.sha }}
                  persist-credentials: false
            - uses: jdx/mise-action@v5
            - run: mise exec -- bun ci
            - run: mise run deploy
              env:
                  CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
```

- **Decide what a failed `standard` means for the job.** With no status
  function in its `if:`, as above, the job runs only when every job it
  needs succeeded: right for a deploy or a publish. `!cancelled()` or
  `always()` also run it after a failure, for a job that reports on the
  others; `standard` uses `!cancelled()` so that its lints run even when
  the header sync could not push.
- **Name the events and the ref.** `github.ref == 'refs/heads/main'`
  matches the branch alone; `github.ref_name == 'main'` also matches a tag
  named `main`. A pull request's run must never deploy.
- **Run work through the repository's mise tasks,** as locally: install
  the toolchain with `jdx/mise-action`, then the packages with
  `mise exec -- bun ci`, or `npm ci` for a `package-lock.json`. To run
  a package script and nothing more, call `lint.yaml` with `script:`
  instead, which picks the package manager itself.
- **Give every job `permissions`**, the least it needs: a job's own map
  replaces the workflow's whole. Give every checkout
  `persist-credentials: false` unless a later step pushes.
- **Reference actions by major tag** (`@v7`), and chewygumxx/.github by
  `@v1`; enable Dependabot's `github-actions` ecosystem to move them.

## Writing `run:` scripts

Pass every value a script needs through `env:` and quote its expansion:
an expression is pasted into the script before the shell sees it, so a
branch name or pull request title can inject commands.

```yaml
            - name: Build Preview
              id: preview
              shell: bash
              env:
                  BRANCH: ${{ github.head_ref }}
              run: |
                  slug=${BRANCH//\//-}
                  echo "url=https://${slug:0:30}.preview.example" >> "$GITHUB_OUTPUT"
```

- **Name `shell: bash`** when a script relies on bash or on a pipeline's
  failure: the default on Linux runs `bash -e`, without `pipefail`, while
  an explicit `shell: bash` runs `bash --noprofile --norc -eo pipefail`.
  A composite action's `run:` step must name its shell, and refers to the
  action's own files through `"$GITHUB_ACTION_PATH"`.
- **Outputs:** `echo "name=value" >> "$GITHUB_OUTPUT"` in a step with an
  `id`, then `steps.<id>.outputs.name`; a job exports it under
  `outputs:` for `needs.<job>.outputs.name`. Outputs are strings: compare
  `== 'true'`.

jactionlint checks each `run:` script with ShellCheck. The repository's
`mise run lint` and the shared CI give it the repository's `.shellcheckrc`,
which compose-config writes from shellcheck-config's house checks, or
that file itself. The house checks a plain ShellCheck lacks, and their
fixes:

| Finding | Fix |
| --- | --- |
| SC2292, `[ ]` in bash | `[[ ]]`; in a `shell: sh` step, keep `[ ]` |
| SC2312, a masked status | assign `x=$(...)` on its own line, then use `"$x"`; `local x=$(...)` still masks it |
| SC2249, no default case | add `*)` stating the intended fallback: an error, or `;;` doing nothing on purpose |

SC2154, a variable referenced but not assigned, is not reported in
workflows, as jactionlint leaves `env:` to supply it: check the spelling
of every variable a script reads against its `env:` yourself. A script
long or reused enough to be worth reading on its own belongs in a file the
step runs, where the repository's shell lint checks it; confirm it does.

## Checking

```sh
mise run lint --all --step jactionlint     # what CI checks, every file
mise run format --all --step jactionlint   # its safe fixes; review them
```

Then lint again: the fixes are partial, and `missing-timeout`, for one,
needs a hand. `jactionlint --explain <rule>` explains a finding. In a
repository without the mise tasks, run it directly:

```sh
jactionlint --config-file node_modules/@chewygumxx/jactionlint-config/config.yaml \
    --shellcheck-rcfile .shellcheckrc
```

- **Verify every `with:` and `secrets:` key against the called file.**
  jactionlint runs offline, so a misspelt input of a remote reusable
  workflow passes. Read its `on.workflow_call` at the ref you pin, as
  [Shared workflows](./references/shared-workflows.md) shows.
- **`mise run act`** runs `ci.yaml`, or the workflow `ACT_WORKFLOW`
  names, in Docker as a push of `HEAD` against the working tree: a smoke
  test, not a proof of GitHub's checkout, events or permissions. The
  shared header and metadata syncs skip themselves there, by checking for
  act's actor; a job of your own that writes anywhere does not.

jactionlint-config sets the `correctness` profile. A repository needing
more, such as self-hosted runner labels or a rule of the default profile,
keeps a `.github/jactionlint.yaml` that extends it, which the shared CI
supplies the package for:

```yaml
extends:
    - ../node_modules/@chewygumxx/jactionlint-config/config.yaml
self-hosted-runner:
    labels:
        - linux-arm
rules:
    missing-timeout: error
```

## Gotchas

- A reusable workflow runs in its caller's context: `github.*` is the
  caller's event, and a step's `uses: ./path` names a path in the
  caller's checkout. So chewygumxx/.github's own workflows reference its
  actions at `@v1`. A job's `uses: ./.github/workflows/x.yaml`, by
  contrast, is the calling workflow's own repository and commit.
- A job-level `if:` cannot read `env`, `secrets` or `matrix`; test
  `github.*`, `inputs.*`, `needs.*` or `vars.*`.
- `cond && 0 || 1` gives 1 when it means 0, as 0 is falsy: negate the
  condition and write `cond && 1 || 0`.
- A push made with `GITHUB_TOKEN`, such as the header sync's commit,
  starts no `push` workflow run.
- A job skipped by its `if:` passes a required status check, and so does
  a job skipped because one it needs failed. Gate a required check on the
  outcome you mean.
- A symlink into `node_modules`, or anything else missing from a fresh
  checkout, can break the runner's unpacking of an action from that
  repository: chewygumxx/.github makes such links at run time.

## Sources

`vendor/` holds the source of the tools at their pinned versions, from
this package's `vendorSources` list: `vendor/jactionlint` (its rules, and `docs/`),
`vendor/mise-action`, `vendor/checkout` and `vendor/chewygumxx-github`,
chewygumxx/.github at `v1`. Run `mise run vendor` if they are missing, or
read them on GitHub at the same tag. A moving tag such as `v1` is vendored
at the commit `.config/vendor.lock.toml` records: when the interface matters,
compare it with `git ls-remote https://github.com/chewygumxx/.github v1`, or
read the file on GitHub.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
