---
ctime: 2026-11-29
mtime: 2026-12-26
spdx: (0BSD OR CC0-1.0)
title: "@chewygumxx/vendir-config"
description: >-
  vendir tasks that vendor the source of chewygumxx repositories' tools
  into vendor/ for agents, at the versions the repositories pin.
tags:
  - npm
  - config
  - vendir
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/vendir-config/README.md
   -
   -->

# @chewygumxx/vendir-config

Vendors the source of a repository's tools and dependencies into
`vendor/` with [vendir](https://carvel.dev/vendir/), each at the tag of the
version the repository pins, for agents to read.

`cgxx-vendir` composes `.config/vendir.yml` from the `vendir` lists in the
`package.json` of every installed package, and of the repository itself:

```json
"vendir": [
    {
        "path": "hk",
        "git": "https://github.com/jdx/hk",
        "ref": "v{version}",
        "from": "mise:hk"
    }
]
```

`from` gives `{version}`: `mise:<tool>` the version mise pins, `mise` the
newest `min_version` of the repository's own mise configuration, and
`npm:<package>` the installed version. A global mise configuration does not
count, so the file comes out the same on every machine and in CI. A source of
the repository's own replaces a package's at the same path. Each
configuration package declares the sources of the tools it configures.

`excludePaths`, as vendir has it, leaves paths out of a checkout. vendir
refuses a link it cannot resolve, so a repository that commits links into
its own `node_modules/`, such as the `conf.d/` links of a chewygumxx
repository, needs them left out:

```json
{
    "path": "dotfiles",
    "git": "https://github.com/chewygumxx/dotfiles",
    "ref": "main",
    "excludePaths": [".config/mise/conf.d/**"]
}
```

| Command | Does |
| --- | --- |
| `cgxx-vendir generate` | writes `.config/vendir.yml`, keeping its leading comments |
| `cgxx-vendir check` | fails if `.config/vendir.yml` is out of date |
| `cgxx-vendir sync` | generates, then syncs `vendor/` and formats the lock |

## Usage

```sh
bun add --dev --exact @chewygumxx/vendir-config
ln -s ../../../node_modules/@chewygumxx/vendir-config/tasks.toml .config/mise/conf.d/70-cgxx-vendir.toml
```

`tasks.toml` pins vendir and adds two tasks to those of
[`@chewygumxx/mise-tasks-config`](./../mise-tasks-config): `vendir`, which
syncs, and `setup:vendir`, which syncs on every `setup` outside CI, so a
fresh clone or worktree has the source. `CGXX_VENDIR_SYNC=0` skips it.
A fresh checkout, which has the committed lock but no `vendor/`, is first
restored at the commits the lock records, then synced lazily, so a
floating tag such as `v7` that has moved since leaves the lock unchanged.
hk-config's `vendir` step checks the file, and `mise run format` rewrites
it. Ignore `vendor/` in git, and commit `.config/vendir.yml` and
`.config/vendir.lock.yml`.

## Mirrors

Where `git-mirror`, from
[chewygumxx/dotfiles](https://github.com/chewygumxx/dotfiles), is on
`PATH`, `cgxx-vendir sync` first asks it for a pinned mirror of each
source holding the source's tag, then rewrites, in vendir's environment
alone, the URL of each source whose mirror holds it to that mirror. vendir
then fetches the tag locally rather than from the host. The lock records
commits, not URLs, so it is the same either way, and a source with no
mirror, such as one on another host or at a branch, fetches as before. A
sync that fails from the mirrors runs again from the hosts.
`CGXX_VENDIR_MIRROR=0` turns this off; CI, with no `git-mirror`, never has
it.

The `vendoring-dependency-sources` skill, under `skills/`, explains this to
an agent.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
