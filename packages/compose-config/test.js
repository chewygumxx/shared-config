// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: GPL-3.0-only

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
# SPDX-License-Identifier: GPL-3.0-only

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
