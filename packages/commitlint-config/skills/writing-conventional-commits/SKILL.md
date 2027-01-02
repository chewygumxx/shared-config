---
name: writing-conventional-commits
description: >-
  Writes commit messages that pass @chewygumxx/commitlint-config and drive
  Release Please: the shared types, a repository's scopes, the 50
  character header and 72 character body, breaking changes, and the
  Release-As footer that chooses a version. Use when committing in a
  chewygumxx repository, when the commit-msg hook rejects a message, when
  adding a commit scope, or when a release needs a particular version.
license: (0BSD OR CC0-1.0)
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/commitlint-config/skills/writing-conventional-commits/SKILL.md
   -
   -->

# Writing Conventional Commits

Commit granularly, as you work: one change per commit, with a single-line
message unless the change needs explaining. The commit-msg hook runs
`mise run commit:lint` on every message; `mise run commit` composes one
interactively, and `mise run commit:rules` prints this repository's types,
scopes and limits.

```text
type(scope): Subject in sentence case

An optional body, wrapped so no line passes 72 characters, saying
why rather than what.
```

- **The header is at most 50 characters**, scope included. Count before
  committing; shorten the subject rather than the scope.
- **The type** is one of `feat`, `fix`, `chore`, `docs`, `build`, `test`,
  `style`, `ci`, `perf`, `ai`, `tweak`, `refactor`, `revert` and
  `release`. `build` covers the development environment and tooling,
  `ai` agent assets and `AGENTS.md`.
- **The scope** is optional, and when given must be one the repository's
  `.commitlintrc.mts` lists; a monorepo's scopes name its packages.
  Several scopes join with `/`: `feat(hk/mise): ...`.
- **The subject** starts with a capital and has no full stop.

## Releases follow from the messages

Release Please reads the commits since the last release: `feat` proposes
a minor version, `fix` a patch, and a breaking change a major. Below 1.0,
with `bump-minor-pre-major` as these repositories set it, a breaking
change proposes a minor version. Which other types release is the
repository's choice, by its `changelog-sections`: shared-config's lists
`docs` and `ai` too, proposing a patch, as they change what a package
publishes, its README and skills included. There, classify any change to
published content, a skill's text included, as `feat`, `fix`, `docs` or
`ai`. The remaining types release nothing on their own. In a monorepo, a
commit belongs to the packages whose files it touches.

Mark a breaking change with `!` after the type or scope, a footer, or
both:

```text
feat(mise)!: Ship the standard tasks themselves

BREAKING CHANGE: cgxx:vendor and its setup moved to vendor-source.
```

To propose a particular version, add a `Release-As: 2.0.0` footer, or run
`mise run release:as 2.0.0`, which commits one. An empty commit belongs
to every package, so for one package of a monorepo stage a change under
it and run `mise run release:as 2.0.0 packages/x -m "<header>"`.

## Add a scope

Add it to the `scopes` that `.commitlintrc.mts` passes to `defineConfig`;
the rules and the commit prompt both read them:

```ts
const config = defineConfig({
    scopes: [{ name: "api", fullName: "API", description: "The HTTP API" }],
});
```

Dependabot's own messages are exempt from the limits.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
