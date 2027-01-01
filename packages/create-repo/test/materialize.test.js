// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/create-repo/test/materialize.test.js
//
//

// @ts-check

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { combinations } from "../lib/templates.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const WORKSPACE = fileURLToPath(new URL("../../..", import.meta.url));
const SCRIPT = join(ROOT, "scripts", "materialize.js");

/** @param {string[]} args */
const materialize = (args) =>
    spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });

/** @param {(root: string) => void} body */
function inTemp(body) {
    const root = mkdtempSync(join(tmpdir(), "create-repo-materialize-"));
    try {
        body(root);
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
}

test("--list is a matrix of every combination", () => {
    const result = materialize(["--list"]);
    assert.equal(result.status, 0, result.stderr);
    const { include } = JSON.parse(result.stdout);
    assert.equal(include.length, combinations().length);
    assert.deepEqual(include[0], {
        template: "standard",
        with: "",
        name: "standard",
    });
});

test("writes one template, as it is before init", () =>
    inTemp((root) => {
        const result = materialize(["standard", join(root, "x")]);
        assert.equal(result.status, 0, result.stderr);
        assert.ok(existsSync(join(root, "x", ".gitignore")));
        assert.ok(existsSync(join(root, "x", ".repo-metadata.jsonc")));
    }));

test("--all writes every combination under its name", () =>
    inTemp((root) => {
        const result = materialize(["--all", join(root, "all")]);
        assert.equal(result.status, 0, result.stderr);
        assert.ok(existsSync(join(root, "all", "standard", "package.json")));
    }));

test("an unknown template is a usage error", () =>
    inTemp((root) => {
        const result = materialize(["nope", join(root, "x")]);
        assert.equal(result.status, 2);
        assert.match(result.stderr, /Unknown template "nope"/);
    }));

// The script runs on Bun, as everything in this repository does.
test("the usage names Bun", () => {
    const result = materialize([]);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Usage: bun scripts\/materialize\.js /);
});

test("materialisations in the root are ignored by git", () => {
    const result = spawnSync(
        "git",
        ["check-ignore", "--quiet", ".templates/standard/package.json"],
        { cwd: WORKSPACE },
    );
    assert.equal(result.status, 0);
});

test("--all replaces its own earlier output", () =>
    inTemp((root) => {
        const all = join(root, "all");
        assert.equal(materialize(["--all", all]).status, 0);
        writeFileSync(join(all, "standard", "stale.txt"), "");
        assert.equal(materialize(["--all", all]).status, 0);
        assert.ok(!existsSync(join(all, "standard", "stale.txt")));
    }));

test("--all refuses a directory that is not its own output", () =>
    inTemp((root) => {
        const all = join(root, "mine");
        mkdirSync(all);
        writeFileSync(join(all, "keep.txt"), "precious\n");
        const result = materialize(["--all", all]);
        assert.equal(result.status, 2);
        assert.match(result.stderr, /not empty/);
        assert.ok(existsSync(join(all, "keep.txt")));
    }));

test("--all refuses a file", () =>
    inTemp((root) => {
        const file = join(root, "file.txt");
        writeFileSync(file, "precious\n");
        const result = materialize(["--all", file]);
        assert.equal(result.status, 2, result.stderr);
        assert.match(result.stderr, /not a directory/);
        assert.ok(existsSync(file));
    }));

test("--all takes no template, --with or directory", () =>
    inTemp((root) => {
        for (const extra of [["standard"], ["--with", "a"]]) {
            const result = materialize(["--all", join(root, "all"), ...extra]);
            assert.equal(result.status, 2, extra.join(" "));
        }
    }));

/**
 * The actions each workflow of a directory uses, by workflow path: every
 * `uses:` but a local action and a reusable workflow, which no lockfile
 * covers.
 * @param {string} dir a `.github/workflows` directory
 * @returns {Map<string, string[]>}
 */
function actionsUsed(dir) {
    /** @type {Map<string, string[]>} */
    const used = new Map();
    for (const name of readdirSync(dir).filter((n) => /\.ya?ml$/.test(n))) {
        const text = readFileSync(join(dir, name), "utf8");
        const refs = [...text.matchAll(/^\s*(?:-\s*)?uses:\s*([^\s#]+)/gm)]
            .map((match) => match[1] ?? "")
            .filter((ref) => !ref.startsWith("./"))
            .filter((ref) => !ref.includes("/.github/workflows/"));
        used.set(`.github/workflows/${name}`, [...new Set(refs)].sort());
    }
    return used;
}

/**
 * The `workflows` section of a gh actions-lock lockfile.
 * @param {string} text
 * @returns {Map<string, string[]>}
 */
function lockedWorkflows(text) {
    /** @type {Map<string, string[]>} */
    const locked = new Map();
    const section = text.split(/^dependencies:/m)[0]?.split(/^workflows:/m)[1];
    let current = "";
    for (const line of (section ?? "").split("\n")) {
        const workflow = line.match(/^ {4}'([^']+)':/);
        const ref = line.match(/^ {8}- '([^']+)'/);
        if (workflow) {
            current = workflow[1] ?? "";
            locked.set(current, []);
        } else if (ref && current) locked.get(current)?.push(ref[1] ?? "");
    }
    for (const [key, refs] of locked) locked.set(key, refs.sort());
    return locked;
}

test("cloudflare's actions.lock covers exactly its assembled workflows", () =>
    inTemp((root) => {
        const out = join(root, "cloudflare");
        const result = materialize(["cloudflare", out]);
        assert.equal(result.status, 0, result.stderr);
        const dir = join(out, ".github", "workflows");
        const lock = readFileSync(join(dir, "actions.lock"), "utf8");
        assert.deepEqual(lockedWorkflows(lock), actionsUsed(dir));
    }));
