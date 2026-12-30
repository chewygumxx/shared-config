// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
// ~chewygumxx/shared-config.git
// ::: :/scripts/licences.test.mjs
//

// Each package carries what the root does, as REUSE keeps it: the root's
// LICENSE, and in LICENSES/ the text of each licence its package.json
// names, no more, as the root has it. npm packs LICENSE by itself, but
// LICENSES/ only if `files` lists it.

import { test } from "bun:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { licenceIds } from "./package.mjs";

const root = join(import.meta.dir, "..");

/** @param {string[]} path */
const read = (...path) => readFileSync(join(root, ...path), "utf8");

const packages = readdirSync(join(root, "packages")).filter((dir) =>
    existsSync(join(root, "packages", dir, "package.json")),
);

for (const dir of packages) {
    test(`${dir} carries the root's LICENSE and its licences' texts`, () => {
        const pkg = JSON.parse(read("packages", dir, "package.json"));
        assert.equal(read("packages", dir, "LICENSE"), read("LICENSE"));
        const ids = licenceIds(pkg.license);
        assert.deepEqual(
            readdirSync(join(root, "packages", dir, "LICENSES")).sort(),
            ids.map((id) => `${id}.txt`).sort(),
        );
        for (const id of ids) {
            assert.equal(
                read("packages", dir, "LICENSES", `${id}.txt`),
                read("LICENSES", `${id}.txt`),
                `${id}.txt differs from the root's`,
            );
        }
        if (pkg.files)
            assert.ok(pkg.files.includes("LICENSES"), "files omits LICENSES");
    });
}

// create-repo's templates start a repository under the root's licence: the
// common layer holds the texts, and init names the new holder.
test("the templates carry the root's LICENSE and its licences' texts", () => {
    const templates = join("packages", "create-repo", "templates");
    const { license } = JSON.parse(read(templates, "bun", "package.json"));
    assert.equal(license, JSON.parse(read("package.json")).license);
    assert.equal(read(templates, "common", "LICENSE"), read("LICENSE"));
    const ids = licenceIds(license);
    assert.deepEqual(
        readdirSync(join(root, templates, "common", "LICENSES")).sort(),
        ids.map((id) => `${id}.txt`).sort(),
    );
    for (const id of ids) {
        assert.equal(
            read(templates, "common", "LICENSES", `${id}.txt`),
            read("LICENSES", `${id}.txt`),
            `${id}.txt differs from the root's`,
        );
    }
});
