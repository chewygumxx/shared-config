---
ctime: 2026-10-04
mtime: 2026-12-12
spdx: (0BSD OR CC0-1.0)
title: shared-config
description: >-
  Personalised tooling configuration for `chewygumxx` repositories, published to npm such
  that update cascades predictably.
tags:
  - npm
  - config
  - monorepo
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/README.md
   -
   -->

# shared-config

Personalised tooling configuration for `chewygumxx` repositories, published to
npm such that updates cascade predictably.

A repository depends on the collections, which pin every other package and
the CLIs they configure, so a release cascades through one bump of each. Each
package's README, linked from its directory under `packages/`, says what it
holds and how to use it. A package ships the agent skills about its own tool
under `skills/`, which installing it links for a repository's agents.

| Package                                                                                                            | In              | Provides                                                                       |
| ------------------------------------------------------------------------------------------------------------------ | --------------- | ------------------------------------------------------------------------------ |
| [`@chewygumxx/validate-config`](https://www.npmjs.com/package/@chewygumxx/validate-config)                         | collection      | lint, format, test and type checks: hk-config, the configurations and the CLIs |
| [`@chewygumxx/build-config`](https://www.npmjs.com/package/@chewygumxx/build-config)                               | collection      | the mise tasks, vendir, worktrunk, compose and the commit tooling              |
| [`@chewygumxx/common-config`](https://www.npmjs.com/package/@chewygumxx/common-config)                             | collection      | secretlint, file headers and the skills CLI                                    |
| [`@chewygumxx/doc-config`](https://www.npmjs.com/package/@chewygumxx/doc-config)                                   | collection      | documentation tooling, reserved                                                |
| [`@chewygumxx/agentic-library`](https://www.npmjs.com/package/@chewygumxx/agentic-library)                         | collection      | skills for writing agent skills                                                |
| [`@chewygumxx/monorepo-config`](https://www.npmjs.com/package/@chewygumxx/monorepo-config)                         | collection      | monorepository tooling, reserved                                               |
| [`@chewygumxx/hk-config`](https://www.npmjs.com/package/@chewygumxx/hk-config)                                     | validate        | hk steps and hooks, imported by `hk.pkl`, and the linters' pins                |
| [`@chewygumxx/biome-config`](https://www.npmjs.com/package/@chewygumxx/biome-config)                               | validate        | Biome formatting, linting and import sorting                                   |
| [`@chewygumxx/prettier-config`](https://www.npmjs.com/package/@chewygumxx/prettier-config)                         | validate        | prettier options that agree with Biome                                         |
| [`@chewygumxx/remark-preset`](https://www.npmjs.com/package/@chewygumxx/remark-preset)                             | validate        | remark-lint rules for Markdown, no em dashes, links that resolve               |
| [`@chewygumxx/markdownlint-cli2-config`](https://www.npmjs.com/package/@chewygumxx/markdownlint-cli2-config)       | validate        | markdownlint rules that agree with remark, `./` on relative links              |
| [`@chewygumxx/yamllint-config`](https://www.npmjs.com/package/@chewygumxx/yamllint-config)                         | validate        | yamllint rules that agree with prettier                                        |
| [`@chewygumxx/cspell-config`](https://www.npmjs.com/package/@chewygumxx/cspell-config)                             | validate        | CSpell settings, the house word list and `words:add`                           |
| [`@chewygumxx/shellcheck-config`](https://www.npmjs.com/package/@chewygumxx/shellcheck-config)                     | validate        | ShellCheck's optional checks that catch mistakes                               |
| [`@chewygumxx/editorconfig-checker-config`](https://www.npmjs.com/package/@chewygumxx/editorconfig-checker-config) | validate        | editorconfig-checker without the indent size check                             |
| [`@chewygumxx/jactionlint-config`](https://www.npmjs.com/package/@chewygumxx/jactionlint-config)                   | validate        | jactionlint's correctness checks for workflows                                 |
| [`@chewygumxx/tombi-config`](https://www.npmjs.com/package/@chewygumxx/tombi-config)                               | validate        | Tombi formatting and linting for TOML                                          |
| [`@chewygumxx/tsconfig`](https://www.npmjs.com/package/@chewygumxx/tsconfig)                                       | validate        | strict, type-check-only TypeScript base                                        |
| [`@chewygumxx/commitlint-config`](https://www.npmjs.com/package/@chewygumxx/commitlint-config)                     | validate, build | commitlint rules and the commit prompt                                         |
| [`@chewygumxx/mise-tasks-config`](https://www.npmjs.com/package/@chewygumxx/mise-tasks-config)                     | build           | the standard mise tasks and their `cgxx:` templates                            |
| [`@chewygumxx/vendir-config`](https://www.npmjs.com/package/@chewygumxx/vendir-config)                             | build           | vendir tasks that vendor dependency source for agents                          |
| [`@chewygumxx/worktrunk-config`](https://www.npmjs.com/package/@chewygumxx/worktrunk-config)                       | build           | worktrunk hooks that provision each new worktree                               |
| [`@chewygumxx/compose-config`](https://www.npmjs.com/package/@chewygumxx/compose-config)                           | build           | configs a tool cannot extend, from shared files and overlays                   |
| [`@chewygumxx/cz-commitlint`](https://www.npmjs.com/package/@chewygumxx/cz-commitlint)                             | build           | commitizen adapter labelling choices by title                                  |
| [`@chewygumxx/secretlint-rule-preset`](https://www.npmjs.com/package/@chewygumxx/secretlint-rule-preset)           | common          | secretlint rules for credentials, `.env`, home paths                           |
| [`@chewygumxx/actionlint-config`](https://www.npmjs.com/package/@chewygumxx/actionlint-config)                     | mothballed      | actionlint, superseded by jactionlint-config                                   |

`bun create @chewygumxx/repo` is the
[repository scaffolder](./packages/create-repo). Its templates depend on the
collections of this monorepository.

## Development

This repository uses its own packages through Bun workspaces: it depends on
the collections, and its `.config/mise/conf.d/` links point at the packages'
own files. Run the following from the repository root to install the tools,
dependencies, Git hooks and vendored sources and check your changes.

```sh
mise trust
mise install
mise run lint
```

`mise tasks` lists what the repository can do. `mise run lint` checks
changed files and `mise run format` applies fixes without staging them.
`mise run package:new` creates a package, `package:add` and `package:remove`
compose a collection, and `words:add` adds to the house word list.

`.shellcheckrc`, `.editorconfig-checker.json` and `.config/wt.toml` are
generated from the shared files; add to them in `.config/overlay/` and run
`mise run format`, never by hand.

Pre-commit lints staged changes. CI runs the whole-project steps, the tests,
package checks and checks on the composed templates. Run
`mise run check --all` when you need the full check locally.

## Releases

Release Please proposes workspace version and lockfile updates together.
After the proposal merges, CI verifies the npm tarballs and Publish sends
those same tarballs to npm. Refresh Template Pins then verifies updated
template dependencies and opens a separate PR for the scaffolder.

See the [maintainer runbook](./MAINTAINERS.md) for focused checks, release
status, CI rehearsal and recovery.

## Licence

What chewygumxx holds the rights to here is offered under
`(0BSD OR CC0-1.0)`, at your option: the OSI-approved
[Zero-Clause BSD licence](./LICENSES/0BSD.txt), or the
[CC0 1.0 Universal](./LICENSES/CC0-1.0.txt) public domain dedication. To the
extent possible under law, chewygumxx has waived all copyright and related
or neighboring rights to this work.

[`REUSE.toml`](./REUSE.toml) gives the copyright and licence of every file,
and [`LICENSES/`](./LICENSES) each licence's text, as the
[REUSE](https://reuse.software) specification has it. Third-party material
keeps its own licence: the yaml that `agentic-library` bundles is ISC.
`LICENSE` holds the 0BSD text alone, for GitHub to recognise, and each
package ships `LICENSE` and `LICENSES/` as here.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
