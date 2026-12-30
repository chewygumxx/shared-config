// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/vendir-config/test.js
//
//

// @ts-check

import { afterEach, beforeEach, test } from "bun:test";
import assert from "node:assert/strict";
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
    declarations,
    generate,
    gitMirror,
    lockedCommits,
    merge,
    mirrorEnv,
    refOf,
    render,
    restoreConfig,
    split,
    syncArgs,
    withMirrors,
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

/**
 * A stand-in for git-mirror that answers from a table, recording each call.
 * @param {Record<string, string>} held the mirror of each URL that has one
 */
const fakeMirror = (held) => {
    /** @type {[string, string[]][]} */
    const calls = [];
    /** @type {import("./vendir.js").MirrorFetch} */
    const fetch = (url, refs) => {
        calls.push([url, refs]);
        return held[url];
    };
    return { calls, fetch };
};

test("each source's tags are asked of git-mirror, once per repository", () => {
    const { calls, fetch } = fakeMirror({});
    mirrorEnv(
        [
            { git: "https://github.com/jdx/hk", ref: "v2.14.0" },
            { git: "https://github.com/jdx/mise", ref: "v1" },
            { git: "https://github.com/jdx/hk", ref: "v2.13.0" },
            { git: "https://github.com/jdx/hk", ref: "v2.14.0" },
        ],
        fetch,
        {},
    );
    assert.deepEqual(calls, [
        ["https://github.com/jdx/hk", ["v2.14.0", "v2.13.0"]],
        ["https://github.com/jdx/mise", ["v1"]],
    ]);
});

test("a source whose mirror holds its tag is rewritten to it, for vendir", () => {
    const { fetch } = fakeMirror({
        "https://github.com/jdx/hk": "/cache/github.com/jdx/hk.git",
    });
    const sources = [
        { git: "https://github.com/jdx/hk", ref: "v2.14.0" },
        { git: "https://example.org/x", ref: "v1" },
    ];
    assert.deepEqual(mirrorEnv(sources, fetch, {}), {
        GIT_CONFIG_COUNT: "1",
        GIT_CONFIG_KEY_0: "url.file:///cache/github.com/jdx/hk.git.insteadOf",
        GIT_CONFIG_VALUE_0: "https://github.com/jdx/hk",
    });
    assert.deepEqual(mirrorEnv(sources, fetch, { GIT_CONFIG_COUNT: "2" }), {
        GIT_CONFIG_COUNT: "3",
        GIT_CONFIG_KEY_2: "url.file:///cache/github.com/jdx/hk.git.insteadOf",
        GIT_CONFIG_VALUE_2: "https://github.com/jdx/hk",
    });
});

test("no mirror, or CGXX_VENDIR_MIRROR=0, leaves the environment alone", () => {
    const sources = [{ git: "https://github.com/jdx/hk", ref: "v2.14.0" }];
    assert.deepEqual(mirrorEnv(sources, fakeMirror({}).fetch, {}), {});
    const { calls, fetch } = fakeMirror({
        "https://github.com/jdx/hk": "/m/hk.git",
    });
    assert.deepEqual(
        mirrorEnv(sources, fetch, { CGXX_VENDIR_MIRROR: "0" }),
        {},
    );
    assert.deepEqual(calls, []);
});

test("a rewrite that would catch another source's URL is dropped", () => {
    const sources = [
        { git: "https://github.com/o/hk", ref: "v1" },
        { git: "https://github.com/o/hk-extra", ref: "v1" },
    ];
    const lone = fakeMirror({ "https://github.com/o/hk": "/m/hk.git" });
    assert.deepEqual(mirrorEnv(sources, lone.fetch, {}), {});
    const both = fakeMirror({
        "https://github.com/o/hk": "/m/hk.git",
        "https://github.com/o/hk-extra": "/m/hk-extra.git",
    });
    assert.equal(mirrorEnv(sources, both.fetch, {}).GIT_CONFIG_COUNT, "2");
});

