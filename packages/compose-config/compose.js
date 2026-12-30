// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/compose-config/compose.js
//
//

// @ts-check

// Writes the configuration files a tool cannot extend, each from a shared
// file that an installed package declares and the repository's overlay in
// .config/overlay/, and checks that the committed files are current.
//
//   cgxx-compose generate   write each target that differs from its sources
//   cgxx-compose check      fail if a target differs from its sources
//
// A declaration, in the `compose` list of a package.json:
//
//   { "target": ".shellcheckrc", "source": "config.shellcheckrc",
//     "overlay": "shellcheckrc", "format": "lines" }
//
// `lines` appends the overlay's lines to the shared file's, for a tool whose
// directives accumulate. `json` and `toml` merge the overlay into the shared
// file: tables by key, the overlay's value winning, and arrays joined, the
// shared items first. A table that meets an array becomes its first item, as
// a worktrunk hook's table becomes the first step of the overlay's pipeline.
// A `json` or `toml` target is compared by value, its layout left to the
// formatters; one that is written is formatted by Biome or tombi.

import { spawnSync } from "node:child_process";
import {
    existsSync,
    lstatSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { parse as parseToml, stringify as stringifyToml } from "smol-toml";
import {
    composeSection,
    sectionDeclarations,
    sectionDigest,
    sectionsFile,
} from "./sections.js";

const overlayDir = ".config/overlay";

const formats = ["lines", "json", "toml"];

/**
 * @typedef {object} Declaration
 * @property {string} target the file written, relative to the repository
 * @property {string} source the shared file, relative to its package
 * @property {string} [overlay] the overlay's name in .config/overlay/; the
 *     target's file name without a leading dot by default
 * @property {"lines" | "json" | "toml"} format how the two are merged
 */

/**
 * @typedef {Required<Declaration> & { declarer: string, dir: string }} Declared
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
 * @param {string} path
 * @returns {string | undefined}
 */
const readText = (path) => {
    try {
        return readFileSync(path, "utf8");
    } catch {
        return undefined;
    }
};

/**
 * @param {string} dir
 * @returns {any}
 */
const manifest = (dir) => {
    const text = readText(join(dir, "package.json"));
    return text === undefined ? undefined : JSON.parse(text);
};

/**
 * The targets the packages installed in node_modules declare, one each.
 * @param {string} root
 * @returns {Declared[]}
 */
export function declarations(root) {
    /** @type {Map<string, Declared>} */
    const found = new Map();
    /** @param {string} dir */
    const read = (dir) => {
        const pkg = manifest(dir);
        if (!Array.isArray(pkg?.compose)) return;
        for (const entry of pkg.compose) {
            for (const key of ["target", "source", "format"])
                if (typeof entry?.[key] !== "string")
                    throw new Error(
                        `${pkg.name} declares a compose target without a ${key}`,
                    );
            if (!formats.includes(entry.format))
                throw new Error(
                    `${pkg.name} composes ${entry.target} in an unknown format, ${entry.format}`,
                );
            const existing = found.get(entry.target);
            if (existing)
                throw new Error(
                    `${existing.declarer} and ${pkg.name} both compose ${entry.target}`,
                );
            found.set(entry.target, {
                target: entry.target,
                source: entry.source,
                overlay:
                    entry.overlay ??
                    (entry.target.split("/").at(-1) ?? "").replace(/^\./, ""),
                format: entry.format,
                declarer: pkg.name,
                dir,
            });
        }
    };
    const modules = join(root, "node_modules");
    for (const name of entries(modules).sort()) {
        if (name.startsWith(".")) continue;
        if (!name.startsWith("@")) read(join(modules, name));
        else
            for (const scoped of entries(join(modules, name)).sort())
                read(join(modules, name, scoped));
    }
    return [...found.values()].sort((a, b) =>
        a.target < b.target ? -1 : a.target > b.target ? 1 : 0,
    );
}

/** @param {unknown} value */
const isTable = (value) => {
    if (value === null || typeof value !== "object" || Array.isArray(value))
        return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
};

/**
 * The overlay merged into the shared value.
 * @param {unknown} shared
 * @param {unknown} overlay
 * @returns {unknown}
 */
export function merge(shared, overlay) {
    if (overlay === undefined) return shared;
    if (isTable(shared) && isTable(overlay)) {
        /** @type {Record<string, unknown>} */
        const merged = { .../** @type {object} */ (shared) };
        for (const [key, value] of Object.entries(
            /** @type {object} */ (overlay),
        ))
            merged[key] = Object.hasOwn(merged, key)
                ? merge(merged[key], value)
                : value;
        return merged;
    }
    if (Array.isArray(shared) || Array.isArray(overlay))
        return [
            ...(Array.isArray(shared) ? shared : [shared]),
            ...(Array.isArray(overlay) ? overlay : [overlay]),
        ];
    return overlay;
}

/**
 * Equal values, tables compared by key whatever their order.
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
export function same(a, b) {
    if (isTable(a) && isTable(b)) {
        const keys = Object.keys(/** @type {object} */ (a));
        return (
            keys.length === Object.keys(/** @type {object} */ (b)).length &&
            keys.every(
                (key) =>
                    Object.hasOwn(/** @type {object} */ (b), key) &&
                    same(
                        /** @type {any} */ (a)[key],
                        /** @type {any} */ (b)[key],
                    ),
            )
        );
    }
    if (Array.isArray(a) && Array.isArray(b))
        return a.length === b.length && a.every((item, i) => same(item, b[i]));
    if (a instanceof Date && b instanceof Date)
        return a.toISOString() === b.toISOString();
    return a === b;
}

