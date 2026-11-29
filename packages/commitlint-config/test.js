// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: GPL-3.0-only

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/commitlint-config/test.js
//
//

// @ts-check

import { test } from "bun:test";
import assert from "node:assert/strict";
import { defineConfig, types } from "@chewygumxx/commitlint-config";
import lint from "@commitlint/lint";
import load from "@commitlint/load";

/**
 * Lints `message` as commitlint's CLI would, under this package's config
 * restricted to the scope `hk`.
 *
 * @param {string} message
 */
async function check(message) {
    const config = await load(
        defineConfig({
            scopes: [{ name: "hk", fullName: "hk", description: "hk" }],
        }),
    );
    return lint(message, config.rules, {
        parserOpts: config.parserPreset?.parserOpts ?? {},
        ignores: config.ignores ?? [],
        defaultIgnores: config.defaultIgnores ?? true,
    });
}

/** @param {Awaited<ReturnType<typeof check>>} report */
const errors = (report) => report.errors.map((error) => error.name);

test("a plain header passes", async () => {
    const report = await check("feat(hk): Publish shared hk steps");
    assert.deepEqual(errors(report), []);
});

test("a breaking header with a scope passes", async () => {
    const report = await check("feat(hk)!: Publish shared hk steps");
    assert.deepEqual(errors(report), []);
});

test("a breaking header without a scope passes", async () => {
    const report = await check("fix!: Drop the old steps");
    assert.deepEqual(errors(report), []);
});

test("a BREAKING CHANGE footer passes", async () => {
    const report = await check(
        "feat(hk): Publish shared hk steps\n\nBREAKING CHANGE: Steps moved.",
    );
    assert.deepEqual(errors(report), []);
});

test("a breaking header still checks its type and scope", async () => {
    const report = await check("nope(other)!: Publish shared hk steps");
    assert.deepEqual(errors(report).sort(), ["scope-enum", "type-enum"]);
});

test("custom types drive lint rules and prompt choices", () => {
    const config = defineConfig({
        types: [
            { name: "ops", fullName: "Operations", description: "Maintenance" },
        ],
    });
    assert.deepEqual(config.rules?.["type-enum"], [2, "always", ["ops"]]);
    assert.deepEqual(config.prompt?.questions?.type?.enum, {
        ops: { title: "Operations", description: "Maintenance" },
    });
});

test("an empty type list uses the shared types", () => {
    const names = types.map((type) => type.name);
    assert.ok(names.includes("perf"));
    assert.ok(names.includes("release"));
    assert.deepEqual(defineConfig({ types: [] }).rules?.["type-enum"], [
        2,
        "always",
        names,
    ]);
});

test("the prompt carries cz-git's choices", () => {
    const config = defineConfig({
        scopes: [{ name: "hk", fullName: "hk", description: "@o/hk-config" }],
    });
    /** @type {any} */
    const prompt = config.prompt;
    assert.deepEqual(prompt.scopes, [
        { value: "hk", name: "hk    @o/hk-config" },
    ]);
    assert.deepEqual(prompt.types[0], {
        value: "feat",
        name: "Feature    New functionality implementation",
    });
    assert.equal(prompt.scopeEnumSeparator, "/");
    assert.equal(prompt.allowBreakingChanges.length, types.length);
});
