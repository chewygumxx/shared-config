---
name: vendoring-dependency-sources
description: >-
  Reads, adds and refreshes the source of a repository's tools and
  dependencies that @chewygumxx/vendir-config vendors into vendor/ at the
  versions the repository pins, such as hk, mise, usage, vendir and
  worktrunk. Use when you need how a tool actually behaves at the pinned
  version, when vendor/ is missing or stale, when the vendir lint step
  fails, or when vendoring another repository's source.
license: (0BSD OR CC0-1.0)
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/vendir-config/skills/vendoring-dependency-sources/SKILL.md
   -
   -->

# Vendoring dependency sources

`vendor/` holds shallow checkouts of the tools a repository runs, each at
the tag of the version it pins, for agents to read. Read the code, docs
and tests there before guessing at a tool's behaviour or fetching it from
the web: they match what the repository actually runs. Never edit
`vendor/`, which git ignores.

## Where the sources come from

`.config/vendir.yml` is written, not edited. `cgxx-vendir` composes it
from the `vendir` lists of the installed packages' `package.json`, and of
the repository's own:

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

`from` gives `{version}`: `mise:<tool>` the version mise pins,
`mise` mise's own `min_version`, and `npm:<package>` the version
installed. Each configuration package declares the sources of the tools
it configures: hk-config hk, mise-tasks-config mise and usage,
vendir-config vendir, worktrunk-config worktrunk. A source of the
repository's own replaces a package's at the same path.

## Keep it current

- `mise install`, in a fresh clone or worktree, syncs `vendor/` through
  the `setup:vendir` step, outside CI and unless `CGXX_VENDIR_SYNC=0`.
  Each source syncs again only when its entry changes. A fresh clone or
  worktree, with the committed lock but no `vendor/`, is first restored
  at the commits the lock records, so a floating tag that has moved since
  leaves the lock unchanged.
- `mise run vendir` writes `.config/vendir.yml`, syncs `vendor/` and
  formats the lock, `.config/vendir.lock.yml`, which records each
  checkout's commit. Add `--verbose` to see vendir's output.
- Where `git-mirror` is on `PATH`, the sync takes each source's tag from
  its mirror in `~/.cache/git/mirror/` when it can, and from the host
  otherwise; `CGXX_VENDIR_MIRROR=0` turns that off. The result, and the
  lock, are the same either way.
- After a pin changes, the `vendir` lint step fails until the file is
  rewritten: `mise run format` rewrites it. Commit `.config/vendir.yml`
  and the lock.

## Vendor something else

Add a source to the repository's `package.json` `vendir` list, then run
`mise run vendir`. Prefer a tag that follows a pin through `from` to a
fixed `ref`, so the source moves with the dependency.

When the sync fails with `Unable to resolve symlink`, the source commits
a link vendir cannot follow, usually into a `node_modules/` the checkout
lacks, such as another chewygumxx repository's `.config/mise/conf.d/`
links. Give the source `"excludePaths": [".config/mise/conf.d/**"]`,
vendir's globs of the paths to leave out.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
