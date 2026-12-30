// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/vendir-config/vendir.js
//
//

// @ts-check

// Composes .config/vendir.yml from the vendir sources that the installed
// packages and the repository's package.json declare, each at the version
// the repository pins, and syncs it into vendor/ for agents to read.
//
//   cgxx-vendir generate   write .config/vendir.yml
//   cgxx-vendir check      fail if .config/vendir.yml is out of date
//   cgxx-vendir sync       generate, then sync vendor/ and its lock
//
// A source, in the `vendir` list of a package.json:
//
//   { "path": "hk", "git": "https://github.com/jdx/hk",
//     "ref": "v{version}", "from": "mise:hk" }
//
// `excludePaths`, vendir's own, leaves paths out of the checkout: vendir
// refuses a link it cannot resolve, such as one into a node_modules/ that
// a vendored repository does not commit.
//
// `from` gives {version}: `mise:<tool>` the version mise pins for a tool,
// `mise` the newest min_version of the repository's own mise configuration,
// and `npm:<package>` the version installed.
// The repository's own sources replace a package's at the same path.
//
// Where git-mirror (chewygumxx/dotfiles) is on PATH, `sync` first asks it to
// hold each source's tag in a pinned mirror, then has vendir fetch each
// source whose mirror holds it from that mirror instead, through a URL
// rewrite in vendir's environment alone. Nothing else changes: the lock
// records commits, not URLs, and a source with no mirror fetches as before.
// CGXX_VENDIR_MIRROR=0 turns this off.

