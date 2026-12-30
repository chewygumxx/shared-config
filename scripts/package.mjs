// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
// ~chewygumxx/shared-config.git
// ::: :/scripts/package.mjs
//

// @ts-check

// Creates the workspace packages of this repository and declares what a
// collection package is composed of:
//
//   package.mjs new <name> --description <text> --scope <scope> [--title <t>]
//   package.mjs add <collection> <package>...
//   package.mjs remove <collection> <package>...
//   package.mjs sync
//   package.mjs check
//   package.mjs bootstrap [<name>...]
//
// A new package starts at 0.0.0, under the root's licence, with its LICENSE
// and the texts in LICENSES/ that the licence names, and is registered with
// Release Please, the commit scopes and the README's table. A collection pins each member
// exactly: a workspace package at its workspace version, any other at the
// version bun.lock resolves, else npm's latest. Members that ship agent
// skills are listed in the collection's `skills` field, which the skills
// CLI follows to find them; sync rewrites those fields after a member
// gains or loses its skills.
//
// bootstrap publishes the first version of each new package by hand, as
// trusted publishing can only be set up for a package npm already has, then
// trusts this repository's publish.yaml to publish the rest. npm asks for
// the maintainer's 2FA, so run it in a terminal. It stops at the first
// failure, so no package is trusted before it is published, and a second
// run picks up where the first stopped.

import { cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { run } from "../packages/create-repo/lib/run.js";

const componentPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const releaseConfig = ".config/release-please.json";
const releaseManifest = ".config/release-please-manifest.json";

/** @param {string} path */
const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));

/**
 * @param {string} path
 * @param {unknown} value
 */
const writeJson = (path, value) =>
    writeFile(path, `${JSON.stringify(value, null, 4)}\n`);

/**
 * @template T
 * @param {Record<string, T>} record
 * @returns {Record<string, T>}
 */
const sorted = (record) =>
    Object.fromEntries(
        Object.entries(record).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );

/**
 * The licence and exception identifiers in an SPDX expression, each of
 * which has its text in LICENSES/, as REUSE keeps them.
 * @param {string} expression
 */
export function licenceIds(expression) {
    const ids = expression
        .split(/[\s()]+/)
        .filter((token) => token && !/^(?:AND|OR|WITH)$/i.test(token));
    return [...new Set(ids)];
}

/**
 * Wraps words greedily to lines of at most `width` characters, each
 * starting with `indent`.
 * @param {string} text
 * @param {number} width
 * @param {string} [indent]
 */
export function wrap(text, width, indent = "") {
    const lines = [];
    let line = "";
    for (const word of text.split(/\s+/).filter(Boolean)) {
        if (line && indent.length + line.length + 1 + word.length > width) {
            lines.push(indent + line);
            line = word;
        } else line = line ? `${line} ${word}` : word;
    }
    if (line) lines.push(indent + line);
    return lines;
}

/**
 * The owner, repository and scope this repository publishes under, from the
 * root manifest's `github:owner/repo` repository.
 * @param {string} root
 */
async function identity(root) {
    const pkg = await readJson(join(root, "package.json"));
    const repository =
        typeof pkg.repository === "string"
            ? pkg.repository
            : pkg.repository?.url;
    const match = /github[:/.](?:com\/)?([^/]+)\/([^/.#]+)/.exec(
        repository ?? "",
    );
    if (!match)
        throw new Error("The root package.json names no GitHub repository");
    const [, owner, repo] = match;
    return { owner, repo, scope: `@${owner}`, license: pkg.license };
}

/**
 * The workspace packages by npm name.
 * @param {string} root
 * @returns {Promise<Map<string, { dir: string, path: string, pkg: any }>>}
 */
async function workspaces(root) {
    const found = new Map();
    for (const dir of (await readdir(join(root, "packages"))).sort()) {
        const path = join(root, "packages", dir, "package.json");
        const pkg = await readJson(path).catch(() => undefined);
        if (pkg?.name) found.set(pkg.name, { dir, path, pkg });
    }
    return found;
}

/**
 * @param {string} text
 * @param {{ name: string, title: string, description: string }} scope
 */
export function addCommitScope(text, { name, title, description }) {
    if (text.includes(`name: ${JSON.stringify(name)},`))
        throw new Error(`The commit scope ${name} already exists`);
    const end = /\n {4}\],\n\}\);\n/;
    if (!end.test(text))
        throw new Error(
            "Cannot find the end of the scopes in .commitlintrc.mts",
        );
    return text.replace(
        end,
        () =>
            `\n        {\n` +
            `            name: ${JSON.stringify(name)},\n` +
            `            fullName: ${JSON.stringify(title)},\n` +
            `            description: ${JSON.stringify(description)},\n` +
            `        },\n    ],\n});\n`,
    );
}

