// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/compose-config/test.js
//
//

// @ts-check

import { afterEach, beforeEach, test } from "bun:test";
import assert from "node:assert/strict";
import {
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parse as parseToml } from "smol-toml";
import { body, compose, declarations, main, merge, same } from "./compose.js";
import {
    composeSection,
    digest,
    fragmentBody,
    sectionDeclarations,
} from "./sections.js";

/** @type {string} */
let root;

/**
 * @param {string} path
 * @param {string} text
 */
function write(path, text) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
}

/** @param {string} path */
const read = (path) => readFileSync(join(root, path), "utf8");

/** @param {string} path */
const readToml = (path) => JSON.parse(JSON.stringify(parseToml(read(path))));

const rc = `# vim:set expandtab shiftwidth=4 filetype=conf:
# SPDX-License-Identifier: (0BSD OR CC0-1.0)

#
#
# ~o/shared.git
# ::: :/packages/rc/config.rc
#
#

#
# The house style.
#

enable=require-double-brackets
`;

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "cgxx-compose-"));
    write("package.json", JSON.stringify({ name: "repo", license: "MIT" }));
    write(
        "node_modules/@o/rc/package.json",
        JSON.stringify({
            name: "@o/rc",
            compose: [
                { target: ".rc", source: "config.rc", format: "lines" },
                {
                    target: ".config/hooks.toml",
                    source: "hooks.toml",
                    format: "toml",
                },
            ],
        }),
    );
    write("node_modules/@o/rc/config.rc", rc);
    write(
        "node_modules/@o/rc/hooks.toml",
        '# vim:set filetype=toml:\n[pre-start]\ninstall = "mise install"\n',
    );
    write(
        "node_modules/ec/package.json",
        JSON.stringify({
            name: "ec",
            compose: [
                {
                    target: ".ec.json",
                    source: "config.json",
                    overlay: "ec.json",
                    format: "json",
                },
            ],
        }),
    );
    write(
        "node_modules/ec/config.json",
        '{ "Disable": { "IndentSize": true }, "Exclude": ["a"] }',
    );
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

test("declarations name each overlay after its target", () => {
    assert.deepEqual(
        declarations(root).map(({ target, overlay, declarer }) => ({
            target,
            overlay,
            declarer,
        })),
        [
            {
                target: ".config/hooks.toml",
                overlay: "hooks.toml",
                declarer: "@o/rc",
            },
            { target: ".ec.json", overlay: "ec.json", declarer: "ec" },
            { target: ".rc", overlay: "rc", declarer: "@o/rc" },
        ],
    );
});

test("two packages composing one target is an error", () => {
    write(
        "node_modules/other/package.json",
        JSON.stringify({
            name: "other",
            compose: [{ target: ".rc", source: "x", format: "lines" }],
        }),
    );
    assert.throws(() => declarations(root), /@o\/rc and other both compose/);
});

test("an unknown format is an error", () => {
    write(
        "node_modules/other/package.json",
        JSON.stringify({
            name: "other",
            compose: [{ target: ".x", source: "x", format: "yaml" }],
        }),
    );
    assert.throws(() => declarations(root), /unknown format, yaml/);
});

test("merge joins tables by key and arrays in order", () => {
    assert.deepEqual(
        merge(
            { a: 1, t: { x: 1, y: 1 }, list: ["s"] },
            { a: 2, t: { y: 2 }, list: ["o"], b: true },
        ),
        { a: 2, t: { x: 1, y: 2 }, list: ["s", "o"], b: true },
    );
});

test("a table meeting an array becomes its first item", () => {
    assert.deepEqual(
        merge({ install: "mise install" }, [{ build: "mise run build" }]),
        [{ install: "mise install" }, { build: "mise run build" }],
    );
});

test("same ignores the order of a table's keys", () => {
    assert.ok(
        same({ a: 1, b: [{ c: 2, d: 3 }] }, { b: [{ d: 3, c: 2 }], a: 1 }),
    );
    assert.ok(!same({ a: [1, 2] }, { a: [2, 1] }));
});

