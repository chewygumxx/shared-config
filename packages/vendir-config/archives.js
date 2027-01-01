// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/vendir-config/archives.js
//
//

// @ts-check

// vendor/ from archives, which chezmoi downloads, verifies and extracts,
// in place of vendir's Git checkouts.
//
// An explicit update (`cgxx-vendir update`) resolves each declared source
// to a commit, once: a source whose repository and ref are unchanged keeps
// the commit it has, and a repository moving from vendir first takes the
// commit .config/vendir.lock.yml records. It downloads the source's
// GitHub archive of that commit to record its SHA-256 and size, and writes
// the lot, with the source's repository and ref, to LOCK_PATH: one chezmoi
// `archive` entry per directory of vendor/, as a .chezmoiexternal.toml
// holds them. It is committed, and setup never writes it.
//
// A restore (`cgxx-vendir restore`, which setup runs) makes vendor/ match
// the lock and does nothing else: a directory whose entry is unchanged
// since its last restore is left alone, and any other is extracted by
// chezmoi, isolated from the user's own, into a staging directory beside
// it, checked, and swapped in whole, so that a failure leaves the
// previous tree as it was. chezmoi's cache, shared by every worktree,
// keeps each archive for good: a warm restore makes no request at all.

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
    renameSync,
    rmdirSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";

/**
 * The committed lock, a chezmoi external declaration. It lies outside any
 * directory named vendor/, which a repository may ignore wherever it is.
 */
export const LOCK_PATH = ".config/vendor.lock.toml";

/** Where 0.5.0 kept the lock, which an update moves. */
export const OLD_LOCK_PATH = ".config/vendor/.chezmoiexternal.toml";

/** What each restore last put in vendor/, by path, to skip it next time. */
const STATE_FILE = ".cgxx-vendir.json";

const VENDOR = "vendor";

const HEADER = `# Written by \`cgxx-vendir update\`, which \`mise run vendir\` runs; never
# edit it by hand. One chezmoi \`archive\` entry per directory of vendor/:
# the GitHub archive of the commit the source's ref resolved to, with its
# SHA-256 and size. \`git\`, \`ref\` and \`commit\` are this tool's own, and
# chezmoi ignores them. \`cgxx-vendir restore\`, which setup runs, reads it.
`;

/**
 * @typedef {object} Entry
 * @property {string} path the directory under vendor/
 * @property {string} git the repository's URL
 * @property {string} ref the ref the source declares, resolved
 * @property {string} commit the full commit ID the ref resolved to
 * @property {string} url the archive's immutable URL
 * @property {string} sha256 the archive's checksum
 * @property {number} size the archive's size in bytes
 * @property {string[]} exclude chezmoi patterns of archive members to skip
 */

/**
 * @typedef {object} Wanted
 * @property {string} path
 * @property {string} git
 * @property {string} ref
 * @property {string[]} [excludePaths]
 */

/** @param {string} value */
const quote = (value) => JSON.stringify(value);

/**
 * The lock's text for `entries`.
 * @param {Entry[]} entries
 */
export function renderLock(entries) {
    const blocks = [...entries]
        .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
        .map((entry) => {
            /** @type {[string, string][]} */
            const pairs = [
                ["type", quote("archive")],
                ["url", quote(entry.url)],
                ["checksum.sha256", quote(entry.sha256)],
                ["checksum.size", String(entry.size)],
                ["stripComponents", "1"],
                ...(entry.exclude.length
                    ? [
                          /** @type {[string, string]} */ ([
                              "exclude",
                              `[ ${entry.exclude.map(quote).join(", ")} ]`,
                          ]),
                      ]
                    : []),
                ["git", quote(entry.git)],
                ["ref", quote(entry.ref)],
                ["commit", quote(entry.commit)],
            ];
            // As tombi formats it, so the lock passes the format check.
            const width = Math.max(...pairs.map(([key]) => key.length));
            return [
                `[${quote(entry.path)}]`,
                ...pairs.map(
                    ([key, value]) => `${key.padEnd(width)} = ${value}`,
                ),
            ].join("\n");
        });
    return `${HEADER}\n${blocks.join("\n\n")}\n`;
}