/**
 * Adds a row to the README's package table and realigns its columns.
 * @param {string} text
 * @param {string[]} row
 */
export function addTableRow(text, row) {
    const lines = text.split("\n");
    const start = lines.findIndex((line) => /^\| Package\b/.test(line));
    if (start === -1) throw new Error("Cannot find the README's package table");
    let end = start;
    while (lines[end + 1]?.startsWith("|")) end++;
    /** @param {string} line */
    const cells = (line) =>
        line
            .slice(1, -1)
            .split(" | ")
            .map((cell) => cell.trim());
    const rows = lines.slice(start, end + 1).map(cells);
    // A shorter row leaves the columns before its last cell empty.
    const width = rows[0].length;
    rows.push([
        ...row.slice(0, -1),
        ...Array(Math.max(0, width - row.length)).fill(""),
        ...row.slice(-1),
    ]);
    const widths = rows[0].map((_, i) =>
        Math.max(...rows.map((cells) => cells[i].length)),
    );
    const rendered = rows.map((cells, i) =>
        i === 1
            ? `| ${widths.map((width) => "-".repeat(width)).join(" | ")} |`
            : `| ${cells.map((cell, j) => cell.padEnd(widths[j])).join(" | ")} |`,
    );
    lines.splice(start, end - start + 1, ...rendered);
    return lines.join("\n");
}

/**
 * @param {string} root
 * @param {{ name: string, description: string, scope: string, title?: string, keywords?: string[], date?: string }} options
 */
export async function createPackage(root, options) {
    const { name, description, scope, keywords = [] } = options;
    if (!componentPattern.test(name))
        throw new Error(`${name} is not a lowercase, hyphenated package name`);
    const title = options.title ?? name;
    const date = options.date ?? new Date().toISOString().slice(0, 10);
    const { owner, repo, scope: npmScope, license } = await identity(root);
    const npmName = `${npmScope}/${name}`;
    const dir = join(root, "packages", name);
    if ((await workspaces(root)).has(npmName))
        throw new Error(`${npmName} already exists`);
    await mkdir(dir);

    await writeJson(join(dir, "package.json"), {
        name: npmName,
        version: "0.0.0",
        description,
        keywords,
        homepage: `https://github.com/${owner}/${repo}/tree/main/packages/${name}#readme`,
        repository: {
            type: "git",
            url: `git+https://github.com/${owner}/${repo}.git`,
            directory: `packages/${name}`,
        },
        license,
        publishConfig: { access: "public", provenance: true },
    });
    await writeFile(
        join(dir, "README.md"),
        [
            "---",
            `ctime: ${date}`,
            `mtime: ${date}`,
            `spdx: ${license}`,
            `title: "${npmName}"`,
            "description: >-",
            ...wrap(description, 80, "  "),
            "tags:",
            ...["npm", "config", ...keywords].map((tag) => `  - ${tag}`),
            "---",
            "",
            "<!--",
            "   -",
            `   - ~${owner}/${repo}.git`,
            `   - ::: :/packages/${name}/README.md`,
            "   -",
            "   -->",
            "",
            `# ${npmName}`,
            "",
            ...wrap(`${description}.`, 80),
            "",
            "<!-- vim:set expandtab shiftwidth=2 filetype=markdown foldlevel=3: -->",
            "",
        ].join("\n"),
    );
    await cp(join(root, "LICENSE"), join(dir, "LICENSE"));
    const ids = typeof license === "string" ? licenceIds(license) : [];
    if (ids.length) await mkdir(join(dir, "LICENSES"));
    for (const id of ids)
        await cp(
            join(root, "LICENSES", `${id}.txt`),
            join(dir, "LICENSES", `${id}.txt`),
        );

    const config = await readJson(join(root, releaseConfig));
    config.packages = sorted({
        ...config.packages,
        [`packages/${name}`]: {
            "bump-minor-pre-major": true,
            component: name,
            "initial-version": "0.1.0",
        },
    });
    await writeJson(join(root, releaseConfig), config);
    const manifest = await readJson(join(root, releaseManifest));
    await writeJson(
        join(root, releaseManifest),
        sorted({ ...manifest, [`packages/${name}`]: "0.0.0" }),
    );

    const commitlint = join(root, ".commitlintrc.mts");
    await writeFile(
        commitlint,
        addCommitScope(await readFile(commitlint, "utf8"), {
            name: scope,
            title,
            description: npmName,
        }),
    );
    const readme = join(root, "README.md");
    await writeFile(
        readme,
        addTableRow(await readFile(readme, "utf8"), [
            `[\`${npmName}\`](https://www.npmjs.com/package/${npmName})`,
            description,
        ]),
    );
    return { dir, npmName };
}

