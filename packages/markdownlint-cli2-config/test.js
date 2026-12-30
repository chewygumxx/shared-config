// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/markdownlint-cli2-config/test.js
//
//

import { test } from "bun:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { applyFixes } from "markdownlint";
import { lint } from "markdownlint/promise";
import relativeLinkPrefix from "./relative-link-prefix.js";

/**
 * The rule's findings for a document, as `line:column context`, and the
 * document with its fixes applied.
 *
 * @param {string} document
 * @returns {Promise<{ found: string[], fixed: string }>}
 */
async function check(document) {
    const { document: errors } = await lint({
        strings: { document },
        customRules: [relativeLinkPrefix],
        config: { default: false, "relative-link-prefix": true },
    });
    return {
        found: errors.map(
            (error) =>
                `${error.lineNumber}:${error.errorRange?.[0]} ${error.errorContext}`,
        ),
        fixed: applyFixes(document, errors),
    };
}

test("prefixes relative link and image destinations", async () => {
    const { found, fixed } = await check(
        "[a](file.ext) [b](../file.ext) ![c](dir/c.png)\n",
    );
    assert.deepEqual(found, [
        "1:5 file.ext",
        "1:19 ../file.ext",
        "1:37 dir/c.png",
    ]);
    assert.equal(
        fixed,
        "[a](./file.ext) [b](./../file.ext) ![c](./dir/c.png)\n",
    );
});

test("prefixes reference definitions and angle-bracketed destinations", async () => {
    const { fixed } = await check(
        '[a][r] [b](<my file.md> "Title")\n\n[r]: other.md#part\n',
    );
    assert.equal(
        fixed,
        '[a][r] [b](<./my file.md> "Title")\n\n[r]: ./other.md#part\n',
    );
});

test("turns the document's directory into ./", async () => {
    assert.equal((await check("[here](.)\n")).fixed, "[here](./)\n");
});

test("leaves other destinations alone", async () => {
    const document = [
        "[a](./file.ext) [b](./../file.ext) [c](/root.md) [d](//host/x)",
        "[e](#heading) [f](?query) [g](https://example.com) [h](mailto:a@b.c)",
        '[i]() <https://example.com> `[j](code.md)` <a href="html.md">k</a>',
        "",
        "```md",
        "[l](fenced.md)",
        "```",
        "",
    ].join("\n");
    assert.deepEqual((await check(document)).found, []);
});

const base = fileURLToPath(
    new URL("./base.markdownlint-cli2.jsonc", import.meta.url),
);
const cli = fileURLToPath(
    new URL(
        "./markdownlint-cli2-bin.mjs",
        import.meta.resolve("markdownlint-cli2"),
    ),
);

/**
 * Runs markdownlint-cli2 on `doc.md` in a scratch repository holding
 * `files`, as hk runs it: with the base options.
 *
 * @param {Record<string, string>} files
 * @param {string[]} [args]
 * @returns {Promise<{ code: number, errors: string[], doc: string }>}
 */
async function run(files, args = []) {
    const directory = await mkdtemp(
        join(tmpdir(), "markdownlint-cli2-config-"),
    );
    try {
        for (const [name, text] of Object.entries(files)) {
            await writeFile(join(directory, name), text);
        }
        const result = Bun.spawnSync(
            [process.execPath, cli, "--config", base, ...args, "doc.md"],
            { cwd: directory },
        );
        return {
            code: result.exitCode,
            errors: result.stderr
                .toString()
                .split("\n")
                .filter((line) => line.startsWith("doc.md:"))
                .map((line) => line.replace(/ \[.*$/, "")),
            doc: await readFile(join(directory, "doc.md"), "utf8"),
        };
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
}

const long = "word ".repeat(20).trim();

test("the base options apply the house style and rules", async () => {
    const { code, errors } = await run({
        "doc.md": `# Doc\n\n[a](file.ext) ${long}\n`,
    });
    assert.equal(code, 1);
    assert.deepEqual(errors, [
        "doc.md:3:81 error MD013/line-length Line length",
        "doc.md:3:5 error relative-link-prefix Relative link destinations should begin with ./",
    ]);
});

test("a repository's own options keep the rule and fix", async () => {
    const files = {
        ".markdownlint-cli2.jsonc": '{ "config": { "MD013": false } }\n',
        "doc.md": `# Doc\n\n[a](file.ext) ${long}\n`,
    };
    const { errors } = await run(files);
    assert.deepEqual(errors, [
        "doc.md:3:5 error relative-link-prefix Relative link destinations should begin with ./",
    ]);
    const { code, doc } = await run(files, ["--fix"]);
    assert.equal(code, 0);
    assert.equal(doc, `# Doc\n\n[a](./file.ext) ${long}\n`);
});
