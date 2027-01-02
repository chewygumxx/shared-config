<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/MAINTAINERS.md
   -
   -->

# Shared Config Maintainer Runbook

## Work on a change

On a fresh checkout, run `mise trust` and `mise install`. Outside CI, the
postinstall hook runs `bun ci`, then `mise run setup`, which installs the
tools the packages pin and the hk Git hooks, syncs the vendored sources
into `vendor/` and links the packages' skills. In an environment with `CI`
set, run `mise exec -- bun ci` after installing the tools. `mise tasks`
lists every task; the standard ones come from the packages through the
links in `.config/mise/conf.d/`, which point at this workspace's copies.

| Command | When to use it |
| --- | --- |
| `mise run lint` | Check changed files while editing. |
| `mise run format` | Fix changed files and leave the fixes unstaged. |
| `mise run test` | Run the repository's tests locally. |
| `mise run check --all` | Run the full CI check locally when diagnosing a failure. |

For lint and format, add `--staged` to select the index or `--step <name>`
to run one hk step. Changes to shared configuration and the `packages/`
tree can widen file selection. hk prints warnings and failures by default.
Add `--verbose` to lint or format for hk debug output.

The pre-commit hook lints the staged files, skipping the whole-project
steps and the template checks, and runs the workspace lockfile, collection
and peer checks. CI runs the rest, the tests and checks of materialised
templates. The commit-msg hook validates the Conventional Commit message.

For a change to one scaffold, run
`mise run templates:verify --template typescript`, substituting the
template name. This generates and checks a fresh clone of each feature
combination for that template. Omit `--template` for the full matrix.
By default, the verifier uses packed configs from this checkout. Add
`--registry` to install the versions pinned in the bundled manifests and
lockfiles. Use `mise run templates:materialize` to inspect the composed
templates in `.templates/`. If scratch storage is tight, point `TMPDIR` at
a writable location with room for the packed dependencies and a generated
repository with its installed dependencies.

When upgrading a linter, check the peer ranges of the packages that run or
configure it, such as hk-config's optional peers, against the CLI resolved
in `bun.lock`. Update the shared config or peer range where the new CLI
requires it. `mise run lint --all --step lockfile` checks every package's
peer ranges against `bun.lock`, and the workspace versions. After changing
a workspace manifest, refresh the root lockfile with
`bun install --lockfile-only --ignore-scripts`.

## Add or compose a package

`mise run package:new <name> --description <text> --scope <scope>` creates
`packages/<name>` at 0.0.0 and registers it with Release Please, the
commit scopes and the README. A new package needs its first version
published by hand before CI can publish it: with npm logged in, run
`mise run package:bootstrap <name>` in a terminal, which publishes it and
trusts `publish.yaml`, stopping at the first failure. npm asks for 2FA, and
a second run picks up where an interrupted one stopped.

A collection pins each member exactly. `mise run package:add <collection>
<package>...` adds members, a workspace package at its workspace version
and any other at the version `bun.lock` resolves, and `package:remove`
drops them. `mise run package:sync` re-pins every collection and rewrites
its `skills` field, which lists the members that ship skills; the lockfile
step fails until either is current.

A skill lives in the package of the tool it is about, as
`packages/<package>/skills/<name>/`, and releases with it; a collection's
own `skills/` holds one that spans its members. Add `skills` to a package's
`files` when it gains its first. `scripts/skills.test.mts` holds every
skill to standing alone: named for its directory, linking only inside
itself. Skills that serve the maintainer's machine rather than a package
live in chewygumxx/dotfiles. The `skill` commit scope belongs to the
history imported from chewygumxx/agentic-library; new commits take the
package's scope.

`mise run words:add <word>...` adds words to cspell-config's house list and
commits them as a `fix(cspell)` change.

## Release shared packages

Release Please prepares the package manifests, release manifest and root
Bun lockfile together and proposes them in one commit. It refreshes the
proposal when main advances. Its node-workspace plugin moves a
collection's pin when a member releases, and releases the collection too.

