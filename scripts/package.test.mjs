// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
// ~chewygumxx/shared-config.git
// ::: :/scripts/package.test.mjs
//

import { afterEach, beforeEach, test } from "bun:test";
import assert from "node:assert/strict";
import {
    mkdir,
    mkdtemp,
    readdir,
    readFile,
    rm,
    writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
    addCommitScope,
    addTableRow,
    checkCollections,
    compose,
    createPackage,
    licenceIds,
    trustListed,
    wrap,
} from "./package.mjs";

/** @type {string} */
let root;

const json = (value) => `${JSON.stringify(value, null, 4)}\n`;
const read = async (path) => readFile(join(root, path), "utf8");
const readJson = async (path) => JSON.parse(await read(path));

const commitlint = `const config = defineConfig({
    scopes: [
        {
            name: "a",
            fullName: "A",
            description: "@o/a-config",
        },
    ],
});
`;

const readme = `# r

| Package | Configures |
| --- | --- |
| [\`@o/a-config\`](packages/a-config) | A |

More.
`;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "package-"));
    await mkdir(join(root, ".config"));
    await mkdir(join(root, "packages/a-config/skills/using-a"), {
        recursive: true,
    });
    await mkdir(join(root, "packages/b-config"));
    await mkdir(join(root, "packages/set"));
    await writeFile(
        join(root, "package.json"),
        json({ repository: "github:o/r", license: "(0BSD OR CC0-1.0)" }),
    );
    await writeFile(join(root, "LICENSE"), "licence\n");
    await mkdir(join(root, "LICENSES"));
    for (const id of ["0BSD", "CC0-1.0", "ISC"])
        await writeFile(join(root, "LICENSES", `${id}.txt`), `${id} text\n`);
    await writeFile(join(root, "README.md"), readme);
    await writeFile(join(root, ".commitlintrc.mts"), commitlint);
    await writeFile(
        join(root, ".config/release-please.json"),
        json({ packages: { "packages/a-config": { component: "a-config" } } }),
    );
    await writeFile(
        join(root, ".config/release-please-manifest.json"),
        json({ "packages/a-config": "1.2.3" }),
    );
    await writeFile(
        join(root, "packages/a-config/package.json"),
        json({ name: "@o/a-config", version: "1.2.3" }),
    );
    await writeFile(
        join(root, "packages/a-config/skills/using-a/SKILL.md"),
        "",
    );
    await writeFile(
        join(root, "packages/b-config/package.json"),
        json({ name: "@o/b-config", version: "0.4.0" }),
    );
    await writeFile(
        join(root, "packages/set/package.json"),
        json({ name: "@o/set", version: "0.0.0", files: [] }),
    );
    await writeFile(
        join(root, "bun.lock"),
        `{
  "packages": {
    "@o/a-config": ["@o/a-config@workspace:packages/a-config"],
    "tool": ["tool@2.0.1", "", {}, "sha512-x"],
  },
}
`,
    );
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true });
});