import { spawnSync } from "node:child_process";
import {
    existsSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";

const configPath = ".config/vendir.yml";
const lockPath = ".config/vendir.lock.yml";
const vendorDir = "vendor";

/**
 * @typedef {object} Source
 * @property {string} path the directory under vendor/
 * @property {string} git the repository's URL
 * @property {string} ref the tag, with {version} for the pinned version
 * @property {string} [from] where {version} comes from
 * @property {string[]} [excludePaths] the paths to leave out, as vendir's
 *   globs, such as links into a node_modules/ the checkout lacks
 */

/**
 * @typedef {Source & { declarer: string }} Declared
 */

/**
 * @typedef {object} Resolver
 * @property {(tool: string) => string} tool the version mise pins
 * @property {() => string} mise mise's min_version
 * @property {(name: string) => string} npm the installed version
 */

/** @param {string} dir */
const entries = (dir) => {
    try {
        return readdirSync(dir);
    } catch {
        return [];
    }
};

/**
 * @param {string} dir
 * @returns {any}
 */
const manifest = (dir) => {
    try {
        return JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    } catch {
        return undefined;
    }
};

/** @param {string} version major.minor.patch, compared numerically */
const versionKey = (version) =>
    version.split(".").map((part) => Number.parseInt(part, 10) || 0);

/**
 * @param {string} a
 * @param {string} b
 */
const newer = (a, b) => {
    const [x, y] = [versionKey(a), versionKey(b)];
    for (let i = 0; i < Math.max(x.length, y.length); i++)
        if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
    return false;
};

/**
 * The sources of the packages installed in node_modules, then the
 * repository's own.
 * @param {string} root
 * @returns {Declared[]}
 */
export function declarations(root) {
    /** @type {Declared[]} */
    const found = [];
    /**
     * @param {string} dir
     * @param {string} [label]
     */
    const read = (dir, label) => {
        const pkg = manifest(dir);
        if (!Array.isArray(pkg?.vendir)) return;
        for (const source of pkg.vendir)
            found.push({ ...source, declarer: label ?? pkg.name });
    };
    const modules = join(root, "node_modules");
    for (const name of entries(modules).sort()) {
        if (name.startsWith(".")) continue;
        if (!name.startsWith("@")) read(join(modules, name));
        else
            for (const scoped of entries(join(modules, name)).sort())
                read(join(modules, name, scoped));
    }
    read(root, "package.json");
    return found;
}

/**
 * One source per path: the repository's own wins, and packages must agree.
 * @param {Declared[]} declared
 */
export function merge(declared) {
    /** @type {Map<string, Declared>} */
    const sources = new Map();
    for (const source of declared) {
        for (const key of ["path", "git", "ref"])
            if (typeof source[/** @type {keyof Source} */ (key)] !== "string")
                throw new Error(
                    `${source.declarer} declares a vendir source without a ${key}`,
                );
        const exclude = source.excludePaths;
        if (
            exclude !== undefined &&
            !(
                Array.isArray(exclude) &&
                exclude.every((path) => typeof path === "string" && path)
            )
        )
            throw new Error(
                `${source.declarer} declares the excludePaths of ${source.path} as other than a list of paths`,
            );
        const existing = sources.get(source.path);
        const same =
            existing &&
            existing.git === source.git &&
            existing.ref === source.ref &&
            existing.from === source.from &&
            JSON.stringify(existing.excludePaths ?? []) ===
                JSON.stringify(source.excludePaths ?? []);
        if (existing && !same && source.declarer !== "package.json")
            throw new Error(
                `${existing.declarer} and ${source.declarer} declare different vendir sources at ${source.path}`,
            );
        if (!existing || source.declarer === "package.json")
            sources.set(source.path, source);
    }
    return [...sources.values()].sort((a, b) =>
        a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
    );
}

/**
 * The versions mise and node_modules give.
 * @param {string} root
 * @returns {Resolver}
 */
function resolver(root) {
    /** @param {string[]} args */
    const mise = (args) => {
        const result = spawnSync("mise", args, { cwd: root, encoding: "utf8" });
        if (result.status !== 0)
            throw new Error(`mise ${args.join(" ")} failed: ${result.stderr}`);
        return result.stdout;
    };
    return {
        tool(name) {
            const version = mise(["current", name]).trim().split(/\s+/)[0];
            if (!version) throw new Error(`mise pins no version of ${name}`);
            return version;
        },
        // Only the repository's own configuration counts: a global one,
        // such as a user's ~/.config/mise/config.toml, differs between
        // machines and CI, and would make the generated file differ too.
        mise() {
            /** @type {{ path: string }[]} */
            const files = JSON.parse(mise(["config", "ls", "--json"]));
            const base = resolve(root);
            let found = "";
            for (const { path } of files) {
                const inside = relative(base, path);
                if (inside.startsWith("..") || isAbsolute(inside)) continue;
                if (!path.endsWith(".toml") || !existsSync(path)) continue;
                /** @type {any} */
                const config = Bun.TOML.parse(readFileSync(path, "utf8"));
                const value = config.min_version;
                const version = typeof value === "string" ? value : value?.hard;
                if (
                    typeof version === "string" &&
                    (!found || newer(version, found))
                )
                    found = version;
            }
            if (!found)
                throw new Error("No mise configuration sets min_version");
            return found;
        },
        npm(name) {
            const version = manifest(join(root, "node_modules", name))?.version;
            if (!version) throw new Error(`${name} is not installed`);
            return version;
        },
    };
}

/**
 * @param {Source} source
 * @param {Resolver} resolve
 */
export function refOf(source, resolve) {
    if (!source.ref.includes("{version}")) return source.ref;
    const from = source.from ?? "";
    const version = from.startsWith("mise:")
        ? resolve.tool(from.slice(5))
        : from === "mise"
          ? resolve.mise()
          : from.startsWith("npm:")
            ? resolve.npm(from.slice(4))
            : undefined;
    if (!version)
        throw new Error(
            `The vendir source at ${source.path} needs a from of mise, mise:<tool> or npm:<package>`,
        );
    return source.ref.replaceAll("{version}", version);
}

/**
 * The configuration's body, after its leading comments.
 * @param {Source[]} sources
 * @param {Resolver} resolve
 */
export function render(sources, resolve) {
    const lines = [
        "apiVersion: vendir.k14s.io/v1alpha1",
        "kind: Config",
        "",
        "directories:",
        `    - path: ${vendorDir}`,
        "      contents:",
    ];
    for (const source of sources) {
        lines.push(
            `          - path: ${source.path}`,
            "            lazy: true",
            "            git:",
            `                url: ${JSON.stringify(source.git)}`,
            `                ref: ${JSON.stringify(refOf(source, resolve))}`,
            "                depth: 1",
        );
        if (source.excludePaths?.length)
            lines.push(
                "            excludePaths:",
                ...source.excludePaths.map(
                    (path) => `                - ${JSON.stringify(path)}`,
                ),
            );
    }
    return `${lines.join("\n")}\n`;
}

const defaultHeader = `# vim:set expandtab shiftwidth=4 filetype=yaml:

#
# Written by cgxx-vendir from the vendir sources of package.json and the
# installed packages, at the versions mise and the lockfile pin. Change
# those, then run \`mise run format\`.
#

`;

/**
 * Splits a configuration into its leading comments and its body.
 * @param {string} text
 */
export function split(text) {
    const lines = text.split("\n");
    let start = 0;
    while (start < lines.length && /^\s*(#|$)/.test(lines[start])) start++;
    return {
        header: lines.slice(0, start).join("\n") + (start ? "\n" : ""),
        body: lines.slice(start).join("\n"),
    };
}

/**
 * The configuration the sources imply, keeping the existing file's leading
 * comments, or undefined when no package declares a source.
 * @param {string} root
 * @param {Resolver} [resolve]
 */
export function generate(root, resolve = resolver(root)) {
    const sources = merge(declarations(root));
    if (!sources.length) return undefined;
    const path = join(root, configPath);
    const header = existsSync(path)
        ? split(readFileSync(path, "utf8")).header
        : defaultHeader;
    return header + render(sources, resolve);
}

/**
 * Asks git-mirror for a pinned mirror of a repository holding its refs.
 * @callback MirrorFetch
 * @param {string} url the repository
 * @param {string[]} refs the tags it must hold
 * @returns {string | undefined} the mirror's path, or undefined if there is
 *   none holding them: no git-mirror, no mirror for the host, a ref that is
 *   no tag, or a fetch that failed
 */

/**
 * git-mirror itself, reporting why it gave no mirror only when verbose.
 * @param {boolean} verbose
 * @returns {MirrorFetch}
 */
export const gitMirror = (verbose) => (url, refs) => {
    const result = spawnSync(
        "git-mirror",
        ["fetch", "--pinned", url, ...refs],
        {
            encoding: "utf8",
            stdio: ["ignore", "pipe", "pipe"],
        },
    );
    if (result.error || result.status !== 0) {
        if (verbose && !result.error) process.stderr.write(result.stderr);
        return undefined;
    }
    return result.stdout.trim() || undefined;
};

/**
 * Whether a repository has a commit.
 * @param {string} repository
 * @param {string} commit
 */
const hasCommit = (repository, commit) =>
    spawnSync(
        "git",
        ["-C", repository, "cat-file", "-e", `${commit}^{commit}`],
        {
            stdio: "ignore",
        },
    ).status === 0;

/**
 * The environment that points vendir at the mirrors holding the sources'
 * refs: one `url.file://<mirror>.insteadOf <url>` each, numbered on from
 * any GIT_CONFIG_COUNT already set. vendir fetches with `--depth 1` and
 * every tag (`tagOpt --tags`), then checks out the ref, so a mirror must
 * hold the ref or the sync fails: a source without one is left alone. Git
 * rewrites a URL by its longest matching prefix, so a rewrite that would
 * also catch another source's URL, which has none of its own, is dropped.
 * @param {{ git: string, ref: string }[]} sources
 * @param {MirrorFetch} fetch
 * @param {Record<string, string | undefined>} [env]
 * @returns {Record<string, string>} the variables to add
 */
export function mirrorEnv(sources, fetch, env = process.env) {
    if (env.CGXX_VENDIR_MIRROR === "0") return {};
    /** @type {Map<string, string[]>} */
    const wanted = new Map();
    for (const { git, ref } of sources)
        wanted.set(git, [...(wanted.get(git) ?? []), ref]);
    /** @type {Map<string, string>} */
    const mirrors = new Map();
    for (const [url, refs] of wanted) {
        const mirror = fetch(url, [...new Set(refs)]);
        if (mirror) mirrors.set(url, mirror);
    }
    const base = Number.parseInt(env.GIT_CONFIG_COUNT ?? "", 10) || 0;
    let count = base;
    /** @type {Record<string, string>} */
    const added = {};
    for (const [url, mirror] of mirrors) {
        const catches = [...wanted.keys()].some(
            (other) =>
                other !== url && other.startsWith(url) && !mirrors.has(other),
        );
        if (catches) continue;
        added[`GIT_CONFIG_KEY_${count}`] = `url.file://${mirror}.insteadOf`;
        added[`GIT_CONFIG_VALUE_${count}`] = url;
        count++;
    }
    if (count > base) added.GIT_CONFIG_COUNT = String(count);
    return added;
}

/**
 * Syncs with the mirrors' environment, then, should that fail, once more
 * without it, so that no fault of the cache, such as a mirror whose tag has
 * since moved from the commit the lock records, fails a sync the hosts
 * would have served.
 * @param {Record<string, string>} env the mirrors' environment
 * @param {(env: Record<string, string>) => void} sync throws on failure
 */
export function withMirrors(env, sync) {
    if (!Object.keys(env).length) return sync({});
    try {
        sync(env);
    } catch {
        console.error(
            "cgxx-vendir: the sync from git-mirror's mirrors failed; syncing from each source's host",
        );
        sync({});
    }
}

/**
 * The commit the lock records for each source under vendor/.
 * @param {string} text the lock
 * @returns {Map<string, string>} each path's commit
 */
export function lockedCommits(text) {
    /** @type {Map<string, string>} */
    const found = new Map();
    /** @type {any} */
    const lock = Bun.YAML.parse(text);
    for (const directory of lock?.directories ?? []) {
        if (directory?.path !== vendorDir) continue;
        for (const content of directory.contents ?? [])
            if (
                typeof content?.path === "string" &&
                typeof content?.git?.sha === "string"
            )
                found.set(content.path, content.git.sha);
    }
    return found;
}

/**
 * A configuration that checks each source the lock records out at the
 * lock's commit, or undefined when the lock records none. vendir fetches
 * a ref of `origin/<commit>` by that commit alone.
 *
 * A fresh clone or worktree has the committed lock but no vendor/, and a
 * sync at the sources' refs would take whatever a floating tag, such as
 * actions/checkout's `v7`, points at now, rewriting the lock. Syncing this
 * first, to a lock of its own, restores vendor/ as the lock has it; the
 * lazy sync that follows then skips each source the lock still describes
 * and fetches only what it does not, leaving the lock as committed.
 * @param {Source[]} sources
 * @param {Map<string, string>} locked
 */
export function restoreConfig(sources, locked) {
    const restored = sources
        .filter(({ path }) => locked.has(path))
        .map((source) => ({
            ...source,
            ref: `origin/${locked.get(source.path)}`,
            from: undefined,
        }));
    if (!restored.length) return undefined;
    return render(restored, {
        tool: () => "",
        mise: () => "",
        npm: () => "",
    });
}

/**
 * The arguments of `vendir sync`. vendir's lazy sync copies a source's
 * previous checkout instead of fetching it again, and fails ("Lazy content
 * missing") when the lock records a source whose checkout is gone. Then the
 * sync is in full.
 * @param {string} root
 * @param {{ path: string }[]} sources
 * @param {Map<string, string>} locked the commit the lock records per path
 */
export function syncArgs(root, sources, locked) {
    const args = [
        "sync",
        "--file",
        configPath,
        "--lock-file",
        lockPath,
        "--yes",
    ];
    const missing = sources.some(
        ({ path }) =>
            locked.has(path) && !existsSync(join(root, vendorDir, path)),
    );
    return missing ? [...args, "--lazy=false"] : args;
}

/**
 * @param {string} file
 * @param {string[]} args
 * @param {string} cwd
 * @param {boolean} verbose
 * @param {Record<string, string>} [env] variables to add to the environment
 */
function run(file, args, cwd, verbose, env = {}) {
    const result = spawnSync(file, args, {
        cwd,
        encoding: "utf8",
        env: { ...process.env, ...env },
        stdio: verbose ? "inherit" : "pipe",
    });
    if (result.status !== 0) {
        if (!verbose) process.stderr.write(`${result.stdout}${result.stderr}`);
        throw new Error(`${file} ${args.join(" ")} failed`);
    }
}

/** @param {string[]} argv */
export function main(argv, root = process.cwd()) {
    const [command, ...rest] = argv;
    const verbose = process.env.usage_verbose === "true";
    const path = join(root, configPath);
    if (rest.length || !["generate", "check", "sync"].includes(command ?? "")) {
        console.error("Usage: cgxx-vendir generate|check|sync");
        return 2;
    }
    const resolve = resolver(root);
    const text = generate(root, resolve);
    const current = existsSync(path) ? readFileSync(path, "utf8") : undefined;
    if (command === "check") {
        if (text === undefined || current === text) return 0;
        console.error(
            `${configPath} differs from the vendir sources and pinned versions: run \`mise run format\``,
        );
        return 1;
    }
    if (text !== undefined && current !== text) writeFileSync(path, text);
    if (command === "generate" || text === undefined) return 0;
    const merged = merge(declarations(root));
    const sources = merged.map((source) => ({
        path: source.path,
        git: source.git,
        ref: refOf(source, resolve),
    }));
    // The mirror of each repository, kept for the restore below.
    /** @type {Map<string, string>} */
    const held = new Map();
    const fetch = gitMirror(verbose);
    const mirrors = mirrorEnv(sources, (url, refs) => {
        const mirror = fetch(url, refs);
        if (mirror) held.set(url, mirror);
        return mirror;
    });
    const lock = join(root, lockPath);
    /** @type {Map<string, string>} */
    let locked = new Map();
    if (existsSync(lock)) locked = lockedCommits(readFileSync(lock, "utf8"));
    const missing = sources.some(
        ({ path }) =>
            locked.has(path) && !existsSync(join(root, vendorDir, path)),
    );
    const restore = missing ? restoreConfig(merged, locked) : undefined;
    if (restore) {
        // Should the lock's commits be beyond reach, the sync below fetches
        // every source afresh, as it would have without this.
        const scratch = mkdtempSync(join(tmpdir(), "cgxx-vendir-"));
        const file = join(scratch, "vendir.yml");
        const args = ["sync", "--file", file, "--yes", "--lazy=false"];
        args.push("--lock-file", join(scratch, "vendir.lock.yml"));
        try {
            writeFileSync(file, restore);
            // Only a mirror that still has the lock's commit serves it: a
            // floating tag's mirror may have moved on since.
            const restoring = merged
                .filter(({ path }) => locked.has(path))
                .map(({ git, path }) => ({ git, ref: locked.get(path) ?? "" }));
            const env = mirrorEnv(restoring, (url, commits) => {
                const mirror = held.get(url);
                return mirror &&
                    commits.every((commit) => hasCommit(mirror, commit))
                    ? mirror
                    : undefined;
            });
            withMirrors(env, (env) => run("vendir", args, root, verbose, env));
        } catch {
            console.error(
                "cgxx-vendir: vendor/ could not be restored at the lock's commits; syncing each source afresh",
            );
        } finally {
            rmSync(scratch, { recursive: true, force: true });
        }
    }
    withMirrors(mirrors, (env) =>
        run("vendir", syncArgs(root, sources, locked), root, verbose, env),
    );
    // The lock as vendir writes it is not as prettier formats YAML.
    if (existsSync(join(root, "node_modules/.bin/prettier")))
        run(
            "bun",
            [
                "run",
                "prettier",
                ...(existsSync(join(root, ".config/prettierrc.json"))
                    ? ["--config", ".config/prettierrc.json"]
                    : []),
                "--log-level",
                "warn",
                "--write",
                lockPath,
            ],
            root,
            verbose,
        );
    return 0;
}