A package releases for each `feat`, `fix`, `perf`, `revert`, `docs` and
`ai` commit touching it since its last release, as `changelog-sections` in
`.config/release-please.json` lists them: its README and skills ship, so
a change to them is a change to what it publishes. Classify such a change
as one of those types; `chore`, `style`, `refactor`, `test`, `build`, `ci`,
`tweak` and `release` release nothing on their own.

Dependabot titles its bumps `build`, so a new pin of a collection's
third-party tool, such as validate-config's Biome or common-config's
skills CLI, ships with the collection's next release. If nothing else is
due, cut one with `mise run release:as`, below, staging a change under the
collection.

With `gh` authenticated, run `mise run release:status` to inspect the open
release PR or the current versions on remote main. Add `--main` to inspect
main while a release PR is open, `--json` for machine-readable output, or
`--check` to fail on an invalid proposal. On main, the report shows whether
npm accepted a publish and whether its tarball is downloadable.

Merge the release PR once it is current with main and the `check / check`
and `release-preflight` jobs pass on its latest commit. The preflight
checks the workspace versions, lockfile, remote Git tags and npm. If a tag
or npm version already exists, use a fresh version. A Conventional Commit
touching the affected package can set the proposed version with a
`Release-As: <version>` footer: stage a change under the package and run
`mise run release:as <version> packages/<name> -m "<header>"`. Check the
resulting proposal before merging.

On the merge commit, CI runs the repository checks. Its `release-artifacts`
job packs each updated workspace once and checks its tarball with publint
and, for packages with `index.d.ts`, attw. If the release includes the
scaffolder, CI runs the registry template matrix against that tarball.
CI retains the verified bundle for 30 days. Release Please checks that CI
approved the exact PR head and merge commit and that the release files
match the approved proposal before creating the tags and GitHub releases.

Each release starts Publish, which retrieves its tarball from the
successful CI run for the tagged commit and verifies its SHA-512 digest
before npm Trusted Publishing. The publish job records npm acceptance.
The registry job waits for the tarball and checks both the registry
integrity value and the downloaded bytes against the digest from CI.

### The Release Please anchor

`.config/release-please.json` sets `last-release-sha`, where Release
Please stops reading history. It skips two kinds of commit that would
otherwise read as unreleased changes to many packages: the squash of
template pins PR #67, whose stale base listed every file changed since
the release before, and agentic-library's imported history, before #79's
merge. Keep it. Before moving it later, check that nothing between the
old and the new anchor is unreleased.

### Recover a release

- Release approval waits up to 20 minutes for CI. If it times out or CI
  failed, check the CI run for the commit SHA reported by Release Please.
  Rerun any failed jobs. Once CI passes, run
  `gh workflow run release-please.yaml --ref main`.
- If npm accepted the publish but the tarball is pending, check
  `mise run release:status --main` and the Publish run. The registry job
  retries for up to 15 minutes. If it times out, run
  `gh run rerun <run-id> --failed` on the original Publish run to retry
  verification with the digest from the successful publish job.
- If a release's Publish run never starts, as `release: published`
  sometimes fails to start one, publish the release again: run
  `gh release edit <tag> --draft=true`, then
  `gh release edit <tag> --draft=false`. The tag stays where it was.
- If the publish job failed, check its logs, the tag and npm before
  retrying the original run. If the verified bundle is missing, rerun
  the `release-artifacts` job via CI for that commit while GitHub still
  allows reruns, then retry Publish.

## Lock the tools

`.config/mise/mise.lock` records the version, download and checksum of
every tool the repository's mise configuration declares, the conf.d files
from the packages included, for `lockfile_platforms`: Linux x64 and arm64
and macOS arm64. `[tool_config] locked = true` makes `mise install`, in
setup and in CI, install only what it records, and fail, naming the tool
and its config file, for one it lacks; it never rewrites the lock. A
personal global config's tools are outside the policy. The pipx tools,
yamllint and reuse, lock their dependency graphs in `.config/mise/locks/`
instead of a download, which the formatters leave alone.

