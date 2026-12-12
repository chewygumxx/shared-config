---
name: maintaining-bun-repositories
description: >-
  Keeps a Bun repository that @chewygumxx/create-repo set up, or that
  adopted its setup, working: how its collections, pins, tasks, hooks and
  CI fit together, bumping the shared packages and hk, Dependabot's
  majors, fresh clones, and checks that pass locally but fail in CI. Use
  when bumping a @chewygumxx collection or a tool, when such a
  repository's checks, hooks or CI fail, or when bringing an existing
  repository to the setup.
license: GPL-3.0-only
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/common-config/skills/maintaining-bun-repositories/SKILL.md
   -
   -->

# Maintaining Bun repositories

A repository `@chewygumxx/create-repo` set up takes its tooling from a
few collections in `package.json`, each pinning its members exactly, and
holds in its own files only what is particular to it. Keeping it working
is mostly keeping those pins moving together. To create one, consult the
scaffolder's skill, if installed. For its tasks, its lint steps and
hooks, its generated configuration files and its commit messages,
consult the skill of the package that ships each, if installed.

## What the repository holds

- `package.json` depends on the collections:
  `@chewygumxx/validate-config` (hk's steps, the linters' configurations
  and CLIs), `@chewygumxx/build-config` (the mise tasks, vendored
  sources, worktree hooks, generated configurations and commit tooling),
  `@chewygumxx/common-config` (secret scanning, file headers, the skills
  CLI), `@chewygumxx/agentic-library` and the reserved
  `@chewygumxx/doc-config`. Its scripts are `check`, which is
  `mise run check --all`, and `prepare`, which links the packages' skills
  where mise is present.
- `.config/mise/config.toml` pins Bun and holds the `postinstall` hook,
  `bun ci` then `mise run setup`, outside CI. `.config/mise/conf.d/`
  links the files the packages ship: tool pins, task templates and the
  standard tasks. The repository's own tasks are in
  `.config/mise/tasks.toml` and `.config/mise/tasks/*.task.toml`.
- `.config/hk.pkl` takes hk-config's hooks, `.commitlintrc.mts` lists
  the commit scopes, and `.config/cspell.json` the repository's words.
- `.shellcheckrc`, `.editorconfig-checker.json` and `.config/wt.toml` are
  written from the shared files and the additions in `.config/overlay/`:
  committed, and never edited by hand.
- `.github/workflows/ci.yaml` calls the shared `standard.yaml` with
  `check: true`, which runs the repository's own `check` after the
  header sync, and `check-lints: true`, which leaves the lints to it;
  `release-please.yaml` proposes releases.
- `vendor/`, the pinned tools' source, and `.agents/skills/` and
  `.claude/skills/`, the linked skills, are ignored and rebuilt by setup.

Work in it with `mise install` once, then `mise run check` and
`mise run format`. Fix what the hooks report; never skip them.

## Keep it working

- **Bump a collection, not its members.** Each collection pins its
  members exactly, and `bun.lock` the rest. Take Dependabot's bump of a
  collection whole; then run `mise run format --all`, which rewrites the
  generated files from the new shared ones, and commit them with it.
- **Read a breaking release first.** Below 1.0.0 a minor version of a
  collection may change what the repository must do, such as an hk step
  renamed or a file newly generated: its release notes say what.
- **hk's version is named three times,** and all must agree: the pin
  hk-config's `tools.toml` carries through `conf.d/`, the `amends` line
  of `.config/hk.pkl`, and the imports of hk-config's `steps.pkl`. After
  a bump of hk-config, move the `amends` line to the version its pin
  names.
- **A peer major waits for shared-config.** Before taking a Dependabot
  major of a tool hk-config or a shared configuration peers on (Biome,
  secretlint, markdownlint-cli2), read the peer range in
  `node_modules/@chewygumxx/*/package.json`; if it excludes the major,
  ignore the major until a shared-config release widens it.
- **After a tooling change,** run `mise run check --all` twice: the
  second should report each step "passed before, unchanged". Then check
  a fresh clone installed from the lock (`bun install
  --frozen-lockfile`), as CI is.
- **cloudflare:** after changing `wrangler.jsonc`'s bindings or vars, or
  bumping Wrangler, run `mise run types`. `compatibility_date` can be no
  later than the workerd inside `@cloudflare/vitest-plugin` supports, so
  bump them together. Deploys are skipped until both the variable
  `CLOUDFLARE_ACCOUNT_ID` and the secret `CLOUDFLARE_API_TOKEN` are set.
- **typescript with publish** stages a version on a pushed `v<version>`
  tag that matches `package.json`, by npm trusted publishing; the
  maintainer approves it on npmjs.com. A new package's first version is
  published by hand with the maintainer's 2FA and `--provenance=false`;
  only then can its trusted publisher, naming the repository and
  `publish.yaml`, be added.

## Gotchas

- **The first `mise install` warns** that a `cgxx:` template was not
  found: the `conf.d/` links dangle until `bun ci` installs their
  targets, which the same `mise install` then does. In CI the hook skips
  the install, and the workflow installs.
- **Pin every tool a step or task runs** in `[tools]`, never `lazy`. hk
  runs its steps in parallel, and a tool installed lazily from inside
  one has failed CI.
- **A new checkout needs `mise trust`** before mise reads its
  configuration. create-repo trusts the directory it creates; for any
  other, ask the person to run it, as it vouches for the code.
- **A private package has no `packages` step** (publint fails without a
  `version`); a published one builds before it, as its exports are in
  `dist/`.

Read [Troubleshooting](./references/troubleshooting.md) when a header
check, hook or CI step fails in a way this does not explain, and
[Adopting the setup](./references/adopting.md) to bring an existing
repository to it.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
