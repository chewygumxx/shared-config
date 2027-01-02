---
name: vendoring-dependency-sources
description: >-
  Reads, adds and refreshes the source of a repository's tools and
  dependencies that @chewygumxx/vendor-source vendors into vendor/ at the
  versions the repository pins, such as hk, mise, usage, chezmoi and
  worktrunk, from GitHub archives that chezmoi caches. Use when you need
  how a tool actually behaves at the pinned version, when vendor/ is
  missing or stale, when the vendor lint step fails, or when vendoring
  another repository's source.
license: (0BSD OR CC0-1.0)
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/vendor-source/skills/vendoring-dependency-sources/SKILL.md
   -
   -->

# Vendoring dependency sources

`vendor/` holds the trees of the tools a repository runs, each at the
commit the tag of its pinned version named when it was locked, for agents
to read. Read the code, docs and tests there before guessing at a tool's
behaviour or fetching it from the web: they match what the repository
actually runs. Never edit `vendor/`, which git ignores.

## Where the sources come from

`cgxx-vendor` reads the `vendorSources` lists of the installed
packages' `package.json`, and of the repository's own:

```json
"vendorSources": [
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
vendor-source chezmoi, worktrunk-config worktrunk. A source of the
repository's own replaces a package's at the same path.

The lock, `.config/vendor.lock.toml`, is committed and
written, never edited. It records each source's commit and the URL,
SHA-256 and size of its GitHub archive, as chezmoi `archive` entries.

## Keep it current

- `mise install`, in a fresh clone or worktree, restores `vendor/` from
  the lock through the `setup:vendor` step, outside CI and unless
  `CGXX_VENDOR_SYNC=0`. A directory whose entry is unchanged is left
  alone. The archives are cached, for every worktree, in
  `~/.cache/cgxx-vendor`, so a restore of cached archives makes no
  request and works offline. A restore never changes the lock.
- `mise run vendor` updates the lock, locking only a source whose
  repository, ref or exclusions changed, then restores `vendor/`.
  `mise run vendor --bump` resolves every ref again, to move a floating
  tag such as `v7` to where it points now.
- After a pin changes, the `vendor` lint step fails until the lock is
  updated. Locking downloads the archive, so `mise run vendor` does it,
  not `mise run format`. Commit the lock.
- A failed restore leaves the directory as it was and names the cause.
  A cached archive whose SHA-256 differs from the lock's is downloaded
  again, once; should the host's own differ, as it would were GitHub to
  rebuild an archive, `mise run vendor --bump` measures it again, and the
  lock's diff shows the change for review.

## With no host

A restore downloads only what the cache lacks. Where GitHub is
unreachable, `bun run cgxx-vendor export <dir>` on a machine that has
restored copies the lock's archives to `<dir>`, named by their SHA-256;
`bun run cgxx-vendor import <dir>` on another caches them, refusing any
that differ from the lock, before its restore.

## Vendor something else

Add a source to the repository's `package.json` `vendorSources` list, then
run `mise run vendor`. Prefer a tag that follows a pin through `from` to a
fixed `ref`, so the source moves with the dependency. Only GitHub and
GitLab repositories can be vendored, as their archives are what the lock
records. `"excludePaths": ["docs/**"]`, globs from the source's root,
leaves paths out of its tree.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
