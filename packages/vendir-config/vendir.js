// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/vendir-config/vendir.js
//
//

// @ts-check

// Vendors the source of dependencies into vendor/ for agents to read, from
// the sources that the installed packages and the repository's package.json
// declare, each at the version the repository pins: see archives.js.
//
//   cgxx-vendir update [--bump]  lock each source's commit and archive
//   cgxx-vendir restore          make vendor/ match the lock, offline once
//                                the archives are cached; setup runs it
//   cgxx-vendir check            fail if the lock misses a declaration
//   cgxx-vendir sync             update, then restore
//   cgxx-vendir export <dir>     copy the lock's cached archives to <dir>
//   cgxx-vendir import <dir>     cache the lock's archives from <dir>, so
//                                a restore needs no host
//
// A source, in the `vendir` list of a package.json:
//
//   { "path": "hk", "git": "https://github.com/jdx/hk",
//     "ref": "v{version}", "from": "mise:hk" }
//
// `excludePaths`, globs from the repository's root, leaves paths out of
// the tree, such as links into a node_modules/ it does not commit.
//
// `from` gives {version}: `mise:<tool>` the version mise pins for a tool,
// `mise` the newest min_version of the repository's own mise configuration,
// and `npm:<package>` the version installed.
// The repository's own sources replace a package's at the same path.

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import {
    exportArchives,
    importArchives,
    LOCK_PATH,
    OLD_LOCK_PATH,
    restore,
    stale,
    update,
} from "./archives.js";

/** vendir's files, which a first update retires. */
const retired = [".config/vendir.yml", ".config/vendir.lock.yml"];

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
 * The sources to vendor, each with its ref resolved.
 * @param {string} root
 */
function wanted(root) {
    const resolve = resolver(root);
    return merge(declarations(root)).map((source) => ({
        path: source.path,
        git: source.git,
        ref: refOf(source, resolve),
        excludePaths: source.excludePaths,
    }));
}

const usage =
    "Usage: cgxx-vendir update [--bump]|restore|check|sync|export <dir>|import <dir>";

/**
 * @param {string[]} argv
 * @returns {Promise<number>} the exit status
 */
export async function main(argv, root = process.cwd()) {
    const [command, ...rest] = argv;
    /** @param {string} line */
    const log = (line) => console.error(`cgxx-vendir: ${line}`);
    if (command === "export" || command === "import") {
        const dir = rest[0];
        if (rest.length !== 1 || !dir) {
            console.error(usage);
            return 2;
        }
        if (command === "export") {
            const { exported, missing } = exportArchives(root, resolve(dir));
            for (const path of missing)
                log(`${path} is not cached: run \`cgxx-vendir restore\` first`);
            log(`exported ${exported.length} archives to ${dir}`);
            return missing.length ? 1 : 0;
        }
        const { imported, missing, refused } = importArchives(
            root,
            resolve(dir),
        );
        for (const path of missing) log(`${dir} holds no archive of ${path}`);
        for (const path of refused)
            log(`${dir}'s archive of ${path} differs from the lock: refused`);
        log(`imported ${imported.length} archives from ${dir}`);
        return missing.length || refused.length ? 1 : 0;
    }
    const bump = rest.includes("--bump");
    if (
        rest.some((arg) => arg !== "--bump") ||
        (bump && command !== "update" && command !== "sync")
    ) {
        console.error(usage);
        return 2;
    }
    switch (command) {
        case "check": {
            const problems = stale(root, wanted(root));
            if (existsSync(join(root, OLD_LOCK_PATH)))
                problems.push(`the lock has moved from ${OLD_LOCK_PATH}`);
            for (const problem of problems) log(problem);
            if (problems.length)
                log(`${LOCK_PATH} is out of date: run \`mise run vendir\``);
            return problems.length ? 1 : 0;
        }
        case "restore": {
            const report = await restore(root, { log });
            return report.failed.length ? 1 : 0;
        }
        case "generate":
        case "update":
        case "sync": {
            await update(root, wanted(root), { bump, log });
            for (const path of retired)
                rmSync(join(root, path), { force: true });
            if (command !== "sync") return 0;
            return (await restore(root, { log })).failed.length ? 1 : 0;
        }
        default:
            console.error(usage);
            return 2;
    }
}
