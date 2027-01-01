// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/vendir-config/test/archives.test.js
//
//

// @ts-check

// vendor/ from archives: a counting loopback server stands in for GitHub,
// serving `git archive` tarballs of a fixture repository's commits, and
// chezmoi, isolated, extracts them, sharing only a cache directory.

import { afterEach, beforeEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
    existsSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    readlinkSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
    excludes,
    exportArchives,
    importArchives,
    LOCK_PATH,
    OLD_LOCK_PATH,
    parseLock,
    readLock,
    renderLock,
    restore,
    stale,
    update,
} from "../archives.js";

/** @type {string} */
let dir;
/** @type {ReturnType<typeof Bun.serve>} */
let server;
/** @type {string[]} */
let requests;
/** @type {Map<string, Uint8Array>} */
let archives;

/** @param {string[]} args @param {string} cwd */
const git = (args, cwd) => {
    const result = spawnSync("git", args, {
        cwd,
        encoding: "utf8",
        env: {
            ...process.env,
            GIT_CONFIG_GLOBAL: "/dev/null",
            GIT_CONFIG_NOSYSTEM: "1",
            GIT_AUTHOR_NAME: "t",
            GIT_AUTHOR_EMAIL: "t@e",
            GIT_COMMITTER_NAME: "t",
            GIT_COMMITTER_EMAIL: "t@e",
        },
    });
    if (result.status !== 0) throw new Error(result.stderr);
    return result.stdout.trim();
};

/**
 * Commit the fixture's files and serve its archive; returns the commit.
 * @param {Record<string, string>} files
 */
function commit(files) {
    const repo = join(dir, "repo");
    for (const [name, text] of Object.entries(files)) {
        mkdirSync(join(repo, name, ".."), { recursive: true });
        writeFileSync(join(repo, name), text);
    }
    git(["add", "-A"], repo);
    git(["commit", "-qm", "c"], repo);
    const sha = git(["rev-parse", "HEAD"], repo);
    const tar = spawnSync(
        "git",
        ["archive", "--format=tar.gz", `--prefix=r-${sha}/`, sha],
        { cwd: repo },
    ).stdout;
    archives.set(`/o/r/archive/${sha}.tar.gz`, new Uint8Array(tar));
    return sha;
}

/**
 * The lock entry the server serves for a commit.
 * @param {string} sha
 * @param {string[]} [exclude]
 */
function entry(sha, exclude = []) {
    const path = `/o/r/archive/${sha}.tar.gz`;
    const bytes = archives.get(path) ?? new Uint8Array();
    return {
        path: "r",
        git: "https://github.com/o/r",
        ref: "v1",
        commit: sha,
        url: `http://127.0.0.1:${server.port}${path}`,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        size: bytes.byteLength,
        exclude,
    };
}

/**
 * A worktree whose lock holds `entries`.
 * @param {string} name
 * @param {ReturnType<typeof entry>[]} entries
 */
function worktree(name, entries) {
    const root = join(dir, name);
    mkdirSync(join(root, ".config"), { recursive: true });
    writeFileSync(join(root, LOCK_PATH), renderLock(entries));
    return root;
}

/**
 * Every path under a tree, with its kind, mode and content or target.
 * @param {string} root
 * @returns {Record<string, string>}
 */
