// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
// ~chewygumxx/shared-config.git
// ::: :/scripts/release-ci.test.mjs
//

import { afterEach, setSystemTime, test } from "bun:test";
import assert from "node:assert/strict";
import { requireCI } from "./release-ci.mjs";

const repository = "chewygumxx/shared-config";
const sha = "approved";
const target = {
    event: "push",
    sha,
    ref: "main",
    repository,
    jobs: ["check / check"],
};

afterEach(() => setSystemTime());

/**
 * An API whose CI run is in progress for `polls` reads, then passes. Each
 * read moves the clock on by the 10 seconds a poll waits, so a test runs
 * through minutes of CI at once.
 * @param {number} polls
 */
const ci = (polls) => {
    let reads = 0;
    return async (/** @type {string} */ path) => {
        if (path.startsWith("actions/runs/"))
            return { jobs: [{ name: "check / check", conclusion: "success" }] };
        reads += 1;
        setSystemTime(new Date(Date.now() + 10000));
        const done = reads > polls;
        return {
            workflow_runs: [
                {
                    id: 7,
                    head_sha: sha,
                    status: done ? "completed" : "in_progress",
                    conclusion: done ? "success" : null,
                    head_repository: { full_name: repository },
                    html_url: "https://example.test/ci/7",
                },
            ],
        };
    };
};

// CI on #162's merge, a scaffolder release, took 6 minutes; the wait was 4.
test("approval waits out six minutes of CI", async () => {
    const sixMinutes = 36;
    assert.equal(await requireCI(ci(sixMinutes), target, { interval: 1 }), 7);
});

test("approval gives up on CI that never finishes", async () => {
    await assert.rejects(
        requireCI(ci(Number.POSITIVE_INFINITY), target, { interval: 1 }),
        /Timed out waiting for CI on approved/,
    );
});
