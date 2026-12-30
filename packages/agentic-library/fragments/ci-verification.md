---
ctime: 2026-12-30
mtime: 2026-12-30
spdx: (0BSD OR CC0-1.0)
title: CI verification
description: >-
  The shared practice for verifying changes, which a repository's AGENTS.md
  holds as its ci-verification section.
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/agentic-library/fragments/ci-verification.md
   -
   -->

Let the hooks run and fix reported failures. During development, run the
smallest check that exercises the change. Leave routine full verification
to CI. When a job fails, identify which check failed and reproduce it
where supported.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