test("body drops a file's banner but keeps its explanation", () => {
    assert.equal(
        body(rc),
        "#\n# The house style.\n#\n\nenable=require-double-brackets",
    );
    assert.equal(body("# Why.\ndisable=SC1007\n"), "# Why.\ndisable=SC1007");
});

test("generate writes each target, and check then passes", () => {
    assert.equal(main(["check"], root), 1);
    assert.equal(main(["generate"], root), 0);
    assert.equal(main(["check"], root), 0);
    assert.equal(
        read(".rc"),
        `# vim:set expandtab shiftwidth=4 filetype=conf:
# SPDX-License-Identifier: MIT

#
# Written by cgxx-compose from @o/rc's config.rc. Add to it in
# .config/overlay/rc, then run \`mise run format\`.
#

#
# The house style.
#

enable=require-double-brackets
`,
    );
    assert.deepEqual(JSON.parse(read(".ec.json")), {
        Disable: { IndentSize: true },
        Exclude: ["a"],
    });
    assert.deepEqual(readToml(".config/hooks.toml"), {
        "pre-start": { install: "mise install" },
    });
});

test("a new target carries the repository's licence expression whole", () => {
    write(
        "package.json",
        JSON.stringify({ name: "repo", license: "(0BSD OR CC0-1.0)" }),
    );
    assert.equal(main(["generate"], root), 0);
    assert.match(
        read(".rc"),
        /^# vim:.*\n# SPDX-License-Identifier: \(0BSD OR CC0-1\.0\)\n\n/,
    );
    assert.equal(main(["check"], root), 0);
});

test("an overlay is appended, merged, or made a pipeline", () => {
    write(".config/overlay/rc", "# Why.\ndisable=SC1007\n");
    write(".config/overlay/ec.json", '{ "Exclude": ["b"] }');
    write(
        ".config/overlay/hooks.toml",
        '[[pre-start]]\nskills = "mise run skills"\n',
    );
    main(["generate"], root);
    assert.match(
        read(".rc"),
        /config\.rc and \.config\/overlay\/rc\.\n# Change/,
    );
    assert.ok(
        read(".rc").endsWith(
            "#\n# The house style.\n#\n\nenable=require-double-brackets\n\n# Why.\ndisable=SC1007\n",
        ),
    );
    assert.deepEqual(JSON.parse(read(".ec.json")).Exclude, ["a", "b"]);
    assert.deepEqual(readToml(".config/hooks.toml")["pre-start"], [
        { install: "mise install" },
        { skills: "mise run skills" },
    ]);
});

