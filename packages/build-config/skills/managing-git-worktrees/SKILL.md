---
name: managing-git-worktrees
description: >-
  Makes git worktrees that come out whole, with the dependencies, git
  hooks, skills and ignored files the main checkout has, then checks,
  repairs and removes them. Use when creating, entering, checking,
  repairing or removing a git worktree, or when a worktree lacks
  dependencies, git hooks, skills or ignored files such as .env that the
  main checkout has.
license: (0BSD OR CC0-1.0)
---

<!--
   -
   - ~chewygumxx/shared-config.git
   - ::: :/packages/build-config/skills/managing-git-worktrees/SKILL.md
   -
   -->

# Managing git worktrees

A new worktree holds only what git tracks. Everything else the main
checkout has, the dependencies, git hooks, linked skills and ignored
files, is missing until something brings it. Here is how a worktree is
made so that it comes out whole, then checked, repaired and removed.

## Making one

Take the first of these that applies:

1. The repository's instructions name a tool or a place: use it. They
   win over any general skill that says otherwise, such as one that
   makes a `.worktrees/` directory.
2. The repository configures a tool, as `.config/wt.toml` does worktrunk:
   use that tool, consulting its skill, if installed, for its commands.
3. The user's own tooling is at hand, such as a worktree manager, your
   client's worktree or your multiplexer's: use it. Where such a tool
   puts worktrees is its own setting; leave the path to it.
4. None of these: run `git worktree add` at a path the user gives or
   agrees to.

For a subagent, make its worktree first, without entering it, and name
the path in its prompt. Claude Code's Agent
tool with `isolation: "worktree"` makes a throwaway `agent-<id>` branch
instead, for work you do not mean to keep on a named branch.

## What sets one up

Find what the repository declares, as a worktree made by any tool then
comes out whole:

- A `post-checkout` hook, such as a step in `hk.pkl` or
  `.husky/post-checkout`: git runs it in a new worktree with the null
  commit as its first argument, so it can install dependencies, which
  also brings back the git hooks and skills that install links.
- `.worktreeinclude`, gitignore patterns of ignored files for Claude
  Code to copy from the main checkout, which worktree tools may read too.
- A worktree tool's own hooks, such as worktrunk's in `.config/wt.toml`
  and the user's configuration, which run only for that tool's commands
  and the clients it serves.

Where none of these covers something the main checkout has, the worktree
goes without it until you bring it by hand. Say so to the user: a hook
or an include line would fix it for every worktree after this one.

## Checking one

Compare it with the main checkout, as the checks that matter depend on
the repository:

- Dependencies are installed: `node_modules`, a Python environment or the like.
- Git hooks run: git shares `.git/hooks` and the hooks set in its config,
  as hk installs them, across worktrees, but a hooks directory generated
  by install, such as `.husky/_`, is per worktree. Without it, nothing is
  linted at commit.
- `ls .claude/skills .agents/skills` lists what the main checkout's do.
- The repository's own test command passes.

## Repairing one

From inside the worktree, run the repository's install command, then
whichever copy of ignored files applies, such as the worktree tool's
own, which copies from the main checkout whichever branch it is on.

## What differs in a worktree

- Ignored files, such as a `settings.local.json`, are the worktree's
  own. The user's permissions in the main checkout's file do not come
  with it unless it is copied.
- Anything keyed on the checkout's path, such as a client's memory or
  history, may treat the worktree as another project.

## Probing

To try a hook or a copy, add a throwaway worktree in a scratch directory
with `git worktree add`, not a worktree tool, whose user hooks may have
side effects, such as opening a pane. Remove it with `git worktree remove`;
`--force` only on a probe whose changes are your own.

## Removing one

Once the branch is merged or abandoned, remove the worktree with the
tool that made it, as its skill, if installed, says, and
`git worktree remove` for one git made. Look for
uncommitted work first, as a forced removal destroys it.