// The lines of a file header that sync-header-metadata keeps: the modeline,
// the licence and the repository and path banner.
const bannerLine =
    /^(#\s*vim:.*|#\s*SPDX-License-Identifier:.*|#:schema .*|#|#\s+~\S+\.git|#\s+::: :\/.*|)$/;

/**
 * A file's text without its leading banner, which belongs to the file, not
 * to what it says.
 * @param {string} text
 */
export function body(text) {
    const lines = text.split("\n");
    let end = 0;
    let blank = 0;
    while (end < lines.length && bannerLine.test(lines[end])) {
        if (lines[end] === "") blank = end + 1;
        end++;
    }
    return lines
        .slice(end === lines.length ? end : blank)
        .join("\n")
        .trim();
}

const marker = "# Written by cgxx-compose";

/**
 * Wraps words into comment lines of at most 76 characters.
 * @param {string} text
 */
const comment = (text) => {
    const lines = [];
    let line = "#";
    for (const word of text.split(" ")) {
        if (line.length + word.length + 1 > 76) {
            lines.push(line);
            line = "#";
        }
        line += ` ${word}`;
    }
    lines.push(line);
    return lines.join("\n");
};

/**
 * The comment saying where a target comes from.
 * @param {Declared} declared
 * @param {boolean} overlaid whether the repository has an overlay
 */
function note(declared, overlaid) {
    const overlay = `${overlayDir}/${declared.overlay}`;
    const from = `Written by cgxx-compose from ${declared.declarer}'s ${declared.source}`;
    return `#\n${comment(
        overlaid
            ? `${from} and ${overlay}. Change the overlay, then run \`mise run format\`.`
            : `${from}. Add to it in ${overlay}, then run \`mise run format\`.`,
    )}\n#\n\n`;
}

/**
 * The repository's owner/name, from its origin remote.
 * @param {string} root
 */
function slugOf(root) {
    const result = spawnSync("git", ["remote", "get-url", "origin"], {
        cwd: root,
        encoding: "utf8",
    });
    const match = /[:/]([^/:\s]+\/[^/\s]+?)(?:\.git)?\s*$/.exec(
        result.status === 0 ? result.stdout : "",
    );
    return match?.[1];
}

/**
 * A new target's header: the shared file's modeline, the repository's
 * licence and its repository and path banner.
 * @param {Declared} declared
 * @param {string} shared the shared file's text
 * @param {string} root
 */