function inventory(root) {
    /** @type {Record<string, string>} */
    const found = {};
    /** @param {string} path @param {string} rel */
    const walk = (path, rel) => {
        for (const name of readdirSync(path).sort()) {
            const child = join(path, name);
            const key = rel ? `${rel}/${name}` : name;
            const stat = lstatSync(child);
            if (stat.isSymbolicLink()) found[key] = `-> ${readlinkSync(child)}`;
            else if (stat.isDirectory()) walk(child, key);
            else
                found[key] =
                    `${(stat.mode & 0o111) !== 0 ? "x" : "-"} ${readFileSync(child, "utf8")}`;
        }
    };
    walk(root, "");
    return found;
}

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "cgxx-vendir-archives-"));
    process.env.CGXX_VENDIR_CACHE = join(dir, "cache");
    requests = [];
    archives = new Map();
    server = Bun.serve({
        port: 0,
        hostname: "127.0.0.1",
        fetch(request) {
            const path = new URL(request.url).pathname;
            requests.push(path);
            if (path.startsWith("/cut/")) {
                // Half the archive, then the connection drops.
                const bytes = archives.get(path.slice(4)) ?? new Uint8Array();
                const half = bytes.slice(0, bytes.byteLength >> 1);
                return new Response(
                    new ReadableStream({
                        start(controller) {
                            controller.enqueue(half);
                            setTimeout(
                                () => controller.error(new Error("cut")),
                                50,
                            );
                        },
                    }),
                    { headers: { "content-length": String(bytes.byteLength) } },
                );
            }
            const bytes = archives.get(path);
            return bytes
                ? new Response(bytes)
                : new Response("missing", { status: 404 });
        },
    });
    const repo = join(dir, "repo");
    mkdirSync(repo);
    git(["init", "-q"], repo);
});

afterEach(() => {
    server.stop(true);
    delete process.env.CGXX_VENDIR_CACHE;
    rmSync(dir, { recursive: true, force: true });
});

test("the lock reads back as it was written", () => {
    const entries = [
        {
            ...entry("a".repeat(40)),
            url: "https://github.com/o/r/archive/x.tar.gz",
            exclude: ["*/node_modules/**"],
        },
    ];
    expect(parseLock(renderLock(entries))).toEqual(entries);
});

test("a restore extracts the tree, its modes and links, less what it excludes", async () => {
    const sha = commit({
        a: "a\n",
        "run.sh": "#!/bin/sh\n",
        "d/x": "x\n",
        "d/y/z": "z\n",
        "e/x": "x\n",
        empty: "",
    });
    const repo = join(dir, "repo");
    spawnSync("chmod", ["+x", join(repo, "run.sh")]);
    symlinkSync("a", join(repo, "link"));
    const tip = commit({});
    const root = worktree("w1", [entry(tip, excludes(["d/**", "e/x"]))]);
    expect(await restore(root)).toEqual({
        restored: ["r"],
        kept: [],
        failed: [],
    });
    expect(inventory(join(root, "vendor/r"))).toEqual({
        a: "- a\n",
        empty: "- ",
        link: "-> a",
        "run.sh": "x #!/bin/sh\n",
    });
    expect(requests).toEqual([`/o/r/archive/${tip}.tar.gz`]);
    expect(sha).not.toBe(tip);
});

test("a warm restore in another worktree makes no request, offline", async () => {
    const sha = commit({ a: "a\n" });
    await restore(worktree("w1", [entry(sha)]));
    const root = worktree("w2", [entry(sha)]);
    server.stop(true);
    expect((await restore(root)).restored).toEqual(["r"]);
    expect(inventory(join(root, "vendor/r"))).toEqual({ a: "- a\n" });
    expect(requests.length).toBe(1);
});

test("an unchanged entry is kept as it is", async () => {
    const sha = commit({ a: "a\n" });
    const root = worktree("w1", [entry(sha)]);
    await restore(root);
    expect(await restore(root)).toEqual({
        restored: [],
        kept: ["r"],
        failed: [],
    });
});

test("a changed pin replaces the tree, in either direction", async () => {
    const a = commit({ f: "one\n" });
    const b = commit({ f: "two\n", g: "new\n" });
    const root = worktree("w1", [entry(a)]);
    await restore(root);
    writeFileSync(join(root, LOCK_PATH), renderLock([entry(b)]));
    await restore(root);
    expect(inventory(join(root, "vendor/r"))).toEqual({
        f: "- two\n",
        g: "- new\n",
    });
    writeFileSync(join(root, LOCK_PATH), renderLock([entry(a)]));
    await restore(root);
    expect(inventory(join(root, "vendor/r"))).toEqual({ f: "- one\n" });
});