/**
 * The version to pin a collection member at.
 * @param {string} root
 * @param {string} name
 * @param {Map<string, { pkg: any }>} members the workspace packages
 */
async function pinFor(root, name, members) {
    const workspace = members.get(name);
    if (workspace) return workspace.pkg.version;
    const lock = Bun.JSONC.parse(
        await readFile(join(root, "bun.lock"), "utf8"),
    );
    const resolved = lock.packages?.[name]?.[0];
    if (typeof resolved === "string" && !resolved.includes("@workspace:"))
        return resolved.slice(resolved.lastIndexOf("@") + 1);
    const { stdout } = await run("npm", ["view", name, "version"], {
        capture: true,
    });
    return stdout.trim();
}

/**
 * Whether a package offers agent skills: its own under skills/, or those of
 * the packages its `skills` field names.
 * @param {string} root
 * @param {{ dir: string, pkg: any } | undefined} member
 */
async function shipsSkills(root, member) {
    if (!member) return false;
    if (Array.isArray(member.pkg.skills) && member.pkg.skills.length)
        return true;
    const entries = await readdir(
        join(root, "packages", member.dir, "skills"),
        {
            withFileTypes: true,
        },
    ).catch(() => []);
    return entries.some((entry) => entry.isDirectory());
}

/**
 * The `skills` field a collection needs for its members.
 * @param {string} root
 * @param {Record<string, string>} dependencies
 * @param {Map<string, { dir: string, pkg: any }>} members
 */
async function skillsField(root, dependencies, members) {
    const names = [];
    for (const name of Object.keys(dependencies))
        if (await shipsSkills(root, members.get(name)))
            names.push(`npm:${name}`);
    return names;
}

/**
 * @param {string} root
 * @param {string} collection the collection's directory under packages/
 * @param {{ add?: string[], remove?: string[], sync?: boolean }} change
 *     sync re-pins the workspace members at their workspace versions
 */
export async function compose(
    root,
    collection,
    { add = [], remove = [], sync = false },
) {
    const members = await workspaces(root);
    const entry = [...members.values()].find(({ dir }) => dir === collection);
    if (!entry) throw new Error(`No package in packages/${collection}`);
    const { pkg, path } = entry;
    const dependencies = { ...pkg.dependencies };
    for (const name of remove) {
        if (!(name in dependencies))
            throw new Error(`${pkg.name} does not depend on ${name}`);
        delete dependencies[name];
    }
    if (sync)
        for (const name of Object.keys(dependencies)) {
            const member = members.get(name);
            if (member) dependencies[name] = member.pkg.version;
        }
    for (const name of add) {
        if (name === pkg.name) throw new Error(`${name} cannot contain itself`);
        dependencies[name] = await pinFor(root, name, members);
    }
    const skills = await skillsField(root, dependencies, members);
    const { dependencies: _, skills: __, ...rest } = pkg;
    const next = { ...rest };
    if (Object.keys(dependencies).length)
        next.dependencies = sorted(dependencies);
    if (skills.length) next.skills = skills;
    await writeJson(path, next);
    return next;
}

/**
 * The problems with each collection's pins and skills: every workspace
 * member pinned at its workspace version, and the skills field complete.
 * @param {string} root
 */
export async function checkCollections(root) {
    const members = await workspaces(root);
    const problems = [];
    for (const { pkg } of members.values()) {
        for (const [name, pin] of Object.entries(pkg.dependencies ?? {})) {
            const member = members.get(name);
            if (member && member.pkg.version !== pin)
                problems.push(
                    `${pkg.name} pins ${name} ${pin}, but the workspace is at ${member.pkg.version}`,
                );
        }
        const expected = await skillsField(
            root,
            pkg.dependencies ?? {},
            members,
        );
        const actual = Array.isArray(pkg.skills) ? pkg.skills : [];
        const missing = expected.filter((name) => !actual.includes(name));
        if (missing.length)
            problems.push(
                `${pkg.name} lacks the skills of ${missing.join(", ")}`,
            );
    }
    return problems;
}

/**
 * Whether npm has any version of the package. npm accepts a new package
 * before the registry serves it, so a 404 can still mean published.
 * @param {string} name
 */
async function published(name) {
    try {
        await run("npm", ["view", name, "version"], { capture: true });
        return true;
    } catch (error) {
        if (/E404/.test(String(/** @type {Error} */ (error).message)))
            return false;
        throw error;
    }
}

/**
 * Whether npm trusts the repository's publish.yaml for the package.
 * @param {string} name
 * @param {string} repository owner/repo
 */