function header(declared, shared, root) {
    const lines = [];
    const modeline = shared.split("\n")[0];
    if (/^#\s*vim:/.test(modeline)) lines.push(modeline);
    const license = manifest(root)?.license;
    if (typeof license === "string")
        lines.push(`# SPDX-License-Identifier: ${license}`);
    if (lines.length) lines.push("");
    const slug = slugOf(root);
    if (slug)
        lines.push(
            "#",
            "#",
            `# ~${slug}.git`,
            `# ::: :/${declared.target}`,
            "#",
            "#",
            "",
        );
    return lines.length ? `${lines.join("\n")}\n` : "";
}

/**
 * The existing target's header, up to the note, if it has one.
 * @param {string} text
 */
function existingHeader(text) {
    const lines = text.split("\n");
    const at = lines.findIndex((line) => line.startsWith(marker));
    if (at < 0) return undefined;
    const start = at > 0 && lines[at - 1] === "#" ? at - 1 : at;
    const kept = lines.slice(0, start).join("\n");
    return kept ? `${kept}\n` : "";
}

/**
 * @typedef {object} Composed
 * @property {string} text what the target should hold
 * @property {boolean} current whether the target holds it already
 */

/**
 * What a target should hold, and whether it does.
 * @param {Declared} declared
 * @param {string} root
 * @returns {Composed}
 */
export function compose(declared, root) {
    const sharedPath = join(declared.dir, declared.source);
    const shared = readText(sharedPath);
    if (shared === undefined)
        throw new Error(`${declared.declarer} has no ${declared.source}`);
    const overlay = readText(join(root, overlayDir, declared.overlay));
    const path = join(root, declared.target);
    const linked = existsSync(path) && lstatSync(path).isSymbolicLink();
    const existing = linked ? undefined : readText(path);

    if (declared.format === "json") {
        const value = merge(
            JSON.parse(shared),
            overlay === undefined ? undefined : JSON.parse(overlay),
        );
        return {
            text: `${JSON.stringify(value, null, 4)}\n`,
            current:
                existing !== undefined && same(JSON.parse(existing), value),
        };
    }

    const top =
        (existing === undefined ? undefined : existingHeader(existing)) ??
        header(declared, shared, root);
    const lead = top + note(declared, overlay !== undefined);

    if (declared.format === "toml") {
        const value = merge(
            parseToml(shared),
            overlay === undefined ? undefined : parseToml(overlay),
        );
        return {
            text: `${lead}${stringifyToml(value).trim()}\n`,
            current:
                existing !== undefined &&
                existing.includes(lead) &&
                same(parseToml(existing), value),
        };
    }

    const parts = [body(shared), overlay === undefined ? "" : body(overlay)];
    const text = `${lead}${parts.filter(Boolean).join("\n\n")}\n`;
    return { text, current: existing === text };
}

/**
 * Lets the house formatter lay out a target that was written, if it is
 * installed: the formatting steps check it as any other file.
 * @param {Declared} declared
 * @param {string} root
 */
function layOut(declared, root) {
    const command =
        declared.format === "toml"
            ? ["tombi", "format", "--offline", declared.target]
            : declared.format === "json"
              ? ["biome", "format", "--write", declared.target]
              : undefined;
    if (command)
        spawnSync(command[0], command.slice(1), { cwd: root, stdio: "ignore" });
}

/** @param {string[]} argv */
export function main(argv, root = process.cwd()) {
    const [command, ...rest] = argv;
    if (command === "digest") {
        // Each declared section's, or those of the ids given.
        const sections = sectionDeclarations(root).filter(
            (declared) => !rest.length || rest.includes(declared.id),
        );
        if (!sections.length) {
            console.error(
                `No section in ${sectionsFile} is named ${rest.join(", ")}`,
            );
            return 1;
        }
        for (const declared of sections)
            console.log(
                `${declared.file} ${declared.id} ${sectionDigest(declared, root)}`,
            );
        return 0;
    }
    if (rest.length || !["generate", "check"].includes(command ?? "")) {
        console.error("Usage: cgxx-compose generate|check|digest [id…]");
        return 2;
    }
    const stale = [];
    for (const declared of declarations(root)) {
        const { text, current } = compose(declared, root);
        if (current) continue;
        if (command === "check") {
            stale.push(declared.target);
            continue;
        }
        const path = join(root, declared.target);
        mkdirSync(dirname(path), { recursive: true });
        rmSync(path, { force: true });
        writeFileSync(path, text);
        layOut(declared, root);
    }
    // Each file's sections are composed in turn on its text in memory, and
    // a file is written only once all of every file's sections compose:
    // any that cannot leaves every file as it was.
    const staleSections = [];
    /** @type {Map<string, string>} */
    const composed = new Map();
    for (const declared of sectionDeclarations(root)) {
        const { text, current } = composeSection(
            declared,
            root,
            composed.get(declared.file),
        );
        composed.set(declared.file, text);
        if (!current) staleSections.push(`${declared.file}'s ${declared.id}`);
    }
    if (command === "generate") {
        for (const [file, text] of composed)
            if (readFileSync(join(root, file), "utf8") !== text)
                writeFileSync(join(root, file), text);
        staleSections.length = 0;
    }
    if (stale.length) {
        console.error(
            `${stale.join(", ")} ${stale.length === 1 ? "differs" : "differ"} from the shared files and ${overlayDir}/: run \`mise run format\``,
        );
    }
    if (staleSections.length) {
        console.error(
            `${staleSections.join(", ")} ${staleSections.length === 1 ? "section differs" : "sections differ"} from the packages ${sectionsFile} names: run \`mise run format\``,
        );
    }
    return stale.length || staleSections.length ? 1 : 0;
}