test("a corrupt cached archive fails the restore, leaving the last good tree", async () => {
    const a = commit({ f: "one\n" });
    const b = commit({ f: "two\n" });
    const root = worktree("w1", [entry(a)]);
    await restore(root);
    // Cache b, then corrupt what chezmoi keeps of it.
    await restore(worktree("w2", [entry(b)]));
    const external = join(dir, "cache", "external");
    for (const name of readdirSync(external))
        writeFileSync(join(external, name), "corrupt");
    server.stop(true);
    writeFileSync(join(root, LOCK_PATH), renderLock([entry(b)]));
    const report = await restore(root, { log: () => {} });
    expect(report.failed).toEqual(["r"]);
    expect(inventory(join(root, "vendor/r"))).toEqual({ f: "- one\n" });
    expect(readdirSync(join(root, "vendor")).sort()).toEqual([
        ".cgxx-vendir.json",
        "r",
    ]);
});

test("a corrupt cached archive is downloaded again", async () => {
    const sha = commit({ f: "one\n" });
    await restore(worktree("w1", [entry(sha)]));
    const external = join(dir, "cache", "external");
    for (const name of readdirSync(external))
        writeFileSync(join(external, name), "corrupt");
    const root = worktree("w2", [entry(sha)]);
    expect((await restore(root, { log: () => {} })).restored).toEqual(["r"]);
    expect(inventory(join(root, "vendor/r"))).toEqual({ f: "- one\n" });
    expect(requests.length).toBe(2);
});

test("an interrupted download fails the restore, leaving the last good tree", async () => {
    const a = commit({ f: "one\n" });
    const b = commit({ f: "two\n" });
    const root = worktree("w1", [entry(a)]);
    await restore(root);
    const cut = entry(b);
    cut.url = cut.url.replace("/o/r/", "/cut/o/r/");
    writeFileSync(join(root, LOCK_PATH), renderLock([cut]));
    expect((await restore(root, { log: () => {} })).failed).toEqual(["r"]);
    expect(inventory(join(root, "vendor/r"))).toEqual({ f: "- one\n" });
    expect(readdirSync(join(root, "vendor")).sort()).toEqual([
        ".cgxx-vendir.json",
        "r",
    ]);
});

test("a tree whose link leaves it is refused", async () => {
    const repo = join(dir, "repo");
    symlinkSync("../../outside", join(repo, "escape"));
    const sha = commit({ a: "a\n" });
    const root = worktree("w1", [entry(sha)]);
    expect((await restore(root, { log: () => {} })).failed).toEqual(["r"]);
    expect(existsSync(join(root, "vendor/r"))).toBe(false);
});

test("two worktrees restoring at once share one download", async () => {
    const sha = commit({ a: "a\n" });
    const script = `import { restore } from ${JSON.stringify(join(import.meta.dir, "..", "archives.js"))};
process.exitCode = (await restore(process.argv[2])).failed.length;`;
    writeFileSync(join(dir, "run.mjs"), script);
    const runs = ["w1", "w2"].map((name) =>
        Bun.spawn(["bun", join(dir, "run.mjs"), worktree(name, [entry(sha)])], {
            env: { ...process.env },
        }),
    );
    expect(await Promise.all(runs.map((run) => run.exited))).toEqual([0, 0]);
    expect(requests.length).toBe(1);
});

test("a directory the lock no longer names is removed", async () => {
    const sha = commit({ a: "a\n" });
    const root = worktree("w1", [entry(sha)]);
    await restore(root);
    writeFileSync(join(root, LOCK_PATH), renderLock([]));
    rmSync(join(root, LOCK_PATH));
    await restore(root);
    expect(existsSync(join(root, "vendor/r"))).toBe(false);
});

test("update locks each source once, and keeps what is unchanged", async () => {
    const sha = commit({ a: "a\n" });
    const root = join(dir, "w1");
    mkdirSync(root);
    const calls = { resolve: 0, measure: 0 };
    const options = {
        resolveCommit: () => {
            calls.resolve++;
            return sha;
        },
        measure: async () => {
            calls.measure++;
            return { sha256: "s", size: 1 };
        },
        archiveURL: (/** @type {string} */ _git, /** @type {string} */ c) =>
            `http://x/${c}.tar.gz`,
    };
    const wanted = [{ path: "r", git: "https://github.com/o/r", ref: "v1" }];
    expect(await update(root, wanted, options)).toBe(true);
    expect(await update(root, wanted, options)).toBe(false);
    expect(calls).toEqual({ resolve: 1, measure: 1 });
    expect(readLock(root).map((e) => [e.path, e.ref, e.commit])).toEqual([
        ["r", "v1", sha],
    ]);
    expect(stale(root, wanted)).toEqual([]);
    expect(stale(root, [{ ...wanted[0], ref: "v2" }])).toEqual([
        "r is locked at v1, not v2",
    ]);
    // --bump resolves and measures again.
    await update(root, wanted, { ...options, bump: true });
    expect(calls).toEqual({ resolve: 2, measure: 2 });
});