test("a target's header and layout are its own", () => {
    main(["generate"], root);
    write(
        ".rc",
        read(".rc").replace("# SPDX-License-Identifier: MIT", "# Kept."),
    );
    write(
        ".ec.json",
        '{\n  "Exclude": [ "a" ],\n  "Disable": { "IndentSize": true }\n}\n',
    );
    assert.equal(main(["check"], root), 0);
    write(".config/overlay/rc", "disable=SC1007\n");
    assert.equal(main(["check"], root), 1);
    main(["generate"], root);
    assert.match(read(".rc"), /^# vim:.*\n# Kept\.\n/);
});

test("a linked target is replaced by a file", () => {
    write("shared.rc", rc);
    symlinkSync("shared.rc", join(root, ".rc"));
    const [declared] = declarations(root).filter((d) => d.target === ".rc");
    assert.ok(declared && !compose(declared, root).current);
    main(["generate"], root);
    assert.ok(!lstatSync(join(root, ".rc")).isSymbolicLink());
    assert.equal(main(["check"], root), 0);
});

// ---------------------------------------------------------------
// Sections of a hand-written file (chewygumxx/shared-config#132)
// ---------------------------------------------------------------

const practice = "Let the hooks run.\nLeave routine full verification to CI.\n";

const agents = `---
title: Agents
---

# Hooks and CI

Local text before.

<!-- section:ci-verification -->
<!-- /section:ci-verification -->

- A local bullet after.
`;

/** @param {Record<string, unknown>} [extra] */
function declareSection(extra = {}) {
    const fields = {
        id: "ci-verification",
        file: "AGENTS.md",
        source: "@o/guide/fragments/ci-verification.md",
        ...extra,
    };
    const lines = Object.entries(fields).map(([key, value]) =>
        typeof value === "object" && value
            ? `${key} = { ${Object.entries(value)
                  .map(([k, v]) => `${k} = ${JSON.stringify(v)}`)
                  .join(", ")} }`
            : `${key} = ${JSON.stringify(value)}`,
    );
    write(".config/sections.toml", `[[section]]\n${lines.join("\n")}\n`);
}

/** @param {string} text */
const writeFragment = (text) =>
    write("node_modules/@o/guide/fragments/ci-verification.md", text);

const onlySection = () => {
    const [declared] = sectionDeclarations(root);
    assert.ok(declared);
    return declared;
};

test("a section is written between its markers alone, and once", () => {
    main(["generate"], root);
    writeFragment(practice);
    declareSection();
    write("AGENTS.md", agents);
    assert.equal(main(["check"], root), 1);
    assert.equal(main(["generate"], root), 0);
    assert.equal(
        read("AGENTS.md"),
        agents.replace(
            "<!-- section:ci-verification -->\n",
            `<!-- section:ci-verification -->\n${practice}`,
        ),
    );
    const once = read("AGENTS.md");
    assert.equal(main(["generate"], root), 0);
    assert.equal(read("AGENTS.md"), once);
    assert.equal(main(["check"], root), 0);
});

test("a package's new version makes the section stale until written", () => {
    main(["generate"], root);
    writeFragment(practice);
    declareSection();
    write("AGENTS.md", agents);
    main(["generate"], root);
    writeFragment(`${practice}Say which check you could not reproduce.\n`);
    assert.equal(main(["check"], root), 1);
    assert.equal(composeSection(onlySection(), root).current, false);
    main(["generate"], root);
    assert.match(read("AGENTS.md"), /could not reproduce\.\n<!-- \/section/);
    assert.equal(main(["check"], root), 0);
});

test("what writing cannot mend is an error, markers deleted included", () => {
    writeFragment(practice);
    declareSection();
    const cases = {
        "no markers": agents
            .replace("<!-- section:ci-verification -->\n", "")
            .replace("<!-- /section:ci-verification -->\n", ""),
        "no end": agents.replace("<!-- /section:ci-verification -->\n", ""),
        "two ends": `${agents}<!-- /section:ci-verification -->\n`,
        "end first": agents
            .replace("<!-- section:ci-verification -->", "<!-- x -->")
            .replace(
                "<!-- /section:ci-verification -->",
                "<!-- /section:ci-verification -->\n<!-- section:ci-verification -->",
            ),
        "markers indented": agents.replace(
            "<!-- section:ci-verification -->",
            "  <!-- section:ci-verification -->",
        ),
    };
    for (const [name, text] of Object.entries(cases)) {
        write("AGENTS.md", text);
        assert.throws(() => composeSection(onlySection(), root), Error, name);
        assert.throws(() => main(["generate"], root), Error, name);
        assert.equal(read("AGENTS.md"), text, name);
    }
    write("AGENTS.md", agents);
    rmSync(join(root, "node_modules/@o/guide"), { recursive: true });
    assert.throws(
        () => composeSection(onlySection(), root),
        /is missing: is @o\/guide installed\?/,
    );
    rmSync(join(root, "AGENTS.md"));
    assert.throws(
        () => composeSection(onlySection(), root),
        /AGENTS\.md is missing/,
    );
});

test("an exception keeps the repository's text while the package's is the one reviewed", () => {
    main(["generate"], root);
    writeFragment(practice);
    const own = agents.replace(
        "<!-- section:ci-verification -->\n",
        "<!-- section:ci-verification -->\nOur own practice.\n",
    );
    write("AGENTS.md", own);
    declareSection({
        exception: {
            digest: digest(practice),
            reason: "CI here is its own test.",
        },
    });
    assert.equal(main(["check"], root), 0);
    assert.equal(main(["generate"], root), 0);
    assert.equal(read("AGENTS.md"), own);
    writeFragment(`${practice}A change to the rule.\n`);
    assert.throws(() => main(["check"], root), /review the change/);
    assert.equal(read("AGENTS.md"), own);
});

test("a section's declaration is checked before anything is read", () => {
    const bad = {
        "an id of other characters": { id: "CI Verification" },
        "a file outside": { file: "../AGENTS.md" },
        "an exception without a reason": {
            exception: { digest: digest(practice), reason: " " },
        },
        "an exception without a digest": { exception: { reason: "ours" } },
    };
    for (const [name, extra] of Object.entries(bad)) {
        declareSection(extra);
        assert.throws(() => sectionDeclarations(root), Error, name);
    }
    write(
        ".config/sections.toml",
        '[[section]]\nid = "a"\nfile = "A.md"\nsource = "@o/guide/a.md"\n[[section]]\nid = "a"\nfile = "A.md"\nsource = "@o/guide/b.md"\n',
    );
    assert.throws(() => sectionDeclarations(root), /declares a twice/);
    rmSync(join(root, ".config/sections.toml"));
    assert.deepEqual(sectionDeclarations(root), []);
});

test("a fragment's own header and modeline stay out of its section", () => {
    const fragment = `---
title: CI verification
---

<!--
   -
   - ~o/guide.git
   - ::: :/fragments/ci-verification.md
   -
   -->

${practice}
<!-- vim:set filetype=markdown: -->
`;
    assert.equal(fragmentBody(fragment), practice.replace(/\n$/, ""));
    assert.equal(fragmentBody(practice), practice.replace(/\n$/, ""));
    main(["generate"], root);
    writeFragment(fragment);
    declareSection();
    write("AGENTS.md", agents);
    main(["generate"], root);
    assert.match(
        read("AGENTS.md"),
        /<!-- section:ci-verification -->\nLet the hooks run\.\nLeave routine full verification to CI\.\n<!-- \/section/,
    );
});

test("digest prints what an exception records, for each section or those named", () => {
    writeFragment(practice);
    declareSection();
    /** @type {string[]} */
    const logged = [];
    const log = console.log;
    console.log = (/** @type {string} */ line) => logged.push(line);
    try {
        assert.equal(main(["digest"], root), 0);
        assert.equal(main(["digest", "ci-verification"], root), 0);
    } finally {
        console.log = log;
    }
    const line = `AGENTS.md ci-verification ${digest(practice)}`;
    assert.deepEqual(logged, [line, line]);
    const error = console.error;
    console.error = () => {};
    try {
        assert.equal(main(["digest", "nope"], root), 1);
    } finally {
        console.error = error;
    }
});

test("a file is written only once every section in it composes", () => {
    main(["generate"], root);
    writeFragment(practice);
    write("node_modules/@o/guide/fragments/other.md", "Other practice.\n");
    write(
        ".config/sections.toml",
        `[[section]]
id = "ci-verification"
file = "AGENTS.md"
source = "@o/guide/fragments/ci-verification.md"

[[section]]
id = "other"
file = "AGENTS.md"
source = "@o/guide/fragments/other.md"
`,
    );
    // The first section is stale; the second has no markers.
    write("AGENTS.md", agents);
    assert.throws(() => main(["generate"], root), /one <!-- section:other -->/);
    assert.equal(read("AGENTS.md"), agents);
    const both = `${agents}\n<!-- section:other -->\n<!-- /section:other -->\n`;
    write("AGENTS.md", both);
    assert.equal(main(["check"], root), 1);
    assert.equal(main(["generate"], root), 0);
    assert.match(
        read("AGENTS.md"),
        /Let the hooks run\.\n[\s\S]*Other practice\.\n<!-- \/section:other -->/,
    );
    assert.equal(main(["check"], root), 0);
});
