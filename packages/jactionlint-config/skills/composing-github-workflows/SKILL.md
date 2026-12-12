---
name: composing-github-workflows
description: >-
  Writes and changes the GitHub Actions workflows of chewygumxx
  repositories: calling the reusable workflows and composite actions of
  chewygumxx/.github at v1, adding a job after `standard`, writing `run:`
  scripts that pass jactionlint and the house ShellCheck checks, and
  configuring jactionlint. Use when editing .github/workflows or an
  action.yml, adding or changing CI, when the jactionlint step or CI's
  lint fails on a workflow, or when a workflow behaves differently on
  GitHub than expected.
license: GPL-3.0-only
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/jactionlint-config/skills/composing-github-workflows/SKILL.md
   -
   -->

# Composing GitHub workflows

A chewygumxx repository composes its CI from
[chewygumxx/.github](https://github.com/chewygumxx/.github), whose README
is the reference for every input and output: read it before calling a
workflow or action, rather than guessing at its interface. Its own
workflows are the worked examples. jactionlint checks every workflow,
composite action and `.github/dependabot.yml`, locally through hk-config's
`jactionlint` step and in CI.

When a tool's behaviour is in doubt, read its source in `vendor/` at the
pinned version: `vendor/jactionlint` (the linter and its rules),
`vendor/mise-action` and `vendor/checkout`. Run `mise run vendir` if they
are missing.

## The default: one `standard` job

A repository made by `bun create @chewygumxx/repo` has one job. Keep it
that way: `standard` runs commitlint, the header sync, the repository's
own `check` against the commit the header sync pushed, and the metadata
sync.

```yaml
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
            metadata-sync: ${{ vars.METADATA_APP_CLIENT_ID != '' }}
            metadata-client-id: ${{ vars.METADATA_APP_CLIENT_ID }}
        secrets:
            metadata-private-key: ${{ secrets.METADATA_APP_PRIVATE_KEY }}
```

- **`check: true` only with a `check` script.** It runs `bun run check`
  (or `npm run check`) through `lint.yaml`. A repository without
  `package.json`, such as a dotfiles or editor configuration repository,
  leaves it off and relies on `lint-format`.
- **`lint-format` stands aside for a managed repository.** When the
  lockfile resolves `@chewygumxx/hk-config`, its `check` runs every
  linter `lint-format` would, so only the zsh lint runs there. Do not
  switch kinds off by hand to avoid duplicate work; that is automatic.
- **The caller owns triggers, `permissions` and `concurrency`.** Grant
  the union of what the called jobs need; each narrows its own. Keep
  `cancel-in-progress: false`: a newer run must not interrupt the header
  sync part-way through its commit.
- **Secrets are passed by name,** never `secrets: inherit`.

## Adding a job

A job of the repository's own follows `standard` and checks out the
commit the header sync pushed, or it tests stale headers:

```yaml
    deploy:
        needs: standard
        if: ${{ !cancelled() && github.ref_name == 'main' }}
        runs-on: ubuntu-latest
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
```

- Run work through the repository's mise tasks, as locally; install the
  toolchain with `jdx/mise-action`, then the packages with
  `mise exec -- bun ci`.
- Give every job `permissions`, the least it needs, and every checkout
  `persist-credentials: false` unless a later step pushes.
- Reference actions by major tag (`@v7`), and chewygumxx/.github by
  `@v1`; Dependabot's `github-actions` updates move the majors.

## Writing `run:` scripts

jactionlint runs ShellCheck on each `run:` script with the repository's
`.shellcheckrc`, the house checks of shellcheck-config. The findings it
raises most, and their fixes:

| Finding | Fix |
| --- | --- |
| SC2292, `[ ]` in bash | `[[ ]]`, as `shell: bash` is the runners' default |
| SC2312, a masked status | assign `$(...)` to a variable first, then use it |
| SC2249, no default case | add `*)`, failing on what cannot happen |
| SC2154, a variable unassigned | it comes from `env:`; declare it there |

- **Never expand `${{ }}` inside a script.** Pass each value through
  `env:` and quote it: an expression is pasted into the script before
  the shell sees it, so a branch name or title can inject commands.
- Write outputs with `echo "name=value" >> "$GITHUB_OUTPUT"`; group
  several in `{ ...; } >> "$GITHUB_OUTPUT"`.
- A step in a composite action needs `shell: bash`; refer to the
  action's own files through `$GITHUB_ACTION_PATH`.
- Move a script past a dozen lines into a file the step runs, where the
  shell lint checks it as a script.

## Checking

`mise run lint --all --step jactionlint` checks the workflows as CI will, and
`mise run format --step jactionlint` applies its fixes. `mise run act`
runs the repository's CI locally in Docker; the header and metadata
syncs skip themselves there, as act cannot push.

jactionlint-config sets the `correctness` profile. A repository needing
more, such as self-hosted runner labels or a rule of the default
profile, keeps a `.github/jactionlint.yaml` that extends it:

```yaml
extends:
    - ../node_modules/@chewygumxx/jactionlint-config/config.yaml
rules:
    missing-timeout: error
```

## Gotchas

- A reusable workflow called from another repository runs in the
  caller's context: `github.*` is the caller's event, and a `uses: ./...`
  path is the caller's checkout, so chewygumxx/.github's own workflows
  reference its actions at `@v1`.
- A job-level `if:` cannot read `env`; test `github.*`, `inputs.*`,
  `needs.*` or `vars.*`.
- `cond && 0 || 1` gives 1 when it means 0, as 0 is falsy: write it the
  other way round, `cond && 1 || 0` with the condition negated.
- A push made with `GITHUB_TOKEN`, such as the header sync's commit,
  starts no further workflow run.
- A job skipped by its `if:` passes a required status check; a job
  whose `needs` failed is skipped too, unless its `if:` starts with
  `!cancelled()`.
- GitHub's runner fails to unpack an action from a repository holding a
  symlink whose target is missing, such as one into `node_modules`.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