test("the restore after an update downloads nothing again", async () => {
    const sha = commit({ a: "a\n" });
    const root = join(dir, "w1");
    mkdirSync(root);
    await update(
        root,
        [{ path: "r", git: "https://github.com/o/r", ref: "v1" }],
        {
            resolveCommit: () => sha,
            archiveURL: (/** @type {string} */ _git, /** @type {string} */ c) =>
                `http://127.0.0.1:${server.port}/o/r/archive/${c}.tar.gz`,
        },
    );
    expect((await restore(root)).restored).toEqual(["r"]);
    expect(inventory(join(root, "vendor/r"))).toEqual({ a: "- a\n" });
    expect(requests.length).toBe(1);
});

test("an update moves the lock from where 0.5.0 kept it", async () => {
    const root = join(dir, "w1");
    const entries = [{ ...entry("a".repeat(40)), url: "http://x/a.tar.gz" }];
    mkdirSync(join(root, ".config/vendor"), { recursive: true });
    writeFileSync(join(root, OLD_LOCK_PATH), renderLock(entries));
    expect(readLock(root)).toEqual(entries);
    const wanted = [{ path: "r", git: "https://github.com/o/r", ref: "v1" }];
    expect(await update(root, wanted)).toBe(true);
    expect(existsSync(join(root, ".config/vendor"))).toBe(false);
    expect(readLock(root)).toEqual(entries);
    expect(await update(root, wanted)).toBe(false);
});

test("exported archives restore another machine, with no host", async () => {
    const sha = commit({ a: "a\n" });
    await restore(worktree("w1", [entry(sha)]));
    const store = join(dir, "store");
    expect(exportArchives(join(dir, "w1"), store)).toEqual({
        exported: ["r"],
        missing: [],
    });
    // Another machine: an empty cache, and the host gone.
    process.env.CGXX_VENDIR_CACHE = join(dir, "cache2");
    server.stop(true);
    const root = worktree("w2", [entry(sha)]);
    expect(importArchives(root, store)).toEqual({
        imported: ["r"],
        missing: [],
        refused: [],
    });
    expect((await restore(root)).restored).toEqual(["r"]);
    expect(inventory(join(root, "vendor/r"))).toEqual({ a: "- a\n" });
    expect(requests.length).toBe(1);
});

test("an imported archive that differs from the lock is refused", async () => {
    const sha = commit({ a: "a\n" });
    const root = worktree("w1", [entry(sha)]);
    const store = join(dir, "store");
    mkdirSync(store);
    writeFileSync(join(store, `${entry(sha).sha256}.tar.gz`), "corrupt");
    expect(importArchives(root, store).refused).toEqual(["r"]);
    expect(exportArchives(root, join(dir, "out")).missing).toEqual(["r"]);
    expect(existsSync(join(dir, "cache", "external"))).toBe(false);
});

test("a first update takes the commit vendir's lock recorded", async () => {
    const root = join(dir, "w1");
    mkdirSync(join(root, ".config"), { recursive: true });
    writeFileSync(
        join(root, ".config/vendir.lock.yml"),
        `apiVersion: vendir.k14s.io/v1alpha1
directories:
  - path: vendor
    contents:
      - path: r
        git:
          sha: ${"c".repeat(40)}
          tags: [v1]
kind: LockConfig
`,
    );
    await update(
        root,
        [{ path: "r", git: "https://github.com/o/r", ref: "v1" }],
        {
            resolveCommit: () => {
                throw new Error("resolved");
            },
            measure: async () => ({ sha256: "s", size: 1 }),
        },
    );
    expect(readLock(root)[0]?.commit).toBe("c".repeat(40));
});
