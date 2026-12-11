<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/agentic-library/skills/authoring-agent-skills/references/releasing.md
   -
   -->

# Releasing a skill

A released skill is a dependency: projects install it, pin it, and take
its updates without reading them. Release it as code, through the
channel its users install from.

## Channels

| Users install it from | A release is | Read |
| --- | --- | --- |
| A git repository, by the `skills` CLI | A commit or tag on its default branch; consumers pin a ref | This page |
| npm, in the package of the tool it serves | A version of that package | This page, then [Shipping with a package](#shipping-with-a-package) |
| claude.ai | An uploaded ZIP, enabled per person or provisioned for an organisation | [Clients](./clients.md) |
| The Claude API | A new version of the skill, uploaded whole | [Clients](./clients.md) |
| A Claude Code or Codex plugin | A plugin version in its marketplace | Each client's plugin documentation |

A skill may go out through several; each has its own way to break, so
release and check each one.

## Before the first release

- **The name is permanent.** Installers record it, other skills and
  documents link to it, and a registry such as npm will not hand a
  published name back. Renaming later means a new package beside a
  deprecated old one.
- **Choose public or private,** and keep a private skill out of
  whatever publishes, so it cannot leak by a later mistake.
- **Start below `1.0.0`.** Until evaluations show the skill stable, a
  `0.x` version promises users nothing, so every change can be made.
  Below `0.1.0`, a caret range pins one version, so consumers update by
  hand until the skill reaches `0.1.0`.

## Versions follow what users see

Type each change by what it does for the skill's users, never by the
file it touches: `SKILL.md` and its scripts are the skill's code.

| Change | Conventional commit | Bump at `1.x` | Bump at `0.x` |
| --- | --- | --- | --- |
| New guidance, script or behaviour | `feat` | minor | minor, or patch if configured |
| Wrong or misleading guidance corrected | `fix` | patch | patch |
| Guidance removed, or behaviour users rely on changed | `feat!` or `fix!` | major | minor |
| Anything users never see | `docs`, `refactor`, `build`, ... | none | none |

Release tools differ below `1.0.0`; release-please's
`bump-minor-pre-major` and `bump-patch-for-minor-pre-major` give the
last column's patch and minor.

Find the repository's release mechanism, and give it the input it
reads. Commit-driven tools, such as release-please and semantic-release,
take the version and the release notes from these commits, so:

- **Keep one skill's change to one commit,** its message written for
  that skill's users.
- **Do not squash** a branch whose commits become release notes: merge
  or rebase it.
- **Resync lockfiles in the same commit** as the change that alters a
  skill's content, as a frozen install in CI rejects a stale hash: the
  `skills` CLI's `skills-lock.json`, for one.

Changesets reads none of this: a contributor declares each release in a
file under `.changeset/`, its bump and its note, and commit types do
nothing. In such a repository, add the changeset with the change.

## Publishing

- **Publish from CI,** with short-lived credentials (npm's trusted
  publishing by OIDC) and provenance tying each version to the run that
  built it. A first version may need publishing by hand, before a
  trusted publisher can be configured; publish it without provenance,
  which only CI can attest, and let CI publish every later one.
- **Check the exact version** after a release: the registry shows it,
  with provenance, not just a green run. A registry takes minutes to
  show a new version, so poll before concluding it failed.
- **Correct, never remove:** deprecate a broken version and release a
  fix, as consumers may already pin it.

## Shipping with a package

A skill about one package's tool, its configuration or its commands,
belongs in that package, not in a package of its own: it then changes,
versions and releases with what it describes, and its users already
depend on it.

- **Keep it in the package's `skills/<name>/`,** and add `skills` to the
  package's published `files`.
- **Consumers link it with `skills experimental_sync`,** which finds the
  skills of every installed dependency and records them in
  `skills-lock.json`; run it on every install, as a `prepare` script or a
  setup task, so the lockfile pins the skill with the package.
- **A package that only collects others** can list them in a `skills`
  field of its `package.json`, as `npm:<package>`, so that installing the
  collection links its members' skills too. Its own `skills/` suits a
  skill that spans its members.
- **Type and scope its commits as the package's own,** since a release of
  the package is the skill's release.

A skill that serves no package, such as one about the user's own
machine or agents, belongs with whatever configures that instead, such
as a dotfiles repository.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
