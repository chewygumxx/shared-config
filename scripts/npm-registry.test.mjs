// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
// ~chewygumxx/shared-config.git
// ::: :/scripts/npm-registry.test.mjs
//

import { test } from "bun:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { installState, listedForInstall } from "./npm-registry.mjs";

const name = "@chewygumxx/validate-config";
const version = "0.4.2";
const bytes = Buffer.from("tarball");
const integrity = `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
const tarball =
    "https://registry.npmjs.org/@chewygumxx/validate-config/-/validate-config-0.4.2.tgz";

/**
 * A registry whose version document and tarball are current, and whose
 * abbreviated package document lists `listed`.
 * @param {string[]} listed
 * @param {Request[]} [seen]
 */
const registry =
    (listed, seen = []) =>
    async (
        /** @type {string | URL} */ url,
        /** @type {RequestInit} */ init,
    ) => {
        seen.push(new Request(url, init));
        const path = new URL(url).pathname;
        if (path.endsWith(".tgz")) return new Response(bytes);
        if (path.endsWith(`/${version}`))
            return Response.json({
                name,
                version,
                dist: { integrity, tarball },
            });
        return Response.json({
            name,
            versions: Object.fromEntries(listed.map((v) => [v, {}])),
        });
    };

test("a version an install cannot yet find is still processing", async () => {
    assert.equal(
        await installState(name, version, registry(["0.4.1"])),
        "processing",
    );
    assert.equal(
        await installState(name, version, registry(["0.4.1", version])),
        "downloadable",
    );
});

test("the package document is asked for as npm and Bun ask for it", async () => {
    /** @type {Request[]} */
    const seen = [];
    assert.equal(
        await listedForInstall(name, version, registry([version], seen)),
        true,
    );
    const [request] = seen;
    assert.equal(
        request.url,
        "https://registry.npmjs.org/%40chewygumxx%2Fvalidate-config",
    );
    assert.match(
        request.headers.get("accept") ?? "",
        /^application\/vnd\.npm\.install-v1\+json; q=1\.0/,
    );
});

test("a package npm does not know is not listed", async () => {
    const missing = async () => new Response(null, { status: 404 });
    assert.equal(await listedForInstall(name, version, missing), false);
});
