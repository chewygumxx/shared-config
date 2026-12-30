---
spdx: (0BSD OR CC0-1.0)
title: Repository Agentic Instructions
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/AGENTS.md
   -
   -->

# Repository Agentic Instructions

This repository consists of published npm packages intended for utilisation
as base configuration.

See the [maintainer runbook](./MAINTAINERS.md) for local checks, releases, and
recovery.

## mise Is the Authority

`.config/mise/` states which development tools this repository has and which
one owns which concern; `mise tasks` lists them. Run work through the tasks,
and change their configuration rather than adding scripts elsewhere. The
standard tasks come from this repository's own packages, through the links
in `.config/mise/conf.d/`; `.config/mise/tasks.toml` holds what is particular
to this repository: the package, template and release tasks.

The packages ship agent skills for their own areas, linked into
`.claude/skills/` on setup, and `vendor/` holds the source of the tools they
pin. A change to a package's behaviour belongs in its README and, where an
agent would act on it, in its skill.

## Licensing

`REUSE.toml` gives every file `(0BSD OR CC0-1.0)` unless an annotation there
says otherwise, and each package carries the root's `LICENSE` and the texts
in `LICENSES/` it needs. Anything not chewygumxx's own, such as bundled
third-party code, needs an annotation of its own and its licence's text in
`LICENSES/`: the `reuse` step checks that the texts are there, not who wrote
what.

## Commit Granularity and Message Linting

Continuously granularly commit as you work. Compose single-line commit messages
whenever appropriate. If the granular commit considerably warrants further
context than what a single-line commit message can provide, then include such
within the commit message body.

Scopes name the package a commit touches, as `.commitlintrc.mts` lists them;
headers stay within 50 characters and body lines within 72.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
