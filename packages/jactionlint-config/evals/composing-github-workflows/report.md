---
spdx: (0BSD OR CC0-1.0)
title: composing-github-workflows evaluation
description: >-
  The first evaluation of the composing-github-workflows skill: a review by
  another vendor's model, two stages of paired output runs, and a trigger
  check.
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/jactionlint-config/evals/composing-github-workflows/report.md
   -
   -->

# composing-github-workflows evaluation

The skill's first evaluation, by the method of agentic-library's
`authoring-agent-skills`: a rough-observation stage on the cheaper model of
each client, a review by another vendor's model, a revision, and a second
stage on the same cases. The evaluation files stay here, outside the
published `skills/` directory.

## Method

- **Skill:** iteration 1 is the skill as `@chewygumxx/jactionlint-config`
  0.2.0 shipped it; iteration 2 is the revision this directory's commit
  ships with.
- **Cases:** three, with their prompts and the assertions frozen in
  `evals.json`: adding a deploy job after `standard`, setting up CI for a
  repository with none, and fixing ShellCheck findings in a workflow's
  `run:` script. Each ran in both arms, with the skill installed as a
  project skill and without it, in the jail of `run-eval.mjs`, with a fresh
  client profile.
- **Clients and models:** Claude Code 2.1.332 with `claude-haiku-5-5`, and
  Codex CLI 0.172.0 with `gpt-6-luna`, each at its default effort.
- **Grading:** blind, by `blind-grades.mjs`, one Codex grader per case.
- **Review:** Codex with `gpt-6.2-sol` at high effort, from the
  `review-brief.md` asset, on the skill at shared-config `ef6dc06` and
  chewygumxx/.github `8f94255` (v1.1.1).
- **Triggers:** six queries in `trigger-queries.json`, four that should load the
  skill and two near-misses, one run each per model on the revision, and a
  rerun of the missed ones on Claude Haiku.

## Results

Assertions passed, with the mean tokens and seconds of a run:

| Iteration | Arm | Claude Haiku | Codex Luna | Overall | Tokens | Seconds |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | with | 19/21 | 19/21 | 0.905 | 154,678 | 44 |
| 1 | without | 16/21 | 14/21 | 0.714 | 799,443 | 113 |
| 2 | with | 20/21 | 19/21 | 0.929 | 269,382 | 84 |
| 2 | without | 17/21 | 15/21 | 0.762 | 334,143 | 102 |

By case, iteration 2: adding a deploy job 17/18 with and 11/18 without;
setting up CI 14/14 and 12/14; fixing the scripts 8/10 and 9/10. Without
the skill, both models checked out the unsynced commit, persisted
credentials and reached for older action majors; setting up CI without it
spent up to 3.4 million tokens searching for how the other repositories do
it. Every run had status `ok`; none were excluded. `results.json` holds
each run's grades, tokens and duration.

Triggering on the revision: Codex loaded the skill for all four queries
that should load it, and for neither near-miss. Claude Haiku loaded it for
deploying, setting up CI and Dependabot, never for a near-miss, and never
for a request to fix a ShellCheck finding in a workflow, in one run of the
revised description and three of a sharper one, which was then dropped:
it treats that as a one-step task. jactionlint's `template-injection`
rule, in the `correctness` profile, reports the expression an unloaded run
leaves in the script, so the repository's lint catches what the skill would
have taught.

## Findings and fixes

- **The deploy example deployed after failed checks** (stage 1, one with
  run, and the review): `!cancelled()` dropped the implicit success gate.
  The example now gates on success, and the skill says when each status
  function applies.
- **The review's findings,** each reproduced before acting: a complete
  starter workflow with triggers; `check: true` needing one lockfile;
  managed repositories relying on their own `check`; offline jactionlint
  passing a misspelt remote input; implicit bash lacking `pipefail`;
  jactionlint not reporting SC2154; the `act` guard being the actor, not
  push access; and narrower gotchas. A reference, `shared-workflows.md`,
  now says which shared workflow or action to use and how to read its
  declaration, and chewygumxx/.github is vendored at `v1` for it.
- **Two bugs in chewygumxx/.github**, found by the review: `detect` gave a
  repository with only a composite action or Dependabot configuration no
  jactionlint run, and `lint-actions` did not supply the package a
  repository's own `.github/jactionlint.yaml` extends. Both are fixed in
  v1.1.2.

## Harness and case defects

- The first setting-up case had no mise configuration or lockfile, so a
  run reasonably chose `check: false`; iteration 2 gave it the template's.
- An assertion requiring `env:` for `github.head_ref` failed a run that
  used the runner's own `GITHUB_HEAD_REF`; iteration 2 accepted either.
- The grader failed one correct fix for leaving assignment right-hand
  sides unquoted, which bash does not split: the quoting assertion is too
  strict, and accounts for the fixing case's one with-arm loss to the
  without arm in iteration 2.

## Limitations

One run per case, arm and model at each stage, on small models only, at
default effort; the next stage would add runs and the medium and large
tiers. Triggers were sampled, not split into tuning and judging sets. The
transcripts, workspaces and grades are archived privately as
`composing-github-workflows-2026-12-12.tar.gz`, SHA-256
`0123e645364a346b8fbf813f15ee9bc30007b238c72781bcccf1142c510ef66d`.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
