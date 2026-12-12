<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/common-config/skills/publishing-to-npm/references/trusted-publishing.md
   -
   -->

# Trusted publishing

npm exchanges a CI job's OIDC token for a short-lived credential, good
only for the repository and workflow file the publisher names. Nothing
long-lived exists to leak, and npm signs a provenance statement naming
the run that built each version. The registry moves faster than the
CLI's help: where they disagree, believe `npm trust list` and the
package's settings page.

## Contents

- [What it needs](#what-it-needs)
- [The first version, by hand](#the-first-version-by-hand)
- [The publisher](#the-publisher)
- [The 2-day window](#the-2-day-window)
- [Settings worth having](#settings-worth-having)
- [After a publish](#after-a-publish)

## What it needs

- npm 11.5.1 or later and Node 22.14 or later in the job, which do the
  exchange and the signing. Node 24 ships one; check `npm --version` in
  the log if in doubt. A Bun repository still publishes with npm.
- A GitHub-hosted runner, not a self-hosted one.
- `permissions: id-token: write` on the publishing job, and nothing it
  does not need, as it holds the credential.
- `repository.url` in `package.json` matching the repository the
  publisher names, and, if the publisher names a GitHub environment, the
  job running in it.
- For provenance, a public repository and a public package; without
  either, npm publishes with none.
- The package already on npm: a publisher is set on an existing
  package, so its first version is published by hand.

## The first version, by hand

```sh
npm whoami || npm login
npm publish --provenance=false
```

The person logs in, with their 2FA: in Claude Code, `! npm login` runs
it in the session. Never ask for a token or a password. The flag is
needed only while `publishConfig.provenance` is `true`: outside CI there
is no provider to attest the build, and npm fails with `EUSAGE`,
"Automatic provenance generation not supported for provider: null",
publishing nothing. A command-line flag outranks `publishConfig`. This
version carries no provenance; every one from CI does.

## The publisher

Make it in the same login, with npm 11.15 or later; there is no need for
the person to open npmjs.com:

```sh
npm trust github '<package>' --repo '<owner>/<repo>' \
    --file publish.yaml --allow-publish --yes
npm trust list '<package>'
npm logout
```

It needs write access to the package, 2FA on the account, and a login
that is not a token bypassing 2FA. Log out as soon as it is made.

- **What it allows.** Every publisher allows `npm stage publish`, which
  holds a version until it is approved on npmjs.com with 2FA, or by
  `npm stage approve`; `npm trust list` shows `stage publish` even when
  only `--allow-publish` was asked for. `npm publish`, live at once, is
  allowed only with `--allow-publish`. The workflow's command must be
  one it allows, or the exchange fails.
- **`--file`** is the workflow's file name alone, such as
  `publish.yaml`, not its path. Renaming the file breaks the trust.
- **How many.** npm allows several per package; one workflow publishing
  every version is simpler to reason about.
- **Naming the package.** `npm trust list` with no package reads the
  current directory's `package.json`.
- **Removing one:** `npm trust revoke '<package>' --id=<id>`, the id
  from `npm trust list`.

## The 2-day window

A new publisher must publish once within 2 days, or it expires and can
be neither used nor edited: revoke it, make it again, and publish within
the new window. So release the next version through CI soon after making
it, even a patch with no user-facing change; a version can never be
published twice, so validating always takes a new one.

## Settings worth having

- The package's Publishing access: require 2FA and disallow tokens that
  bypass it. Trusted publishers are unaffected, and npm is restricting
  bypass tokens anyway.
- The repository's immutable releases, if it releases through GitHub
  releases: a published release's tag and assets cannot then change.

## After a publish

The run's log shows `Signed provenance statement`, a Sigstore
transparency log entry, then `+ <package>@<version>` once npm took it.
npm then processes the version for a few minutes, during which
`npm view` answers 404: poll with a bound, as `scripts/npm-release.mjs
verify` does, rather than conclude from the first miss.

A green run does not prove a publish, nor a failed job its absence: the
upload can land before a later step fails. Ask the registry for the
exact version first. Not there, re-run the job, which publishes from the
same commit; there, compare its provenance's source commit with the
tag's before trusting it.

`npm audit signatures`, in a project that installs the version, checks
its registry signature and provenance attestation.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
