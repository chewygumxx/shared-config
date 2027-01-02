<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/tombi-config/README.md
   -
   -->

# @chewygumxx/tombi-config

Personal configuration of tombi, the TOML formatter and linter:

- TOML v1.1.0
- four-space indentation
- one space inside array brackets
- aligned `=` signs and trailing comments
- a space, not `T`, between date and time
- mise lock's pipx sidecars, under `.config/mise/locks/` and
  `.mise/locks/` at any depth, left alone.

## Usage

```sh
bun add --dev @chewygumxx/tombi-config
```

Extend it from the repository's `tombi.toml` or `.config/tombi.toml`. This
needs tombi 1.11.0 or later. Paths in `.config/tombi.toml` resolve from the
repository root; in `tombi.toml`, from the file's own directory.

```toml
extends = [ "node_modules/@chewygumxx/tombi-config/tombi.toml" ]

[files]
exclude = [ "**/.config/mise/locks/**", "**/.mise/locks/**" ]
```

`extends` takes no `[files]` from this file, so a repository's own file
names the excludes itself. `mise lock` writes a `pyproject.toml` and a
`uv.lock` there for each pipx tool and records their digests, which a
reformat would break. [`@chewygumxx/hk-config`](./../hk-config)'s
`tombi_config` step fails a configuration that leaves them out.

## Extending

The local configuration is applied after the house style: tables merge, and
local values win.

```toml
extends = [ "node_modules/@chewygumxx/tombi-config/tombi.toml" ]

[files]
exclude = [ "**/.config/mise/locks/**", "**/.mise/locks/**" ]

[format.rules]
line-width = 100
```

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