/**
 * The entries of a lock's text.
 * @param {string} text
 * @returns {Entry[]}
 */
export function parseLock(text) {
    /** @type {Record<string, any>} */
    const table = Bun.TOML.parse(text);
    return Object.entries(table).map(([path, value]) => {
        const entry = {
            path,
            git: value.git,
            ref: value.ref,
            commit: value.commit,
            url: value.url,
            sha256: value.checksum?.sha256,
            size: value.checksum?.size,
            exclude: value.exclude ?? [],
        };
        for (const key of ["git", "ref", "commit", "url", "sha256"])
            if (typeof entry[/** @type {keyof Entry} */ (key)] !== "string")
                throw new Error(`${LOCK_PATH}: ${path} has no ${key}`);
        return entry;
    });
}

/**
 * The lock's entries, or none where there is no lock.
 * @param {string} root
 */
export function readLock(root) {
    for (const name of [LOCK_PATH, OLD_LOCK_PATH]) {
        const path = join(root, name);
        if (existsSync(path)) return parseLock(readFileSync(path, "utf8"));
    }
    return [];
}

/**
 * The archive of a GitHub repository at a commit.
 * @param {string} git the repository's URL
 * @param {string} commit
 */
function archiveURL(git, commit) {
    const match = git.match(
        /^https:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/,
    );
    if (!match)
        throw new Error(`${git}: only GitHub repositories can be archived`);
    return `https://github.com/${match[1]}/${match[2]}/archive/${commit}.tar.gz`;
}

/**
 * A declaration's excludePaths, vendir's globs from the repository's root,
 * as chezmoi's patterns, which match archive members before their top
 * directory is stripped.
 * @param {string[] | undefined} paths
 */
export const excludes = (paths) => (paths ?? []).map((path) => `*/${path}`);

/**
 * The commit `ref` names in `git`: a full ID as it is, else a tag, peeled,
 * or a branch, as upstream lists them.
 * @param {string} git
 * @param {string} ref
 */
function resolveCommit(git, ref) {
    if (/^[0-9a-f]{40}$/.test(ref)) return ref;
    const name = ref.replace(/^origin\//, "");
    const result = spawnSync(
        "git",
        [
            "ls-remote",
            git,
            `refs/tags/${name}`,
            `refs/tags/${name}^{}`,
            `refs/heads/${name}`,
        ],
        { encoding: "utf8", env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } },
    );
    if (result.status !== 0)
        throw new Error(`git ls-remote ${git} failed: ${result.stderr.trim()}`);
    /** @type {Map<string, string>} */
    const refs = new Map();
    for (const line of result.stdout.split("\n")) {
        const [oid, refname] = line.split("\t");
        if (oid && refname) refs.set(refname, oid);
    }
    const commit =
        refs.get(`refs/tags/${name}^{}`) ??
        refs.get(`refs/tags/${name}`) ??
        refs.get(`refs/heads/${name}`);
    if (!commit) throw new Error(`${git} has no tag or branch ${name}`);
    return commit;
}

/**
 * Keep `bytes`, downloaded from `url`, where chezmoi looks for them, so
 * that the restore after an update downloads nothing again. chezmoi keys
 * its cache by the URL's SHA-256; were that to change, it would only
 * download the archive itself.
 * @param {string} url
 * @param {Uint8Array} bytes
 */
function seed(url, bytes) {
    const dir = join(cacheDir(), "external");
    mkdirSync(dir, { recursive: true });
    const path = join(dir, createHash("sha256").update(url).digest("hex"));
    const temporary = `${path}.${process.pid}.tmp`;
    writeFileSync(temporary, bytes, { mode: 0o600 });
    renameSync(temporary, path);
}

/**
 * The SHA-256 and size of the bytes at `url`, which it keeps in the cache.
 * @param {string} url
 */
