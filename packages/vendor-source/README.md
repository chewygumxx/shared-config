<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/vendor-source/README.md
   -
   -->

# @chewygumxx/vendor-source

Vendors the source of a repository's tools and dependencies into
`vendor/`, each at the tag of the version the repository pins, for agents
to read. Each source comes as its GitHub or GitLab archive at a locked
commit, which [chezmoi](https://www.chezmoi.io/) downloads, verifies and
caches. It succeeds `@chewygumxx/vendir-config`, which took Git checkouts
with [vendir](https://carvel.dev/vendir/) and then, from 0.5.0, the same
archives.

`cgxx-vendor` reads the sources from the `vendorSources` lists in the
`package.json` of every installed package, and of the repository itself;
a package's `vendir` list, which @chewygumxx/vendir-config read, counts
the same:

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

`from` gives `{version}`: `mise:<tool>` the version mise pins, `mise` the
newest `min_version` of the repository's own mise configuration, and
`npm:<package>` the installed version. A global mise configuration does not
count, so the lock comes out the same on every machine and in CI. A source
of the repository's own replaces a package's at the same path. Each
configuration package declares the sources of the tools it configures.
`excludePaths`, globs from the source's root, leaves paths out of its
tree.

## The lock

`.config/vendor.lock.toml` is committed, and written only by an explicit
update. It holds one chezmoi `archive` entry per directory of `vendor/`,
as a `.chezmoiexternal.toml` would: the URL of the archive of the commit
the source's ref resolved to, its SHA-256 and size, and the source's
repository, ref and commit, which chezmoi ignores. It lies outside any
directory named `vendor`, which a repository's `.gitignore` may ignore
wherever it is.

| Command | Does |
| --- | --- |
| `cgxx-vendor update` | locks each source that changed, and keeps the rest |
| `cgxx-vendor update --bump` | locks every source again |
| `cgxx-vendor restore` | makes `vendor/` match the lock |
| `cgxx-vendor check` | fails, offline, if the lock is out of date |
| `cgxx-vendor sync` | updates, then restores |
| `cgxx-vendor export <dir>` | copies the lock's cached archives to a store |
| `cgxx-vendor import <dir>` | caches the lock's archives from a store |

An update locks a source whose repository, ref or exclusions changed: it
resolves the ref to a commit and downloads the archive to measure it.
`--bump` does so for every source, moving a floating tag such as `v7`.

A restore leaves alone each directory whose entry is unchanged since it
last restored it. It extracts any other with chezmoi, isolated from the
user's own configuration, state and source, into a staging directory
beside it, refuses a tree holding a link that leaves it, and swaps the
tree in whole, so a failure leaves the previous tree as it was. A cached
archive whose checksum differs from the lock's is downloaded again, once;
should the host's own differ, `update --bump` measures it again. It
removes a directory the lock no longer names. Every worktree shares
chezmoi's cache,
`${XDG_CACHE_HOME:-~/.cache}/cgxx-vendor`, or `CGXX_VENDOR_CACHE`, which
keeps each archive for good: a restore whose archives are cached makes no
request, and works offline. Restores running at once wait for one another
on each archive, so it downloads once.

A first update of a repository that used vendir takes each source's commit
from `.config/vendir.lock.yml`, so the tree is the one vendir had checked
out, then deletes `.config/vendir.yml` and its lock.

## Recovery and retention

A restore needs the host only for an archive the cache lacks. To restore
where GitHub is unreachable, such as on a second machine, export the
archives where they are cached, carry the directory over by any means,
and import them there before restoring:

```sh
cgxx-vendor export /media/store    # where vendor/ restored
cgxx-vendor import /media/store    # on the other machine, then
cgxx-vendor restore
```

The store names each archive by its SHA-256, so one directory serves
every repository's lock, and an import refuses a file whose bytes differ
from the lock's checksum. The cache keeps every archive it has held, for
every worktree, and nothing evicts one; delete the cache directory to
reclaim its space, and the next restore downloads what its lock needs.

## Usage

```sh
bun add --dev --exact @chewygumxx/vendor-source
ln -s ../../../node_modules/@chewygumxx/vendor-source/tasks.toml .config/mise/conf.d/70-cgxx-vendor.toml
```

`tasks.toml` pins chezmoi and adds two tasks to those of
[`@chewygumxx/mise-tasks-config`](./../mise-tasks-config): `vendor`, which
syncs, taking `--bump`, and `setup:vendor`, which restores on every
`setup` outside CI, so a fresh clone or worktree has the source.
`CGXX_VENDOR_SYNC=0` skips it. hk-config's `vendor` step checks the lock;
locking a source downloads it, so `mise run vendor`, not `mise run format`,
rewrites it. Ignore `vendor/` in git, and commit the lock.

## From vendir-config

1. Replace the dependency: `bun remove @chewygumxx/vendir-config`, then
   add this package, or take it through `@chewygumxx/build-config`.
2. Link `tasks.toml` as `.config/mise/conf.d/70-cgxx-vendor.toml` in
   place of `70-cgxx-vendir.toml`.
3. Rename the repository's `vendir` list in `package.json` to
   `vendorSources`, the `vendir` and `setup:vendir` tasks it names to
   `vendor` and `setup:vendor`, and `CGXX_VENDIR_SYNC` and
   `CGXX_VENDIR_CACHE` to `CGXX_VENDOR_SYNC` and `CGXX_VENDOR_CACHE`.
4. Run `mise run vendor`. A lock at `.config/vendor.lock.toml` stays as it
   is; a repository still on vendir keeps the commits
   `.config/vendir.lock.yml` records, and the update deletes vendir's
   files. Commit the result.

The `vendoring-dependency-sources` skill, under `skills/`, explains this to
an agent.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