async function trusted(name, repository) {
    const { stdout } = await run("npm", ["trust", "list", name], {
        capture: true,
    });
    return trustListed(stdout, repository);
}

/**
 * @param {string} list the output of `npm trust list`
 * @param {string} repository owner/repo
 */
export function trustListed(list, repository) {
    return list
        .split(/\n\s*\n/)
        .some(
            (entry) =>
                /^file: publish\.yaml$/m.test(entry) &&
                entry
                    .split("\n")
                    .some(
                        (line) => line.trim() === `repository: ${repository}`,
                    ),
        );
}

/**
 * Publishes the package's first version, counting a version npm already
 * holds, perhaps still processing, as published.
 * @param {string} cwd
 */
async function publishFirst(cwd) {
    try {
        await run(
            "npm",
            [
                "publish",
                "--access",
                "public",
                "--provenance=false",
                "--ignore-scripts",
            ],
            { cwd, capture: true },
        );
    } catch (error) {
        const message = String(/** @type {Error} */ (error).message);
        if (!/previously published|cannot publish over/i.test(message))
            throw error;
    }
}

/**
 * @param {string} root
 * @param {string[]} dirs the packages to bootstrap, or every public one
 */
async function bootstrap(root, dirs) {
    const { owner, repo } = await identity(root);
    const repository = `${owner}/${repo}`;
    const members = [...(await workspaces(root)).values()].filter(
        ({ dir, pkg }) => !pkg.private && (!dirs.length || dirs.includes(dir)),
    );
    for (const dir of dirs)
        if (!members.some((member) => member.dir === dir))
            throw new Error(`No public package in packages/${dir}`);
    for (const { dir, pkg } of members) {
        if (!(await published(pkg.name))) {
            console.log(`Publishing ${pkg.name}@${pkg.version} by hand`);
            await publishFirst(join(root, "packages", dir));
        }
        if (await trusted(pkg.name, repository)) {
            console.log(`${pkg.name} is trusted already`);
            continue;
        }
        console.log(`Trusting ${repository} publish.yaml for ${pkg.name}`);
        await run(
            "npm",
            [
                "trust",
                "github",
                pkg.name,
                "--repo",
                repository,
                "--file",
                "publish.yaml",
                "--allow-publish",
                "--yes",
            ],
            { capture: true },
        );
    }
}

async function main() {
    const root = process.cwd();
    const { positionals, values } = parseArgs({
        allowPositionals: true,
        options: {
            description: { type: "string" },
            scope: { type: "string" },
            title: { type: "string" },
            keyword: { type: "string", multiple: true },
        },
    });
    const [command, target, ...rest] = positionals;
    if (command === "new" && target && !rest.length) {
        if (!values.description || !values.scope)
            throw new Error("new needs --description and --scope");
        const { npmName } = await createPackage(root, {
            name: target,
            description: values.description,
            scope: values.scope,
            title: values.title,
            keywords: values.keyword,
        });
        await run(
            "bun",
            ["run", "sort-package-json", `packages/${target}/package.json`],
            {
                capture: true,
            },
        );
        await run("bun", ["install", "--lockfile-only", "--ignore-scripts"], {
            capture: true,
        });
        console.log(`Created ${npmName} in packages/${target}`);
    } else if (
        (command === "add" || command === "remove") &&
        target &&
        rest.length
    ) {
        await compose(root, target, { [command]: rest });
        await run(
            "bun",
            ["run", "sort-package-json", `packages/${target}/package.json`],
            { capture: true },
        );
        await run("bun", ["install", "--lockfile-only", "--ignore-scripts"], {
            capture: true,
        });
    } else if (command === "sync" && !target) {
        for (const { dir, pkg } of (await workspaces(root)).values())
            if (pkg.dependencies) await compose(root, dir, { sync: true });
        await run(
            "bun",
            ["run", "sort-package-json", "packages/*/package.json"],
            {
                capture: true,
            },
        );
    } else if (command === "bootstrap") {
        await bootstrap(root, positionals.slice(1));
    } else if (command === "check" && !target) {
        const problems = await checkCollections(root);
        for (const problem of problems) console.error(problem);
        if (problems.length) process.exitCode = 1;
    } else {
        console.error(
            "Usage: package.mjs new <name> --description <text> --scope <scope> [--title <title>] [--keyword <keyword>]...\n" +
                "       package.mjs add|remove <collection> <package>...\n" +
                "       package.mjs sync\n" +
                "       package.mjs check\n" +
                "       package.mjs bootstrap [<name>...]",
        );
        process.exitCode = 2;
    }
}

if (import.meta.main) await main();