async function measure(url) {
    const response = await fetch(url, { redirect: "follow" });
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    seed(url, bytes);
    return {
        sha256: createHash("sha256").update(bytes).digest("hex"),
        size: bytes.byteLength,
    };
}

/**
 * The commits vendir's lock records, by path, for a first update.
 * @param {string} root
 * @returns {Map<string, { commit: string, ref?: string }>}
 */
function vendirCommits(root) {
    const path = join(root, ".config/vendir.lock.yml");
    /** @type {Map<string, { commit: string, ref?: string }>} */
    const found = new Map();
    if (!existsSync(path)) return found;
    /** @type {any} */
    const lock = Bun.YAML.parse(readFileSync(path, "utf8"));
    for (const directory of lock?.directories ?? [])
        for (const content of directory?.contents ?? [])
            if (typeof content?.git?.sha === "string")
                found.set(content.path, {
                    commit: content.git.sha,
                    ref: content.git.tags?.[0],
                });
    return found;
}

/**
 * Update the lock for `wanted`: keep each entry whose repository, ref and
 * exclusions are unchanged, and resolve the rest once. With `bump`, every
 * ref is resolved again, to move a floating tag such as `v5`, and every
 * archive measured again, should its host ever rebuild one.
 * @param {string} root
 * @param {Wanted[]} wanted
 * @param {{
 *     bump?: boolean,
 *     log?: (line: string) => void,
 *     resolveCommit?: typeof resolveCommit,
 *     measure?: typeof measure,
 *     archiveURL?: typeof archiveURL,
 * }} [options] the network's functions may be replaced, as a test does
 * @returns {Promise<boolean>} whether the lock changed
 */
export async function update(root, wanted, options = {}) {
    const log = options.log ?? (() => {});
    const resolveRef = options.resolveCommit ?? resolveCommit;
    const measureURL = options.measure ?? measure;
    const urlOf = options.archiveURL ?? archiveURL;
    const current = new Map(readLock(root).map((entry) => [entry.path, entry]));
    const vendir = vendirCommits(root);
    /** @type {Entry[]} */
    const entries = [];
    for (const source of wanted) {
        const exclude = excludes(source.excludePaths);
        const old = current.get(source.path);
        if (
            old &&
            !options.bump &&
            old.git === source.git &&
            old.ref === source.ref &&
            JSON.stringify(old.exclude) === JSON.stringify(exclude)
        ) {
            entries.push(old);
            continue;
        }
        const previous = vendir.get(source.path);
        const commit =
            !options.bump && !old && previous && previous.ref === source.ref
                ? previous.commit
                : !options.bump &&
                    old &&
                    old.git === source.git &&
                    old.ref === source.ref
                  ? old.commit
                  : resolveRef(source.git, source.ref);
        const url = urlOf(source.git, commit);
        const { sha256, size } =
            old?.url === url && !options.bump ? old : await measureURL(url);
        log(`${source.path}: ${source.ref} at ${commit.slice(0, 12)}`);
        entries.push({
            path: source.path,
            git: source.git,
            ref: source.ref,
            commit,
            url,
            sha256,
            size,
            exclude,
        });
    }
    const text = renderLock(entries);
    const path = join(root, LOCK_PATH);
    const oldPath = join(root, OLD_LOCK_PATH);
    const moved = existsSync(oldPath);
    if (moved) {
        rmSync(oldPath);
        try {
            rmdirSync(dirname(oldPath));
        } catch {
            // The directory holds something else.
        }
    }
    const before = existsSync(path) ? readFileSync(path, "utf8") : undefined;
    if (!entries.length) {
        if (before !== undefined) rmSync(path);
        return moved || before !== undefined;
    }
    if (before === text) return moved;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
    return true;
}

/**
 * The declared sources that the lock lacks or records otherwise, as
 * messages: offline, by repository, ref and exclusions alone.
 * @param {string} root
 * @param {Wanted[]} wanted
 */
