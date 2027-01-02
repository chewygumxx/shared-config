#!/usr/bin/env bun
// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/hk-config/bin/cgxx-lint-tombi.js
//
//

// @ts-check

// Usage: cgxx-lint-tombi [<dir>]
//
// Fails when the repository in <dir>, the current directory by default, has
// a tombi configuration of its own that leaves mise's lock sidecars to
// tombi. tombi reads a repository's `.tombi.toml`, `tombi.toml`,
// `.config/tombi.toml` or `pyproject.toml`'s `[tool.tombi]` in place of the
// shared @chewygumxx/tombi-config, and `extends` brings none of its
// `[files]`, so each must exclude the sidecars itself. `mise lock` writes a
// `pyproject.toml` for each pipx tool under `.config/mise/locks/` or
// `.mise/locks/`, and records its digest: tombi would reformat it, and the
// lock would no longer match. Each exclude pattern is tried against those
// directories at the root and against each sidecar Git tracks, which may
// sit in a nested root's.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] ?? ".";

/** The patterns to add, as @chewygumxx/tombi-config's `[files]` has them. */
const wanted = ["**/.config/mise/locks/**", "**/.mise/locks/**"];

/** Sidecars that may exist: one under each directory mise writes them to. */
const probes = [
    ".config/mise/locks/pipx-tool/1.0.0/pyproject.toml",
    ".mise/locks/pipx-tool/1.0.0/pyproject.toml",
];

const tracked = spawnSync(
    "git",
    [
        "ls-files",
        "-z",
        "--",
        ":(glob)**/.config/mise/locks/**/*.toml",
        ":(glob)**/.mise/locks/**/*.toml",
    ],
    { cwd: dir, encoding: "utf8" },
);
if (tracked.status === 0) {
    probes.push(...tracked.stdout.split("\0").filter(Boolean));
}

/**
 * The `[files]` table of each configuration the repository keeps, by file.
 * @returns {Array<[string, unknown]>}
 */
function configurations() {
    /** @type {Array<[string, unknown]>} */
    const found = [];
    for (const name of [".tombi.toml", "tombi.toml", ".config/tombi.toml"]) {
        const path = join(dir, name);
        if (existsSync(path)) {
            found.push([name, parse(path)?.files]);
        }
    }
    const pyproject = join(dir, "pyproject.toml");
    if (existsSync(pyproject)) {
        const tool = /** @type {{tombi?: {files?: unknown}} | undefined} */ (
            parse(pyproject)?.tool
        );
        if (tool?.tombi) {
            found.push(["pyproject.toml [tool.tombi]", tool.tombi.files]);
        }
    }
    return found;
}

/**
 * @param {string} path
 * @returns {Record<string, any> | undefined}
 */
function parse(path) {
    try {
        return Bun.TOML.parse(readFileSync(path, "utf8"));
    } catch (error) {
        console.error(
            `${path}: ${error instanceof Error ? error.message : error}`,
        );
        process.exitCode = 1;
        return undefined;
    }
}

for (const [name, files] of configurations()) {
    const exclude = /** @type {{exclude?: unknown}} */ (files ?? {}).exclude;
    const patterns = Array.isArray(exclude)
        ? exclude.filter((pattern) => typeof pattern === "string")
        : [];
    const globs = patterns.map((pattern) => new Bun.Glob(pattern));
    const left = probes.filter(
        (probe) => !globs.some((glob) => glob.match(probe)),
    );
    if (left.length === 0) {
        continue;
    }
    process.exitCode = 1;
    const message = `${name} leaves mise's lock sidecars to tombi, which would reformat them: add ${wanted
        .map((pattern) => JSON.stringify(pattern))
        .join(" and ")} to its [files] exclude`;
    console.error(message);
    for (const probe of left) {
        console.error(`  not excluded: ${probe}`);
    }
    if (process.env.GITHUB_ACTIONS === "true") {
        const file = name.split(" ")[0];
        console.log(
            `::error file=${file},title=tombi configuration::${message}`,
        );
    }
}
