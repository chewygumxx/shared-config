---
name: scaffolding-with-create-repo
description: >-
  Creates a GitHub repository with @chewygumxx/create-repo
  (`bun create @chewygumxx/repo`) from its standard, typescript or
  cloudflare template, non-interactively, with the GitHub Apps' keys it
  sets as secrets, and checks the result. Use when asked to create or
  scaffold a chewygumxx repository, to choose a template or its flags, or
  when a creation stops partway or the new repository's first CI run
  fails.
license: (0BSD OR CC0-1.0)
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/create-repo/skills/scaffolding-with-create-repo/SKILL.md
   -
   -->

# Scaffolding with create-repo

`create-repo` copies a template, runs `mise install` in it, rewrites its
identity, formats it and commits once `mise run check --all` passes. Only
then does it create the GitHub repository, set each GitHub App's client
ID variable and private key secret, and push. A failure before that
leaves nothing on GitHub, and the directory for inspection.

## Create one

Confirm the name, owner and visibility with the person first: a created
repository is public by default. Without a terminal every answer is a
flag, and `--yes` is required:

```sh
bun create @chewygumxx/repo my-tool \
    --template typescript --with '' \
    --description 'Prints the weather for a city.' \
    --topics cli,weather --scopes 'api,cli:Command Line' \
    --private --yes
```

| Template | For |
| --- | --- |
| `standard` (default) | Any repository |
| `typescript` | A Bun library or CLI in TypeScript, run without a build |
| `typescript --with publish` | The same, built to `dist/`, published to npm as `@<owner>/<name>` |
| `cloudflare` | A Worker, tested in the Workers runtime, with a deploy workflow |

- **Always pass `--with`** for `typescript`: `''` for a private package,
  `publish` for a published one.
- **`--dry-run`** does everything locally and prints the GitHub commands.
- **The latest version runs.** bunx can serve a cached older version for
  hours after a release, so create-repo asks npm first and, when it is
  behind, says so and runs the latest in its place. If npm cannot answer
  it warns and goes on. A repository's first commit names the version
  that made it.
- **Scopes** are the repository's commit scopes, `name` or
  `name:Full Name`.

## The Apps' keys

The new repository's metadata sync runs as the metadata App, and Release
Please as the Release Please App; each needs its private key as a secret.
`~/.config/chewygumxx/create-repo.env` normally names a command for each,
in `CREATE_REPO_METADATA_KEY_COMMAND` and
`CREATE_REPO_RELEASE_PLEASE_KEY_COMMAND`. Without a key it stops before
anything is created. `--no-metadata` and `--no-release` skip an App; its
workflow then stays skipped until the variable and secret are set. Never
print a key or pass it on a command line.

## After it runs

- Watch the first CI run: `gh run watch` in the new directory.
- A run that stopped leaves the directory: fix what it reports there, or
  remove it and run again. If the repository exists on GitHub, the error
  lists the commands that remain.
- A new `typescript --with publish` package publishes from its first
  release, once its first version is on npm and npm trusts its
  `publish.yaml`: see its README.
- The repository starts under `(0BSD OR CC0-1.0)`, its contributors
  holding the copyright, declared in `REUSE.toml`, `LICENSES/` and
  `LICENSE`. For a different licence, change all three and `package.json`
  together, and for a different holder `REUSE.toml`; `mise run lint` runs
  `reuse lint` over them.

Keeping the new repository working afterwards, its pins, hooks and CI,
is for the skills its own packages ship; consult them, if installed.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