export function stale(root, wanted) {
    const current = new Map(readLock(root).map((entry) => [entry.path, entry]));
    /** @type {string[]} */
    const problems = [];
    for (const source of wanted) {
        const entry = current.get(source.path);
        current.delete(source.path);
        if (!entry) problems.push(`${source.path} is not locked`);
        else if (entry.git !== source.git || entry.ref !== source.ref)
            problems.push(
                `${source.path} is locked at ${entry.ref}, not ${source.ref}`,
            );
        else if (
            JSON.stringify(entry.exclude) !==
            JSON.stringify(excludes(source.excludePaths))
        )
            problems.push(`${source.path} is locked with other exclusions`);
    }
    for (const path of current.keys())
        problems.push(`${path} is locked but no longer declared`);
    return problems;
}

/** The cache chezmoi keeps the archives in, shared by every worktree. */
const cacheDir = () =>
    process.env.CGXX_VENDIR_CACHE ||
    join(
        process.env.XDG_CACHE_HOME || join(homedir(), ".cache"),
        "cgxx-vendir",
    );

/**
 * Copy the cached archive of each entry of the lock to `dir`, named by its
 * SHA-256, for another machine's `importArchives`: a directory of such
 * files serves any number of locks, and its names are what the locks
 * verify.
 * @param {string} root
 * @param {string} dir
 * @returns {{ exported: string[], missing: string[] }}
 */
export function exportArchives(root, dir) {
    const report = {
        exported: /** @type {string[]} */ ([]),
        missing: /** @type {string[]} */ ([]),
    };
    mkdirSync(dir, { recursive: true });
    for (const entry of readLock(root)) {
        const cached = join(
            cacheDir(),
            "external",
            createHash("sha256").update(entry.url).digest("hex"),
        );
        const bytes = existsSync(cached) ? readFileSync(cached) : undefined;
        if (
            !bytes ||
            createHash("sha256").update(bytes).digest("hex") !== entry.sha256
        ) {
            report.missing.push(entry.path);
            continue;
        }
        const path = join(dir, `${entry.sha256}.tar.gz`);
        const temporary = `${path}.${process.pid}.tmp`;
        writeFileSync(temporary, bytes);
        renameSync(temporary, path);
        report.exported.push(entry.path);
    }
    return report;
}

/**
 * Put each archive of the lock that `dir` holds, named by its SHA-256,
 * into the cache, so that a restore needs no host: one whose bytes differ
 * from the lock's checksum is refused.
 * @param {string} root
 * @param {string} dir
 * @returns {{ imported: string[], missing: string[], refused: string[] }}
 */
export function importArchives(root, dir) {
    const report = {
        imported: /** @type {string[]} */ ([]),
        missing: /** @type {string[]} */ ([]),
        refused: /** @type {string[]} */ ([]),
    };
    for (const entry of readLock(root)) {
        const path = join(dir, `${entry.sha256}.tar.gz`);
        if (!existsSync(path)) {
            report.missing.push(entry.path);
            continue;
        }
        const bytes = readFileSync(path);
        if (createHash("sha256").update(bytes).digest("hex") !== entry.sha256) {
            report.refused.push(entry.path);
            continue;
        }
        seed(entry.url, bytes);
        report.imported.push(entry.path);
    }
    return report;
}

/**
 * The digest of what an entry puts in vendor/.
 * @param {Entry} entry
 */
const digest = (entry) =>
    createHash("sha256")
        .update(JSON.stringify([entry.url, entry.sha256, entry.exclude]))
        .digest("hex");

/**
 * Any link in `dir` whose target lies outside it, or is absolute.
 * @param {string} dir
 * @returns {string[]}
 */
function escapingLinks(dir) {
    /** @type {string[]} */
    const found = [];
    const base = resolve(dir);
    /** @param {string} path */
    const walk = (path) => {
        for (const name of readdirSync(path)) {
            const child = join(path, name);
            const stat = lstatSync(child);
            if (stat.isSymbolicLink()) {
                const target = readlinkSync(child);
                const inside = relative(base, resolve(dirname(child), target));
                if (isAbsolute(target) || inside.startsWith(".."))
                    found.push(relative(base, child));
            } else if (stat.isDirectory()) walk(child);
        }
    };
    walk(base);
    return found;
}