test("git-mirror is asked for a pinned mirror, and its absence is no error", () => {
    const bin = join(root, "bin");
    const log = join(root, "log");
    mkdirSync(bin);
    writeFileSync(
        join(bin, "git-mirror"),
        `#!/bin/sh\nprintf '%s\\n' "$*" >> ${JSON.stringify(log)}\n` +
            `[ "$4" = v1 ] && echo /m/r.git\n[ "$4" = v1 ]\n`,
        { mode: 0o755 },
    );
    const path = process.env.PATH;
    try {
        process.env.PATH = `${bin}:${path}`;
        assert.equal(gitMirror(false)("https://x/r", ["v1"]), "/m/r.git");
        assert.equal(gitMirror(false)("https://x/r", ["v2"]), undefined);
        assert.equal(
            readFileSync(log, "utf8"),
            "fetch --pinned https://x/r v1\nfetch --pinned https://x/r v2\n",
        );
        process.env.PATH = join(root, "nowhere");
        assert.equal(gitMirror(false)("https://x/r", ["v1"]), undefined);
    } finally {
        process.env.PATH = path;
    }
});

test("a sync is in full when vendor/ lacks a checkout the lock records", () => {
    const lazy = [
        "sync",
        "--file",
        ".config/vendir.yml",
        "--lock-file",
        ".config/vendir.lock.yml",
        "--yes",
    ];
    const sources = [{ path: "hk" }, { path: "mise" }, { path: "new" }];
    const locked = new Map([
        ["hk", "a"],
        ["mise", "b"],
    ]);
    assert.deepEqual(syncArgs(root, sources, locked), [
        ...lazy,
        "--lazy=false",
    ]);
    mkdirSync(join(root, "vendor", "hk"), { recursive: true });
    assert.deepEqual(syncArgs(root, sources, locked), [
        ...lazy,
        "--lazy=false",
    ]);
    // A source the lock lacks is fetched by a lazy sync anyway.
    mkdirSync(join(root, "vendor", "mise"));
    assert.deepEqual(syncArgs(root, sources, locked), lazy);
    assert.deepEqual(syncArgs(root, sources, new Map()), lazy);
});

test("the lock gives each source's commit", () => {
    const text = `apiVersion: vendir.k14s.io/v1alpha1
directories:
    - contents:
          - configDigest: abc
            git:
                commitTitle: "chore: release v2.14.0 (#1857)..."
                sha: 7beec88a9bf6a2214910709f5dde9c6447ebc71f
                tags:
                    - v2.14.0
            path: hk
          - path: inline
      path: vendor
    - contents:
          - git:
                sha: ffff
            path: other
      path: elsewhere
kind: LockConfig
`;
    assert.deepEqual(
        [...lockedCommits(text)],
        [["hk", "7beec88a9bf6a2214910709f5dde9c6447ebc71f"]],
    );
});

test("a fresh checkout is restored at the lock's commits", () => {
    const sources = merge(declarations(root));
    const locked = new Map([
        ["hk", "7beec88a9bf6a2214910709f5dde9c6447ebc71f"],
    ]);
    assert.equal(
        restoreConfig(sources, locked),
        `apiVersion: vendir.k14s.io/v1alpha1
kind: Config

directories:
    - path: vendor
      contents:
          - path: hk
            lazy: true
            git:
                url: "https://github.com/jdx/hk"
                ref: "origin/7beec88a9bf6a2214910709f5dde9c6447ebc71f"
                depth: 1
`,
    );
    assert.equal(restoreConfig(sources, new Map()), undefined);
});

test("a sync that fails from the mirrors runs again from the hosts", () => {
    /** @type {Record<string, string>[]} */
    const runs = [];
    /** @type {Record<string, string>} */
    const mirrors = { GIT_CONFIG_COUNT: "1" };
    withMirrors(mirrors, (env) => {
        runs.push(env);
    });
    assert.deepEqual(runs, [mirrors]);

    runs.length = 0;
    const error = console.error;
    console.error = () => {};
    try {
        withMirrors(mirrors, (env) => {
            runs.push(env);
            if (env.GIT_CONFIG_COUNT) throw new Error("vendir sync failed");
        });
    } finally {
        console.error = error;
    }
    assert.deepEqual(runs, [mirrors, {}]);

    runs.length = 0;
    assert.throws(() =>
        withMirrors({}, (env) => {
            runs.push(env);
            throw new Error("vendir sync failed");
        }),
    );
    assert.deepEqual(runs, [{}]);
});
