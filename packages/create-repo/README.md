---
ctime: 2026-09-29
mtime: 2026-11-29
spdx: (0BSD OR CC0-1.0)
title: "@chewygumxx/create-repo"
description: >-
  Creates a GitHub repository from one of the templates bundled in this package,
  whose first CI run passes, including the repository metadata sync.
tags:
  - bun
  - create
  - template
  - github
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/create-repo/README.md
   -
   -->

# @chewygumxx/create-repo

Creates a GitHub repository from one of the templates bundled in this
package, whose first CI run passes, including the repository metadata sync.

```sh
bun create @chewygumxx/repo my-thing
```

It asks for anything not given as a flag, shows a summary, and on
confirmation copies the chosen template and runs `mise install` in it, which
installs the tools and the packages and runs setup: the packages' tools,
the Git hooks and the vendored sources. It then rewrites the
template's identity, records the new repository's own words for the spell
check, runs `mise run format --all`, and commits once `mise run check --all`
passes. Only then does it create the repository, set the metadata App's
`METADATA_APP_CLIENT_ID` variable and `METADATA_APP_PRIVATE_KEY` secret, and
push. A failure before that leaves nothing on GitHub.

It needs Bun 1.4 or later, `git`, `mise`, and `gh` logged in with
`gh auth login`. It runs `mise trust` on the directory it creates, and
sets the Release Please App's variable and secret as it does the
metadata App's.

Run with `npm create` instead, it still needs Bun: the CLI runs on it.

`bun create` runs the version bunx has cached as the package's latest,
which bunx does not check against npm again for some time, so a release's
fixes could go unused for hours. The CLI asks npm for its latest version
first and, when that is newer, runs it in its own place with the same
arguments, through `bun x @chewygumxx/create-repo@<version>`. If npm
cannot answer within five seconds, it warns and goes on. It asks the
registry `NPM_CONFIG_REGISTRY` names, npm's by default, and
`CREATE_REPO_LATEST_CHECK=0` turns the check off.

## The templates

| Template     | For                                                       |
| ------------ | --------------------------------------------------------- |
| `standard`   | Any repository: commit rules, lint and format checks      |
|              | through mise and hk, CI and agent instructions            |
| `typescript` | A Bun library or CLI in TypeScript, run without a build;  |
|              | `--with publish` compiles it and publishes it to npm as   |
|              | `@owner/name` by trusted publishing                       |
| `cloudflare` | A Cloudflare Worker in TypeScript, tested in the Workers  |
|              | runtime, with a workflow that deploys it                  |

## What a new repository holds