/**
 * Whether the process that took a lock directory has gone: it records its
 * ID there, and a directory left without one for a minute is abandoned.
 * @param {string} path
 */
function abandoned(path) {
    const old = () => {
        try {
            return Date.now() - lstatSync(path).mtimeMs > 60_000;
        } catch {
            return false;
        }
    };
    /** @type {number} */
    let pid;
    try {
        pid = Number.parseInt(readFileSync(join(path, "pid"), "utf8"), 10);
    } catch {
        return old();
    }
    if (!(pid > 0)) return old();
    try {
        process.kill(pid, 0);
        return false;
    } catch (error) {
        return /** @type {any} */ (error).code === "ESRCH";
    }
}

/**
 * Hold a lock directory for the body, waiting for another process's, and
 * taking over one whose process has gone.
 * @template T
 * @param {string} path
 * @param {() => Promise<T>} body
 */
async function exclusively(path, body) {
    mkdirSync(dirname(path), { recursive: true });
    const deadline = Date.now() + 600_000;
    for (;;) {
        try {
            mkdirSync(path);
            writeFileSync(join(path, "pid"), `${process.pid}\n`);
            break;
        } catch (error) {
            if (/** @type {any} */ (error).code !== "EEXIST") throw error;
            if (abandoned(path)) {
                rmSync(path, { recursive: true, force: true });
                continue;
            }
            if (Date.now() > deadline)
                throw new Error(`timed out waiting for ${path}`);
            await Bun.sleep(100);
        }
    }
    try {
        return await body();
    } finally {
        rmSync(path, { recursive: true, force: true });
    }
}

/**
 * Extract one entry with chezmoi into `staging`, isolated from the user's
 * own configuration, state and source, sharing only the archives chezmoi
 * keeps in its cache's external/. Its HTTP cache, which would hold a
 * second copy of each, stays in the scratch directory and goes with it.
 * @param {Entry} entry
 * @param {string} staging an empty directory
 * @param {boolean} refresh download the archive again, whatever is cached
 */
