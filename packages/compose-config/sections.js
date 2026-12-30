// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/compose-config/sections.js
//
//

// @ts-check

// Sections of a file written by hand, such as AGENTS.md, that a package
// owns: the repository declares each in .config/sections.toml, naming the
// package's file it holds, and the section sits between two markers. Only
// the text between them is ever written; every byte outside is the
// repository's. Nothing is taken from a package the repository does not
// name, however it was installed.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseToml } from "smol-toml";

export const sectionsFile = ".config/sections.toml";

/**
 * @typedef {object} Exception
 * @property {string} digest the digest of the package's text the
 *     repository reviewed when it chose its own, as `sha256:<hex>`
 * @property {string} reason why the repository's text differs
 */

/**
 * @typedef {object} Section
 * @property {string} id the section's name in its markers
 * @property {string} file the file holding it, relative to the repository
 * @property {string} source the package's file, as `<package>/<path>`
 * @property {Exception} [exception] the repository keeps its own text
 */

/** @param {string} path */
const readText = (path) => {
    try {
        return readFileSync(path, "utf8");
    } catch {
        return undefined;
    }
};

/** @param {string} text */
export const digest = (text) =>
    `sha256:${createHash("sha256").update(text).digest("hex")}`;

/** @param {string} id */
const markers = (id) => ({
    begin: `<!-- section:${id} -->`,
    end: `<!-- /section:${id} -->`,
});

/**
 * The sections the repository declares; none without the file.
 * @param {string} root
 * @returns {Section[]}
 */
export function sectionDeclarations(root) {
    const text = readText(join(root, sectionsFile));
    if (text === undefined) return [];
    const parsed = /** @type {{ section?: unknown }} */ (parseToml(text));
    const list = parsed.section ?? [];
    if (!Array.isArray(list))
        throw new Error(`${sectionsFile}: section must be an array of tables`);
    const seen = new Set();
    return list.map((entry, index) => {
        const where = `${sectionsFile}: section ${index + 1}`;
        for (const key of ["id", "file", "source"])
            if (typeof entry?.[key] !== "string" || !entry[key])
                throw new Error(`${where} has no ${key}`);
        if (!/^[a-z0-9][a-z0-9-]*$/.test(entry.id))
            throw new Error(`${where}: id must be lowercase words and hyphens`);
        if (entry.file.startsWith("/") || entry.file.split("/").includes(".."))
            throw new Error(`${where}: file must be inside the repository`);
        const key = `${entry.file}#${entry.id}`;
        if (seen.has(key))
            throw new Error(
                `${where}: ${entry.file} declares ${entry.id} twice`,
            );
        seen.add(key);
        const { exception } = entry;
        if (exception !== undefined) {
            if (
                typeof exception?.digest !== "string" ||
                !/^sha256:[0-9a-f]{64}$/.test(exception.digest)
            )
                throw new Error(
                    `${where}: an exception needs the digest it reviewed, as sha256:<hex>`,
                );
            if (
                typeof exception.reason !== "string" ||
                !exception.reason.trim()
            )
                throw new Error(`${where}: an exception needs a reason`);
        }
        return /** @type {Section} */ ({
            id: entry.id,
            file: entry.file,
            source: entry.source,
            ...(exception ? { exception } : {}),
        });
    });
}

/**
 * The package's text for a section, from node_modules.
 * @param {Section} declared
 * @param {string} root
 */
function sourceText(declared, root) {
    const parts = declared.source.split("/");
    const length = parts[0]?.startsWith("@") ? 2 : 1;
    const name = parts.slice(0, length).join("/");
    const path = parts.slice(length).join("/");
    if (!path)
        throw new Error(
            `${sectionsFile}: ${declared.id}'s source names no file in ${name}`,
        );
    const text = readText(join(root, "node_modules", name, path));
    if (text === undefined)
        throw new Error(
            `${declared.source}, the source of ${declared.file}'s ${declared.id} section, is missing: is ${name} installed?`,
        );
    return `${fragmentBody(text)}\n`;
}

/**
 * A fragment's text without the header and modeline its own repository
 * gives every Markdown file: they describe the fragment, not the section.
 * @param {string} text
 */
export function fragmentBody(text) {
    let lines = text.split("\n");
    const blank = () => {
        while (lines[0]?.trim() === "") lines = lines.slice(1);
    };
    if (lines[0] === "---") {
        const close = lines.indexOf("---", 1);
        if (close > 0) lines = lines.slice(close + 1);
    }
    blank();
    if (lines[0]?.startsWith("<!--")) {
        const close = lines.findIndex((line) => line.includes("-->"));
        if (close >= 0) lines = lines.slice(close + 1);
    }
    blank();
    while (
        lines.length &&
        (lines.at(-1)?.trim() === "" ||
            /^<!-- vim:.*-->$/.test(lines.at(-1) ?? ""))
    )
        lines = lines.slice(0, -1);
    return lines.join("\n");
}

/**
 * The digest of a section's text as its package now gives it, for an
 * exception to record once the change is reviewed.
 * @param {Section} declared
 * @param {string} root
 */
export const sectionDigest = (declared, root) =>
    digest(sourceText(declared, root));

/**
 * What the section's file should hold, and whether it does. Throws where
 * writing cannot help: a missing file, source or marker, markers that are
 * ambiguous, or an exception reviewed against other text than the
 * package's now.
 * @param {Section} declared
 * @param {string} root
 * @param {string} [existing] the file's text, if not as on disk: as the
 *     sections before this one in the same file leave it
 * @returns {{ text: string, current: boolean }}
 */
export function composeSection(
    declared,
    root,
    existing = readText(join(root, declared.file)),
) {
    const { id, file } = declared;
    if (existing === undefined)
        throw new Error(`${file} is missing, but holds the ${id} section`);
    const shared = sourceText(declared, root);
    const { begin, end } = markers(id);
    const lines = existing.split("\n");
    /** @param {string} marker */
    const at = (marker) =>
        lines.flatMap((line, index) => (line === marker ? [index] : []));
    const begins = at(begin);
    const ends = at(end);
    if (begins.length !== 1 || ends.length !== 1)
        throw new Error(
            `${file} must hold one ${begin} and one ${end}, on lines of their own; it holds ${begins.length} and ${ends.length}`,
        );
    const [first = 0] = begins;
    const [last = 0] = ends;
    if (last < first)
        throw new Error(`${file}'s ${end} comes before its ${begin}`);
    const { exception } = declared;
    if (exception) {
        const now = digest(shared);
        if (exception.digest !== now)
            throw new Error(
                `${file}'s ${id} section keeps its own text, reviewed against ${exception.digest}, but ${declared.source} is now ${now}: review the change, then update the exception`,
            );
        return { text: existing, current: true };
    }
    const text = [
        ...lines.slice(0, first + 1),
        ...shared.replace(/\n$/, "").split("\n"),
        ...lines.slice(last),
    ].join("\n");
    return { text, current: text === existing };
}
