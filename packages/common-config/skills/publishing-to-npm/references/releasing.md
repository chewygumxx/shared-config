<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/common-config/skills/publishing-to-npm/references/releasing.md
   -
   -->

# Releasing

What starts `publish.yaml` decides how a release is cut. Find which one
the repository uses before cutting one: the workflow's `on:` says.

## A pushed tag

`on: push: tags: ["v*"]`. The person, or an agent they ask, releases:

```sh
npm version <patch|minor|major> --no-git-tag-version   # or edit "version"
git commit -am "chore: Release <version>"
git tag -a v<version> -m v<version>
git push origin <default branch>
git push origin v<version>
```

- Push the branch before the tag, so the tagged commit is already on it
  when the workflow checks it out.
- Tag the release commit, never an earlier one: the workflow refuses a
  tag that disagrees with `package.json`.
- Anything else that embeds the version, such as a snapshot or a
  generated file naming the generator's version, changes with the bump:
  run the tests before tagging, as a pre-commit hook that runs them
  refuses the release commit otherwise.

## A GitHub release from release-please

`on: release: types: [published]`. release-please reads the
conventional commits since the last release, keeps a release pull
request open that bumps `version`, and publishes a GitHub release when
it merges; that release starts `publish.yaml`. Releasing is merging that
pull request.

- **The version follows the commits.** `feat` bumps the minor, `fix` the
  patch, a breaking change the major; below `1.0.0`,
  `bump-minor-pre-major` makes a breaking change bump the minor. A
  `docs`, `refactor`, `build` or `chore` commit releases nothing, unless
  its body says `Release-As: <version>`, which also sets the version.
- **It needs a GitHub App's token, or a person's.** Events made with
  `GITHUB_TOKEN` start no further workflow: a release it made would
  never start `publish.yaml`, nor its pull request's commits CI. Mint
  the App's token in the workflow with `actions/create-github-app-token`,
  from a client ID variable and a private key secret.
- **Lockfiles may need a refresh** on the release branch, when a
  lockfile records the package's own version, as a frozen install in CI
  then rejects it.
- **Tags.** `include-v-in-tag: false` tags `1.2.3`, not `v1.2.3`;
  the workflow's version check must strip what the tag adds.
- **Bootstrapping.** Without a release or tag to count from,
  release-please walks back up to 500 commits, counting each releasable
  one; set `bootstrap-sha` to the default branch's tip before adding it,
  or make the first release by hand, to start it where intended.

## Moving a hand-tagged repository to release-please

Its existing `v<version>` tags satisfy release-please only if its
configuration tags the same way (`include-v-in-tag: true`); otherwise
give it `bootstrap-sha`. Change `publish.yaml`'s trigger in the same
change, or both a tag and a release would start it.

<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->
