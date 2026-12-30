---
name: publishing-to-npm
description: >-
  Publishes an npm package from GitHub Actions by npm trusted publishing,
  with provenance and no stored token: checking the package, publishing
  its first version by hand, trusting the workflow with `npm trust`,
  releasing by tag or GitHub release, and verifying the exact version
  that landed, for packages built with Node or Bun. Use when publishing a
  package to npm for the first time, setting up, moving or repairing
  trusted publishing or provenance, choosing between npm publish and npm
  stage publish, cutting a release, making a CLI runnable with npx or
  bunx, or when a publish workflow fails or a version does not appear.
compatibility: >-
  GitHub Actions on GitHub-hosted runners and the npm registry. Node 22.14
  and npm 11.5.1 or later publish by OIDC; npm trust needs npm 11.15 or
  later and an account with 2FA. The script needs Node 18 or later alone,
  and network access to the registry.
license: (0BSD OR CC0-1.0)
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/common-config/skills/publishing-to-npm/SKILL.md
   -
   -->

# Publishing to npm

A package published from CI by trusted publishing needs no `NPM_TOKEN`:
npm trusts one workflow file of one repository, exchanges that job's OIDC
token for a credential good for minutes, and signs a provenance
statement tying each version to the run that built it. npm trusts a
workflow only for a package it already has, so the first version goes
out by hand, and everything after from CI.

```text
preflight -> first version by hand -> npm trust -> release through CI
            (the person's login, 2FA, logged out after)   within 2 days
release: bump -> tag or GitHub release -> publish.yaml -> verify
```

Names and versions are permanent: npm restricts unpublishing, never
reuses a version, and a rename is a new package beside a deprecated
one. Settle the name and the first version before anything is
published, and ask the person before each publish, as each is
outward-facing and irreversible.

## 1. Check the package

```sh
node scripts/npm-release.mjs preflight [dir]
npm publish --dry-run
```

`preflight` reads `package.json` for what would fail or surprise a
trusted publish: a scoped name without `publishConfig.access: "public"`,
no GitHub `repository.url` for the publisher to match, a `bin` path npm
would rewrite or a bin file with no `#!` line, a version already taken.
It asks the registry whether the package exists, and prints the next
commands, filled in. `--dry-run` lists the tarball: check that the
build is in it and nothing private is. A repository's own package
checks, such as publint and attw, still apply.

A command-line tool must run under both `npx` and `bunx`: start each
bin with `#!/usr/bin/env node`, which TypeScript keeps when it
compiles; `bunx` runs a bin by its `#!` line too, unless given `--bun`.
Use only what Node has, state `engines.node`, and try the built bin with
`node`, not just `bun`.

## 2. Publish the first version by hand

Only while the package is not yet on npm. The person logs in themselves,
with 2FA; never ask for a token or a password. In Claude Code, they can
type `! npm login` to run it in the session. Then, in that login:

```sh
npm whoami
npm publish --provenance=false
```

The flag is needed only while `publishConfig.provenance` is `true`, as
nothing outside CI can attest a build. This version carries no
provenance; that is expected.

## 3. Trust the workflow, in the same login

```sh
npm trust github '<package>' --repo '<owner>/<repo>' \
    --file publish.yaml --allow-publish --yes
npm trust list '<package>'
npm logout
```

The CLI makes the publisher; do not send the person to npmjs.com for it.
`--file` is the workflow's file name alone. `--allow-publish` lets the
workflow run `npm publish`; without it, the publisher allows only
`npm stage publish`. Log out as soon as `npm trust list` shows it.

**Then release through CI within 2 days.** A publisher that has not
published within 2 days of its making expires and cannot be edited,
only revoked and made again. Cut the next version now, even a patch, and
verify it: that also proves the whole path works.
[Trusted publishing](./references/trusted-publishing.md) has the
requirements, the publisher's options and what to do after a failed
publish; read it when the exchange fails or a publish looks wrong.

## 4. The workflow

[`assets/workflows/publish.yaml`](./assets/workflows/publish.yaml) is a
template with both triggers, a version check and a job that alone
holds `id-token: write`. Keep the file name the publisher names. A Bun
repository sets up Bun and publishes with npm from Node 24, such as
`mise exec node@24 -- npm publish`, as Bun cannot publish by OIDC.

## 5. Release

Find what starts `publish.yaml` before cutting a release: a pushed
`v<version>` tag, for which the person or agent bumps, commits, pushes
the branch and then the tag; or a GitHub release, such as one
release-please publishes when its release pull request merges.
[Releasing](./references/releasing.md) has each, release-please's
token and bootstrap, and moving between them.

## 6. Verify the exact version

```sh
node scripts/npm-release.mjs verify '<package>' '<version>'
```

It polls the registry until the version appears, then reports its
provenance and bin entries, failing when a CI publish lacks provenance
(`--no-provenance` for a first version by hand). Then run what it
prints: the CLI through `npx` from an empty directory, and
`npm audit signatures` in a project that installs it.

## Decisions to make on purpose

- **Publish or stage.** `npm publish` makes a version live when the
  workflow runs; `npm stage publish` holds it until the person approves
  it on npmjs.com or with `npm stage approve`, with 2FA. Staging guards
  against a compromised workflow, at the cost of a manual step per
  release. Ask; default to publishing directly, with a publisher made
  with `--allow-publish`.
- **Insist on provenance, or not.** `publishConfig.provenance: true`
  turns a missing attestation into an error rather than a silent
  omission, at the cost of the flag on a publish by hand.
- **The first version.** A caret range below `0.1.0` pins one version,
  so consumers update by hand until it reaches `0.1.0`: start at
  `0.1.0` unless the person wants that.

## Gotchas

- **A new version takes minutes to appear:** `npm view` answers 404
  right after a successful publish. Poll before concluding it failed.
- **A failed job may have published anyway,** and a green one may not
  have: ask the registry for the exact version before re-running.
- **npm warns `No bin file found at dist/cli.js`** when a `prepack`
  script builds the bin: it checks before building. The published bin
  is intact; `verify` shows it.
- **`"bin": "./dist/cli.js"`** makes npm warn that it auto-corrected
  `package.json`; write `dist/cli.js`.
- **Pushing the tag of a version published by hand** starts the
  workflow, which fails: the version exists. Expected; the next version
  is the first from CI.
- **A token that bypasses 2FA** cannot run `npm trust`, and npm is
  restricting such tokens for publishing too.
- **`npx` inside the package's own repository** may run the local
  package; try the published one from an empty directory.
- **`npm view '<package>@<version>' --json`** can answer with an array;
  `verify` asks the registry directly instead.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
