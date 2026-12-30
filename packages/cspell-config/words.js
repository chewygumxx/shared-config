// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/cspell-config/words.js
//
//

// @ts-check

// Adds words to a dictionary: the `words` of a CSpell JSON configuration,
// or a word list of one word per line such as en.utf-8.add, kept sorted
// without regard to case. Optionally commits the dictionary alone.
//
//   cgxx-cspell-words add [--file <path>] [--commit] [--type <type>] <word>...
//
// $CGXX_WORDS_FILE and $CGXX_WORDS_TYPE give the defaults of --file and
// --type: .config/cspell.json and chore.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const usage =
    "Usage: cgxx-cspell-words add [--file <path>] [--commit] [--type <type>] <word>...";
const wordPattern = /^[\p{L}\p{N}][\p{L}\p{N}'_-]*$/u;
const headerLimit = 50;

/**
 * @param {string} a
 * @param {string} b
 */
const byWord = (a, b) => {
    const x = a.toLowerCase();
    const y = b.toLowerCase();
    return x < y ? -1 : x > y ? 1 : a < b ? -1 : a > b ? 1 : 0;
};

/**
 * The words not yet known, without regard to case, each once.
 * @param {string[]} known
 * @param {string[]} words
 */
export function unknown(known, words) {
    const seen = new Set(known.map((word) => word.toLowerCase()));
    return words.filter((word) => {
        const key = word.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

/**
 * Adds words to a word list, keeping its leading comments and blank lines.
 * @param {string} text
 * @param {string[]} words
 */
export function addToList(text, words) {
    const lines = text.split("\n");
    if (lines.at(-1) === "") lines.pop();
    let start = 0;
    while (start < lines.length && /^(#|$)/.test(lines[start])) start++;
    const known = lines.slice(start).filter(Boolean);
    const added = unknown(known, words);
    const sorted = [...known, ...added].sort(byWord);
    return {
        added,
        text: `${[...lines.slice(0, start), ...sorted].join("\n")}\n`,
    };
}

/**
 * Adds words to the `words` of a CSpell JSON configuration.
 * @param {string} text
 * @param {string[]} words
 */
export function addToConfig(text, words) {
    const config = JSON.parse(text);
    const known = Array.isArray(config.words) ? config.words : [];
    const added = unknown(known, words);
    config.words = [...known, ...added].sort(byWord);
    return { added, text: `${JSON.stringify(config, null, 4)}\n` };
}

/**
 * A commit message within the header limit, listing the words in the body
 * when they do not fit in the header.
 * @param {string} type
 * @param {string[]} words
 */
export function message(type, words) {
    const header = `${type}: Know ${words.join(", ")}`;
    if (header.length <= headerLimit) return [header];
    return [
        `${type}: Know ${words.length} words`,
        words.map((word) => `- ${word}`).join("\n"),
    ];
}

/**
 * @param {string} file
 * @param {string[]} args
 */
function run(file, args) {
    const result = spawnSync(file, args, { stdio: "inherit" });
    if (result.status !== 0)
        throw new Error(`${file} ${args.join(" ")} failed`);
}

/** @param {string[]} argv */
export async function main(argv) {
    const { positionals, values } = parseArgs({
        args: argv,
        allowPositionals: true,
        options: {
            file: { type: "string" },
            type: { type: "string" },
            commit: { type: "boolean" },
        },
    });
    const [command, ...words] = positionals;
    if (command !== "add" || !words.length) {
        console.error(usage);
        return 2;
    }
    const invalid = words.filter((word) => !wordPattern.test(word));
    if (invalid.length) {
        console.error(`Not words: ${invalid.join(", ")}`);
        return 2;
    }
    const file =
        values.file ?? process.env.CGXX_WORDS_FILE ?? ".config/cspell.json";
    const type = values.type ?? process.env.CGXX_WORDS_TYPE ?? "chore";
    const text = readFileSync(file, "utf8");
    const json = file.endsWith(".json");
    const result = json ? addToConfig(text, words) : addToList(text, words);
    if (!result.added.length) {
        console.log(`${file} knows ${words.join(", ")} already`);
        return 0;
    }
    writeFileSync(file, result.text);
    // Biome lays the JSON out as the format check expects.
    if (json && existsSync("node_modules/.bin/biome"))
        run("bun", ["run", "biome", "format", "--write", file]);
    console.log(`Added ${result.added.join(", ")} to ${file}`);
    if (values.commit) {
        const [header, body] = message(type, result.added);
        run("git", [
            "commit",
            "--quiet",
            "-m",
            header,
            ...(body ? ["-m", body] : []),
            "--",
            file,
        ]);
    }
    return 0;
}