test("new creates a package at 0.0.0 and registers it", async () => {
    await createPackage(root, {
        name: "c-config",
        description: "Shared C configuration",
        scope: "c",
        title: "C",
        keywords: ["c"],
        date: "2026-01-02",
    });
    const pkg = await readJson("packages/c-config/package.json");
    assert.equal(pkg.name, "@o/c-config");
    assert.equal(pkg.version, "0.0.0");
    assert.equal(pkg.repository.directory, "packages/c-config");
    assert.equal(
        pkg.homepage,
        "https://github.com/o/r/tree/main/packages/c-config#readme",
    );
    assert.deepEqual(pkg.publishConfig, { access: "public", provenance: true });
    assert.equal(pkg.license, "(0BSD OR CC0-1.0)");
    assert.equal(await read("packages/c-config/LICENSE"), "licence\n");
    assert.deepEqual(
        (await readdir(join(root, "packages/c-config/LICENSES"))).sort(),
        ["0BSD.txt", "CC0-1.0.txt"],
    );
    assert.equal(
        await read("packages/c-config/LICENSES/CC0-1.0.txt"),
        "CC0-1.0 text\n",
    );
    const text = await read("packages/c-config/README.md");
    assert.match(text, /^spdx: \(0BSD OR CC0-1\.0\)$/m);
    assert.match(text, /^# @o\/c-config$/m);
    assert.match(text, /::: :\/packages\/c-config\/README\.md/);
    assert.match(text, /^ {2}- c$/m);

    const config = await readJson(".config/release-please.json");
    assert.deepEqual(Object.keys(config.packages), [
        "packages/a-config",
        "packages/c-config",
    ]);
    assert.deepEqual(config.packages["packages/c-config"], {
        "bump-minor-pre-major": true,
        component: "c-config",
        "initial-version": "0.1.0",
    });
    const manifest = await readJson(".config/release-please-manifest.json");
    assert.equal(manifest["packages/c-config"], "0.0.0");
    assert.match(
        await read(".commitlintrc.mts"),
        /name: "c",\n {12}fullName: "C",\n {12}description: "@o\/c-config",/,
    );
    assert.match(
        await read("README.md"),
        /\| \[`@o\/c-config`\]\(https:\/\/www\.npmjs\.com\/package\/@o\/c-config\) \| Shared C configuration \|/,
    );
});

test("new refuses a package that exists or a bad name", async () => {
    await assert.rejects(
        createPackage(root, {
            name: "a-config",
            description: "A",
            scope: "a2",
        }),
        /already exists/,
    );
    await assert.rejects(
        createPackage(root, { name: "Bad_Name", description: "A", scope: "b" }),
        /lowercase/,
    );
});

test("a commit scope is added once", () => {
    const text = addCommitScope(commitlint, {
        name: "b",
        title: "B",
        description: "@o/b-config",
    });
    assert.match(text, /name: "a",[\s\S]*name: "b",/);
    assert.throws(
        () => addCommitScope(text, { name: "b", title: "B", description: "" }),
        /already exists/,
    );
});

test("a short row leaves the middle columns empty", () => {
    const text = addTableRow("| Package | In | Provides |\n| - | - | - |\n", [
        "p",
        "d",
    ]);
    assert.match(text, /^\| p +\| +\| d +\|$/m);
});

test("a table row realigns the columns", () => {
    const text = addTableRow(readme, [
        "[`@o/longer-name`](packages/longer-name)",
        "L",
    ]);
    const rows = text.split("\n").filter((line) => line.startsWith("|"));
    assert.equal(new Set(rows.map((row) => row.length)).size, 1);
    assert.match(rows[1], /^\| -+ \| -+ \|$/);
    assert.match(text, /\nMore\.\n$/);
});

test("add pins members exactly and lists their skills", async () => {
    const pkg = await compose(root, "set", {
        add: ["@o/b-config", "@o/a-config", "tool"],
    });
    assert.deepEqual(pkg.dependencies, {
        "@o/a-config": "1.2.3",
        "@o/b-config": "0.4.0",
        tool: "2.0.1",
    });
    assert.deepEqual(pkg.skills, ["npm:@o/a-config"]);
    assert.deepEqual(pkg.files, []);
    assert.deepEqual(await checkCollections(root), []);

    const removed = await compose(root, "set", { remove: ["@o/a-config"] });
    assert.deepEqual(removed.dependencies, {
        "@o/b-config": "0.4.0",
        tool: "2.0.1",
    });
    assert.equal(removed.skills, undefined);
    await assert.rejects(
        compose(root, "set", { remove: ["nope"] }),
        /does not depend/,
    );
});

test("check reports stale pins and missing skills", async () => {
    await writeFile(
        join(root, "packages/set/package.json"),
        json({
            name: "@o/set",
            version: "0.0.0",
            dependencies: { "@o/a-config": "1.0.0" },
        }),
    );
    assert.deepEqual(await checkCollections(root), [
        "@o/set pins @o/a-config 1.0.0, but the workspace is at 1.2.3",
        "@o/set lacks the skills of npm:@o/a-config",
    ]);
});

test("wrap keeps lines within the width", () => {
    assert.deepEqual(wrap("aa bb cc dd", 8, "  "), ["  aa bb", "  cc dd"]);
    assert.deepEqual(wrap("word", 2), ["word"]);
});

test("a trust list names the publish workflow of the repository", () => {
    const list = `type: github
id: 1
file: publish.yaml
repository: o/r
permissions: publish

type: github
id: 2
file: other.yaml
repository: o/s
`;
    assert.equal(trustListed(list, "o/r"), true);
    assert.equal(trustListed(list, "o/s"), false);
    assert.equal(trustListed("", "o/r"), false);
});

test("sync re-pins workspace members and lists their skills", async () => {
    await writeFile(
        join(root, "packages/set/package.json"),
        json({
            name: "@o/set",
            version: "0.0.0",
            dependencies: { "@o/a-config": "1.0.0", tool: "2.0.0" },
        }),
    );
    const pkg = await compose(root, "set", { sync: true });
    assert.deepEqual(pkg.dependencies, {
        "@o/a-config": "1.2.3",
        tool: "2.0.0",
    });
    assert.deepEqual(pkg.skills, ["npm:@o/a-config"]);
});

test("licenceIds names each licence and exception once", () => {
    assert.deepEqual(licenceIds("(0BSD OR CC0-1.0)"), ["0BSD", "CC0-1.0"]);
    assert.deepEqual(licenceIds("(0BSD OR CC0-1.0) AND ISC"), [
        "0BSD",
        "CC0-1.0",
        "ISC",
    ]);
    assert.deepEqual(
        licenceIds("GPL-2.0-only WITH Classpath-exception-2.0 OR MIT or MIT"),
        ["GPL-2.0-only", "Classpath-exception-2.0", "MIT"],
    );
});
