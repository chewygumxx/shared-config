// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: GPL-3.0-only

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/vendir-config/test.js
//
//

// @ts-check

import { afterEach, beforeEach, test } from "bun:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
    declarations,
    generate,
    merge,
    refOf,
    render,
    split,
} from "./vendir.js";

/** @type {string} */
let root;

/** @type {import("./vendir.js").Resolver} */
const resolve = {
    tool: (name) => ({ hk: "2.14.0", usage: "7.4.1" })[name] ?? "",
    mise: () => "2026.11.6",
    npm: (name) => (name === "b" ? "1.0.0" : ""),
};

/**
 * @param {string} dir
 * @param {object} pkg
 */
function write(dir, pkg) {
    mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(join(root, dir, "package.json"), JSON.stringify(pkg));
}

const hk = {
    path: "hk",
    git: "https://github.com/jdx/hk",
    ref: "v{version}",
    from: "mise:hk",
};

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "cgxx-vendir-"));
    write(".", {
        name: "repo",
        vendir: [{ ...hk, path: "own", from: "mise" }],
    });
    write("node_modules/@o/hk-config", { name: "@o/hk-config", vendir: [hk] });
    write("node_modules/b", {
        name: "b",
        vendir: [
            { path: "b", git: "https://x/b", ref: "{version}", from: "npm:b" },
        ],
    });
    write("node_modules/none", { name: "none" });
});

afterEach(() => {
    rmSync(root, { recursive: true, force: true });
});

test("sources come from the installed packages, then the repository", () => {
    assert.deepEqual(
        declarations(root).map(({ path, declarer }) => [path, declarer]),
        [
            ["hk", "@o/hk-config"],
            ["b", "b"],
            ["own", "package.json"],
        ],
    );
});

test("the repository's source replaces a package's; packages must agree", () => {
    const own = { ...hk, ref: "main", declarer: "package.json" };
    const theirs = { ...hk, declarer: "@o/hk-config" };
    assert.deepEqual(merge([theirs, own]), [own]);
    assert.deepEqual(merge([theirs, { ...theirs, declarer: "@o/other" }]), [
        theirs,
    ]);
    assert.throws(
        () => merge([theirs, { ...theirs, ref: "x", declarer: "@o/other" }]),
        /different vendir sources at hk/,
    );
    assert.throws(
        () =>
            merge([
                /** @type {import("./vendir.js").Declared} */ (
                    /** @type {unknown} */ ({ path: "x", declarer: "p" })
                ),
            ]),
        /without a git/,
    );
});

test("a ref takes its version from mise, a tool or a package", () => {
    assert.equal(refOf(hk, resolve), "v2.14.0");
    assert.equal(refOf({ ...hk, from: "mise" }, resolve), "v2026.11.6");
    assert.equal(refOf({ ...hk, from: "npm:b" }, resolve), "v1.0.0");
    assert.equal(
        refOf({ ...hk, ref: "main", from: undefined }, resolve),
        "main",
    );
    assert.throws(
        () => refOf({ ...hk, from: "pip:x" }, resolve),
        /needs a from/,
    );
});

test("the configuration lists each source shallow and lazy, by path", () => {
    const body = render(merge(declarations(root)), resolve);
    assert.equal(
        body,
        `apiVersion: vendir.k14s.io/v1alpha1
kind: Config

directories:
    - path: vendor
      contents:
          - path: b
            lazy: true
            git:
                url: "https://x/b"
                ref: "1.0.0"
                depth: 1
          - path: hk
            lazy: true
            git:
                url: "https://github.com/jdx/hk"
                ref: "v2.14.0"
                depth: 1
          - path: own
            lazy: true
            git:
                url: "https://github.com/jdx/hk"
                ref: "v2026.11.6"
                depth: 1
`,
    );
});

test("a source can leave paths out of its checkout", () => {
    const source = { ...hk, excludePaths: [".config/mise/conf.d/**"] };
    assert.match(
        render([source], resolve),
        / {16}depth: 1\n {12}excludePaths:\n {16}- "\.config\/mise\/conf\.d\/\*\*"\n$/,
    );
    assert.doesNotMatch(
        render([{ ...hk, excludePaths: [] }], resolve),
        /excludePaths/,
    );
    const theirs = { ...source, declarer: "@o/hk-config" };
    assert.throws(
        () => merge([theirs, { ...hk, declarer: "@o/other" }]),
        /different vendir sources at hk/,
    );
    assert.throws(
        () =>
            merge([
                /** @type {import("./vendir.js").Declared} */ (
                    /** @type {unknown} */ ({
                        ...theirs,
                        excludePaths: "conf.d",
                    })
                ),
            ]),
        /excludePaths of hk/,
    );
});

test("generate keeps the existing file's leading comments", () => {
    mkdirSync(join(root, ".config"));
    writeFileSync(
        join(root, ".config/vendir.yml"),
        "# mine\n\n#\n# kept\n#\n\napiVersion: old\n",
    );
    const text = generate(root, resolve) ?? "";
    assert.equal(split(text).header, "# mine\n\n#\n# kept\n#\n\n");
    assert.match(split(text).body, /^apiVersion: vendir/);
});

test("no sources, no configuration", () => {
    rmSync(join(root, "node_modules"), { recursive: true });
    write(".", { name: "repo" });
    assert.equal(generate(root, resolve), undefined);
});
