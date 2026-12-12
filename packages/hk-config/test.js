// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: GPL-3.0-only

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/hk-config/test.js
//
//

// @ts-check

import { afterAll, beforeAll, test } from "bun:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const emdash = fileURLToPath(new URL("bin/cgxx-lint-emdash", import.meta.url));

// U+2014, escaped so this file does not trip the check it tests.
const dash = "\u2014";

/** @type {string} */
let dir;

beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "hk-config-"));
    await writeFile(join(dir, "clean.md"), "No dash here.\n");
    await writeFile(join(dir, "a,b.md"), `First.\nA ${dash} here.\n`);
});

afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
});

/**
 * @param {string[]} files
 * @param {Record<string, string>} [env]
 */
function lint(files, env = {}) {
    const { GITHUB_ACTIONS: _, ...rest } = process.env;
    return spawnSync(emdash, files, {
        cwd: dir,
        encoding: "utf8",
        env: { ...rest, ...env },
    });
}

test("cgxx-lint-emdash passes files without an em dash, and no files", () => {
    assert.equal(lint(["clean.md"]).status, 0);
    assert.equal(lint([]).status, 0);
});

test("cgxx-lint-emdash names the file and line of each em dash", () => {
    const result = lint(["clean.md", "a,b.md"]);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, `a,b.md:2:A ${dash} here.\n`);
    assert.match(result.stderr, /em dashes are prohibited/);
});

test("cgxx-lint-emdash names the file of a lone file too", () => {
    assert.equal(lint(["a,b.md"]).stdout, `a,b.md:2:A ${dash} here.\n`);
});

test("cgxx-lint-emdash annotates each em dash on GitHub Actions", () => {
    const result = lint(["a,b.md"], { GITHUB_ACTIONS: "true" });
    assert.equal(result.status, 1);
    assert.match(
        result.stdout,
        /^::error file=a%2Cb\.md,line=2,title=Em dash::Em dash \(U\+2014\) is prohibited$/m,
    );
});