async function extract(entry, staging, refresh) {
    const scratch = mkdtempSync(join(tmpdir(), "cgxx-vendir-"));
    try {
        const source = join(scratch, "source");
        mkdirSync(source);
        const cache = join(scratch, "cache");
        mkdirSync(cache);
        const external = join(cacheDir(), "external");
        mkdirSync(external, { recursive: true });
        symlinkSync(external, join(cache, "external"));
        // The tree is swapped in whole, so chezmoi need not write each file
        // atomically, with an fsync per file: on a disk, a tree of a
        // thousand files took seconds rather than a fraction of one.
        writeFileSync(join(scratch, "chezmoi.toml"), "safe = false\n");
        writeFileSync(
            join(source, ".chezmoiexternal.toml"),
            renderLock([{ ...entry, path: "tree" }]),
        );
        const env = {
            HOME: join(scratch, "home"),
            PATH: process.env.PATH ?? "/usr/bin:/bin",
            ...Object.fromEntries(
                ["HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "SSL_CERT_FILE"]
                    .flatMap((name) => [name, name.toLowerCase()])
                    .filter((name) => process.env[name])
                    .map((name) => [name, process.env[name] ?? ""]),
            ),
        };
        const args = [
            "chezmoi",
            "--config",
            join(scratch, "chezmoi.toml"),
            "--source",
            source,
            "--destination",
            staging,
            "--persistent-state",
            join(scratch, "state.boltdb"),
            "--cache",
            cache,
            "--no-tty",
            "--exclude=scripts",
            ...(refresh ? ["--refresh-externals=always"] : []),
            "apply",
        ];
        /** @type {ReturnType<typeof Bun.spawn>} */
        let child;
        try {
            child = Bun.spawn(args, {
                env,
                stdin: "ignore",
                stdout: "pipe",
                stderr: "pipe",
            });
        } catch {
            throw new Error(
                `${entry.path}: chezmoi is not installed: run \`mise install\``,
            );
        }
        const [status, out, err] = await Promise.all([
            child.exited,
            new Response(/** @type {ReadableStream} */ (child.stdout)).text(),
            new Response(/** @type {ReadableStream} */ (child.stderr)).text(),
        ]);
        if (status !== 0)
            throw new Error(
                `${entry.path}: ${(err || out).trim() || "chezmoi failed"}`,
            );
    } finally {
        rmSync(scratch, { recursive: true, force: true });
    }
}

/**
 * Make vendor/ match the lock: a directory whose entry is unchanged since
 * it was restored is left alone; any other is extracted into a staging
 * directory, checked, and swapped in whole. A directory that the lock no
 * longer names, and a restore once put there, is removed.
 * @param {string} root
 * @param {{ log?: (line: string) => void }} [options]
 * @returns {Promise<{ restored: string[], kept: string[], failed: string[] }>}
 */
export async function restore(root, options = {}) {
    const log = options.log ?? (() => {});
    const entries = readLock(root);
    const vendor = join(root, VENDOR);
    const statePath = join(vendor, STATE_FILE);
    /** @type {Record<string, string>} */
    const state = existsSync(statePath)
        ? JSON.parse(readFileSync(statePath, "utf8"))
        : {};
    const report = {
        restored: /** @type {string[]} */ ([]),
        kept: /** @type {string[]} */ ([]),
        failed: /** @type {string[]} */ ([]),
    };
    const save = () => {
        mkdirSync(vendor, { recursive: true });
        writeFileSync(statePath, `${JSON.stringify(state, null, 4)}\n`);
    };
    for (const entry of entries) {
        const target = join(vendor, entry.path);
        if (state[entry.path] === digest(entry) && existsSync(target)) {
            report.kept.push(entry.path);
            continue;
        }
        const started = Date.now();
        const lock = join(cacheDir(), ".locks", `${digest(entry)}.lock`);
        mkdirSync(vendor, { recursive: true });
        const staging = mkdtempSync(join(vendor, `.staging-${entry.path}-`));
        try {
            try {
                await exclusively(lock, () => extract(entry, staging, false));
            } catch (error) {
                // A cached archive that differs from the lock is downloaded
                // again, once: one the host itself serves otherwise still
                // fails, and needs the lock updated.
                if (!/ mismatch: /.test(/** @type {Error} */ (error).message))
                    throw error;
                log(
                    `${entry.path}: the cached archive differs from the lock; downloading it again`,
                );
                rmSync(staging, { recursive: true, force: true });
                mkdirSync(staging);
                await exclusively(lock, () => extract(entry, staging, true));
            }
            const tree = join(staging, "tree");
            if (!existsSync(tree))
                throw new Error(`${entry.path}: the archive held nothing`);
            const links = escapingLinks(tree);
            if (links.length)
                throw new Error(
                    `${entry.path}: links outside the tree: ${links.join(", ")}`,
                );
            mkdirSync(dirname(target), { recursive: true });
            const old = `${staging}.old`;
            if (existsSync(target)) renameSync(target, old);
            try {
                renameSync(tree, target);
            } catch (error) {
                if (existsSync(old)) renameSync(old, target);
                throw error;
            }
            rmSync(old, { recursive: true, force: true });
            state[entry.path] = digest(entry);
            save();
            report.restored.push(entry.path);
            log(
                `${entry.path}: restored ${entry.ref} in ${((Date.now() - started) / 1000).toFixed(2)}s`,
            );
        } catch (error) {
            report.failed.push(entry.path);
            log(`${entry.path}: ${/** @type {Error} */ (error).message}`);
        } finally {
            rmSync(staging, { recursive: true, force: true });
        }
    }
    const named = new Set(entries.map((entry) => entry.path));
    for (const path of Object.keys(state))
        if (!named.has(path)) {
            rmSync(join(vendor, path), { recursive: true, force: true });
            delete state[path];
            save();
        }
    return report;
}