Every template sets a repository up as
[shared-config](https://github.com/chewygumxx/shared-config) is, on the
shared configuration packages:

- **The collections** in `devDependencies`, each pinned exactly:
  `@chewygumxx/validate-config`, `build-config` and `common-config` bring
  every configuration, the hk steps, the mise tasks and the CLIs they
  run; `agentic-library` brings the skill for writing agent skills, and
  `doc-config` is reserved for what follows.
- **mise** is the switchboard. `.config/mise/config.toml` pins Bun and
  holds the `postinstall` hook, which runs `bun ci` and then
  `mise run setup` outside CI. `conf.d/` links the files the packages ship:
  the standard tasks, their `cgxx:` templates, and the tools they pin.
  `tasks.toml` is for the repository's own tasks.
- **hk** runs hk-config's steps and hooks, by `.config/hk.pkl`: `lint` and
  `format`, a pre-commit hook that lints the staged files and leaves the
  whole-project steps and the tests to CI, and commitlint on each message.
- **Release Please** proposes releases as the Release Please App, and the
  metadata sync applies `.repo-metadata.jsonc` as the metadata App.
  `typescript --with publish` publishes each release to npm.
- **For agents**: `AGENTS.md` maps each concern to the tool that owns it;
  the skills the packages ship are linked on every install and recorded
  in `skills-lock.json`, which the first install writes; `vendor/` holds
  the source of the pinned tools, which setup syncs; and `.config/wt.toml`
  holds worktrunk's hooks, which provision each new worktree.
- **Composed configuration**: `.shellcheckrc`, `.editorconfig-checker.json`
  and `.config/wt.toml` are written from the shared files and any overlays
  in `.config/overlay/`, which is where a repository's own additions go.
- **The licence**, `(0BSD OR CC0-1.0)`, declared as
  [REUSE](https://reuse.software) has it: `REUSE.toml` gives every file
  its copyright and licence, `LICENSES/` holds both texts, and `LICENSE`
  holds 0BSD's alone, for GitHub to recognise. The owner holds the
  copyright, as of the year the repository is created, and hk-config's
  `reuse` step keeps the declarations whole.

`--template` chooses one, `standard` by default, and `--with` turns on its
optional features; `--help` lists both. A package version always creates
the same repository, and the first commit names the version and template
that made it.

At the prompt, `typescript` takes `publish` unless the reply chooses other
features or `none`. `--with`, and a run without a terminal, choose only what
they name.

Each template is an ordered list of layers under `templates/`, declared in
`lib/templates.js`: a later layer's file replaces the same file from an
earlier one. `common` holds what every repository carries, `bun` the mise,
hk and release setup, `typescript` its sources, `typescript-publish` what
`--with publish` replaces and adds, and `cloudflare` the Worker. A layer
that holds a `package.json` holds its `bun.lock`; regenerate it with
`bun install --lockfile-only` in the layer's directory.

The templates' identity stays `chewygumxx/repo-tmpl`:
`~chewygumxx/repo-tmpl.git` in every file header and the slug in
`.repo-metadata.jsonc` are what `lib/init.js` finds and rewrites for each
new repository, as it does the holder, `chewygumxx`, and the year in
`LICENSE`'s copyright line and in `REUSE.toml`. They look stale but are not,
so `.gitattributes` keeps the header sync out of `templates/`. After its
edits, init fails if `repo-tmpl`, or the identifier form `repo_tmpl`,
remains anywhere.

A layer stores `.gitignore` as `_gitignore`, since npm drops nested
`.gitignore` files from the package, and it is renamed back on copy. The
last layer's applies to all of them. npm drops symlinks too, so a layer
holds only regular files, and the copy makes the links into the
packages: the five in `.config/mise/conf.d/` and `.config/wt.toml`.

## Development

From the workspace root, run `mise run templates:materialize` to inspect
the composed templates in `.templates/` or `mise run templates:verify`
to exercise all four combinations from the packed CLI. The verifier uses
packed workspace packages, each collection's members included, and checks
a fresh clone of every generated repository. Add `--template typescript`
to focus on a template and its feature combinations, or `--registry` to
test the bundled pins from npm.

The templates keep the `chewygumxx/repo-tmpl` identity until the CLI
initialises them. The root `.gitattributes` preserves their headers.

## Releasing

After shared configurations publish, Refresh Template Pins updates the
bundled manifests and lockfiles, verifies the packed CLI against npm and
opens a PR. Merging the pins PR starts a separate `create-repo` release.
Release CI verifies the exact scaffolder tarball before Publish sends it
to npm. See the [maintainer runbook](./../../MAINTAINERS.md#release-refreshed-templates)
for the local preview and recovery commands.

## Flags

```sh
bun create @chewygumxx/repo \
    my-thing \
    --template standard \
    --description "…" \
    --topics a,b \
    --scopes api,"cli:Command Line" \
    --yes
```

Run with `--help` for every flag. Without a terminal, the name and
`--description` are required, topics and scopes default to none, and `--yes`
is required. `--dry-run` does everything locally and prints the GitHub
commands instead of running them. `--no-metadata` skips the metadata App's
variable and secret, and switches the metadata sync off in the new
repository's `ci.yaml`. `--no-release` skips the Release Please App's,
whose workflow stays skipped until they are set.

## The GitHub Apps' private keys

Each App's client ID is read from the `chewygumxx/shared-config`
repository's variable, `METADATA_APP_CLIENT_ID` or `RELEASE_APP_CLIENT_ID`.
Each private key comes from the first of:

| Source | Metadata App | Release Please App |
| --- | --- | --- |
| A file, or `-` for standard input | `--metadata-key-file` | `--release-key-file` |
| The key itself | `METADATA_APP_PRIVATE_KEY` | `RELEASE_APP_PRIVATE_KEY` |
| A path | `METADATA_APP_PRIVATE_KEY_FILE` | `RELEASE_APP_PRIVATE_KEY_FILE` |
| A command's output | `--metadata-key-command`, `CREATE_REPO_METADATA_KEY_COMMAND` | `--release-key-command`, `CREATE_REPO_RELEASE_PLEASE_KEY_COMMAND` |

Only one key can come from standard input. Variables may be set in an
env-file, `~/.config/chewygumxx/create-repo.env` by default or
`--env-file`. Setting the commands there once is enough:

```sh
CREATE_REPO_METADATA_KEY_COMMAND="pass show github/metadata-app"
CREATE_REPO_RELEASE_PLEASE_KEY_COMMAND="pass show github/release-app"
```

A key is only ever written to the standard input of `gh secret set`. It is
not printed or stored, and the variables above are removed from the
environment of every other command it runs, including `bun install`.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
