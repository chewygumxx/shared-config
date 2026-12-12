<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/mise-tasks-config/skills/configuring-mise-tasks/references/remote-tasks.md
   -
   -->

# Remote tasks

The one exception to TOML-only tasks: `act`, and any CI task that depends on
a remote script referenced by a tag. Such a task names the script as its
`file`, in `other.task.toml`, or extends the package's template that does,
as the shipped `act` extends `cgxx:act`:

```toml
[act]
description = "Run CI locally"
file        = "git::https://<host>/<owner>/<repo>.git//<path>?ref=<tag>"
```

`git::` file tasks need mise's `experimental` setting. Hooks never call a
remote task.

mise keeps its first copy of the script until `mise cache clear`, keyed by
the URL and `ref`, so a moved tag such as `v1` is not fetched again by
itself. `mise run --no-cache act` runs a fresh copy that once and leaves the
cached copy as it was; `mise cache clear` replaces that, and
`MISE_TASK_REMOTE_NO_CACHE=1` (the `task.remote_no_cache` setting) fetches
it on every run. The shipped task passes neither, so a run needs no
network for the script; do not wrap it in one that does.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
