<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/jactionlint-config/skills/composing-github-workflows/references/shared-workflows.md
   -
   -->

# Shared workflows and actions

Read this before calling a workflow or action of chewygumxx/.github other
than `standard` as the default `ci.yaml` calls it, or when you need one of
their outputs. It says which to use; the declaration at the pinned ref is
the interface.

## Reading the exact interface

Every input, its type and default, and every output, is declared in the
file itself: `on.workflow_call` of a workflow, `inputs:` and `outputs:` of
an `action.yml`. Read it at the ref you pin, from the vendored copy or
from GitHub:

```sh
sed -n '/^on:/,/^permissions:/p' vendor/chewygumxx-github/.github/workflows/standard.yaml
gh api 'repos/chewygumxx/.github/contents/.github/workflows/standard.yaml?ref=v1' \
    --jq .content | base64 -d
```

The repository's [README](https://github.com/chewygumxx/.github/blob/v1/README.md)
explains how they fit together, the changed-file scoping and the house
configuration each lint takes.

## Which to use

| Need | Use | At |
| --- | --- | --- |
| A repository's CI | `standard.yaml` | `jobs.<id>.uses` |
| Only some of standard's parts | its boolean inputs, or the part's own workflow | `jobs.<id>.uses` |
| A package script in CI, such as `check` or `build` | `lint.yaml`, `script:` | `jobs.<id>.uses` |
| A lint inside a job of your own | an `actions/lint-*` action, after checkout | `steps[].uses` |
| Lint deliberately less, in a job of your own | each lint with `base:`, which its summary then notes | `steps[].uses` |
| File headers checked or rewritten in a job | `actions/sync-headers`, `mode: verify` or `update` | `steps[].uses` |

A reusable workflow is a whole job: its call takes `with:`, `secrets:`,
`needs:`, `if:` and `permissions:`, never `steps:` or `runs-on:`. A
composite action is steps inside a job of yours, which checks out the
repository first.

## The workflows

- **`standard.yaml`**: commitlint, header sync, `lint-format`, the
  repository's `check` with `check: true`, and metadata sync;
  `check-lints: true` leaves every lint to that `check`, zsh's too once the
  lockfile resolves hk-config 0.9.0 or later. Each part has
  a boolean input of its name; `yaml` and `emdash` switch off those lints.
  Outputs: `sha`, the commit the header sync pushed or empty; `managed`,
  `"true"` when the lockfile resolves `@chewygumxx/hk-config`; and
  `actions`, `shell`, `zsh`, `toml`, `yaml`, `editorconfig`, `"true"` for
  each kind of file the repository tracks. The metadata sync runs on a push
  to the default branch and on `workflow_dispatch`, with
  `metadata-client-id` and the `metadata-private-key` secret of a GitHub
  App granted repository administration.
- **`commitlint.yaml`**: the commits of a pull request, or of a push since
  the previous tip, by the repository's own commitlint; needs
  `contents: read` and `pull-requests: read`.
- **`sync-header-metadata.yaml`**: rewrites file headers and commits them
  to the branch; needs `contents: write`. Output `sha`.
- **`sync-repo-metadata.yaml`**: applies `.repo-metadata.jsonc`; input
  `client-id`, secret `private-key`.
- **`lint-format.yaml`**: one job per kind of file tracked, each checking
  every file of it; with `check-lints: true` every kind is skipped, zsh too
  from hk-config 0.9.0, which `detect` reports as `managed-zsh`.
- **`lint.yaml`**: installs with Bun or npm, as the one lockfile says, and
  runs a package script, `check` by default. Inputs `ref`, `script`,
  `fetch-depth` (1; 0 for all history) and `apt-packages`.

## The actions

`actions/detect` reports which kinds of file are tracked, and as
`<kind>-scope` `all` for each tracked kind and `none` for the rest. Its
`base` output is always empty. Each `actions/lint-*` checks every file of
its kind, unless given a `base`, when it checks only what changed since
that commit, and says so in the job's summary: `lint-actions` (jactionlint), `lint-shell`
(shellcheck and shfmt), `lint-zsh` (shuck), `lint-toml` (tombi),
`lint-yaml` (prettier and yamllint), `lint-editorconfig`
(editorconfig-checker, `args:` for further flags) and `lint-emdash`.

```yaml
        steps:
            - uses: actions/checkout@v7
              with:
                  fetch-depth: 0
                  persist-credentials: false
            - id: detect
              uses: chewygumxx/.github/actions/detect@v1
            - if: steps.detect.outputs.shell-scope != 'none'
              uses: chewygumxx/.github/actions/lint-shell@v1
              with:
                  base: ${{ steps.detect.outputs.base }}
```

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