After changing a tool's pin, in `config.toml` or a package's `tools.toml`,
run `mise lock` and commit the lock with the pin; `mise lock --bump <tool>`
moves a tool to the newest version its request allows, and
`mise lock --check` confirms the lock is current. On a pull request
Dependabot opens, the `relock` job of chewygumxx/.github's standard
workflow, from v1.5.0, runs `mise lock` and commits any change as
`build: Relock the tools`, so a bump of a package that pins a tool
carries its lock. Here, where `conf.d/` links the workspace's own
packages, a bump moves no pin, and the job finds the lock current; in a
repository create-repo made, whose links reach `node_modules`, it is
what keeps Dependabot's grouped bumps green. Dependabot then no longer
rebases the branch: comment `@dependabot recreate` for a fresh one.

## Lock workflow actions

`.github/workflows/actions.lock` pins every action the workflows use,
direct or transitive, to a commit, and the runner refuses one the lock
does not name. Its `uses:` lines name full tags, as `gh actions-lock`
narrowed them. The reusable workflows from chewygumxx/.github, which no
caller's lock covers, are called by full commit ID with the release in a
comment; their own actions are the provider's lock's to pin. CI's
`actions-lock` job runs `gh actions-lock --verify`, which writes nothing.

Install the extension with
`gh extension install github/gh-actions-lock --pin v0.5.1`. After adding
a workflow or changing a `uses:`, run `gh actions-lock` and commit the
lock with the change; `--verify-local` checks coverage offline. Dependabot
regenerates a lock entry in the same pull request as its bump, after a
three-day cooldown; review a lock diff as you would the `uses:` beside it.
A tag that has moved upstream fails verification until reviewed: advance
it deliberately with `gh actions-lock --relock`. To back out a bad update,
revert its commit: the lock records commits, so nothing is resolved again.

The `cloudflare` template carries a lock for its assembled workflows,
made with `gh actions-lock --no-narrow` in a materialized copy, so that
the shared layers keep their major tags; a create-repo test holds it to
those workflows. After changing a template's workflow, regenerate it the
same way and copy it back to
`packages/create-repo/templates/cloudflare/.github/workflows/`.

## Rehearse a release

Run `gh workflow run release-rehearsal.yaml --ref main` to rehearse a
release on GitHub Actions. The rehearsal also runs when release tooling
changes. It prepares fixture versions and their lockfile and runs the
release packing and validation code. A second runner checks the proposal,
downloads the same tarballs, dry-runs npm publishing, and verifies
registry retries and integrity.
The workflow uses read-only permissions and saves its outputs as an artifact.

## Release refreshed templates

After Publish verifies a shared config on npm, Refresh Template Pins reads
the release manifest from main and waits until an install can find each
affected version and every member its collection pins, since npm's CDN can
serve the document installs read for five minutes after a publish. It
updates the affected template manifests and lockfiles, verifies the
resolutions and tests the packed scaffolder against npm. If there are
changes, it opens or updates one PR from `automation/template-pins`. Each
of a release's Publish runs starts a refresh; one that finds the pins
already proposed leaves the PR as it is. Merging that PR starts a separate
`create-repo` release. Existing versions keep the pins they shipped with.

Before squash-merging it, check that its files are the templates' alone:
`gh api repos/chewygumxx/shared-config/pulls/<n>/files --jq '.[].filename'`.
Release Please takes a squash merge's files from its pull request, and an
automation PR updated after `main` moved keeps its first base, so it can
list every file changed since and release every package. Close such a PR
and rerun the workflow, which opens a fresh one.

To preview the changes locally, run
`mise run templates:update-pins --dry-run`. To prepare them locally, fetch
the release tags with `git fetch --tags origin`, run
`mise run templates:update-pins`, and verify with
`mise run templates:verify --registry`. To resume the automated refresh
after a failure, use
`gh workflow run template-pins.yaml --ref main`.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
