// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/create-repo/test/latest.test.js
//
//

// @ts-check

// bunx's cached `@latest` can lag npm for hours, so the CLI asks npm and
// runs the latest version in its place.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
    CHECK_VARIABLE,
    newerVersion,
    PACKAGE_NAME,
    relaunch,
} from "../lib/latest.js";

/**
 * A fetch that answers every request with `body`, recording the URLs.
 * @param {unknown} body
 * @param {number} [status]
 */
function registry(body, status = 200) {
    /** @type {string[]} */
    const urls = [];
    const fetch = /** @type {typeof globalThis.fetch} */ (
        /** @type {unknown} */ (
            async (/** @type {string} */ url) => {
                urls.push(url);
                return new Response(JSON.stringify(body), { status });
            }
        )
    );
    return { fetch, urls };
}

/** @param {Partial<import("../lib/latest.js").LatestOptions>} options */
async function check(options) {
    /** @type {string[]} */
    const warnings = [];
    const latest = await newerVersion({
        name: "@chewygumxx/create-repo",
        version: "4.6.1",
        env: {},
        warn: (message) => warnings.push(message),
        ...options,
    });
    return { latest, warnings };
}

test("names the package npm knows", () => {
    assert.equal(PACKAGE_NAME, "@chewygumxx/create-repo");
});

test("a newer version on npm is the one to run", async () => {
    const { fetch, urls } = registry({ version: "4.6.2" });
    const { latest, warnings } = await check({ fetch });
    assert.equal(latest, "4.6.2");
    assert.deepEqual(warnings, []);
    assert.deepEqual(urls, [
        "https://registry.npmjs.org/@chewygumxx%2fcreate-repo/latest",
    ]);
});

test("the same or an older version on npm leaves this one", async () => {
    for (const version of ["4.6.1", "4.6.0", "4.6.1-rc.1"]) {
        const { latest } = await check({ fetch: registry({ version }).fetch });
        assert.equal(latest, undefined, version);
    }
});

test("compares versions, not strings", async () => {
    const { latest } = await check({
        version: "4.9.0",
        fetch: registry({ version: "4.10.0" }).fetch,
    });
    assert.equal(latest, "4.10.0");
});

test("asks the configured registry", async () => {
    const { fetch, urls } = registry({ version: "4.6.1" });
    await check({
        fetch,
        env: { NPM_CONFIG_REGISTRY: "https://npm.example/" },
    });
    assert.deepEqual(urls, [
        "https://npm.example/@chewygumxx%2fcreate-repo/latest",
    ]);
});

test("turned off, asks nothing", async () => {
    const { fetch, urls } = registry({ version: "9.9.9" });
    const { latest } = await check({ fetch, env: { [CHECK_VARIABLE]: "0" } });
    assert.equal(latest, undefined);
    assert.deepEqual(urls, []);
});

test("an unanswered check warns and goes on with this version", async () => {
    const failing = /** @type {typeof globalThis.fetch} */ (
        /** @type {unknown} */ (
            async () => {
                throw new Error("offline");
            }
        )
    );
    for (const fetch of [
        failing,
        registry({ error: "Not found" }, 404).fetch,
        registry({ name: "no version" }).fetch,
    ]) {
        const { latest, warnings } = await check({ fetch });
        assert.equal(latest, undefined);
        assert.equal(warnings.length, 1);
        assert.match(warnings[0] ?? "", /going on with 4\.6\.1/);
    }
});

test("runs the latest with the same arguments, the check off", () => {
    const command = relaunch({
        name: "@chewygumxx/create-repo",
        latest: "4.6.2",
        argv: ["x", "--description", "a b", "--yes"],
        env: { KEEP: "1" },
        bun: "/bin/bun",
    });
    assert.deepEqual(command, {
        file: "/bin/bun",
        args: [
            "x",
            "@chewygumxx/create-repo@4.6.2",
            "x",
            "--description",
            "a b",
            "--yes",
        ],
        env: { KEEP: "1", [CHECK_VARIABLE]: "0" },
    });
});

// A registry on the discard port can only fail, so the entry point warns
// and runs itself.
test("the entry point goes on when npm cannot answer", () => {
    const result = spawnSync(
        process.execPath,
        [
            fileURLToPath(new URL("../bin/create-repo.js", import.meta.url)),
            "--help",
        ],
        {
            encoding: "utf8",
            env: {
                ...process.env,
                NPM_CONFIG_REGISTRY: "http://127.0.0.1:9",
                [CHECK_VARIABLE]: "",
            },
        },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /Could not ask npm/);
    assert.match(result.stdout, /^Usage: bun create @chewygumxx\/repo/);
});
