// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/cspell-config/test.js
//
//

// @ts-check

import { test } from "bun:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addToConfig, addToList, message, unknown } from "./words.js";

test("known words are skipped without regard to case", () => {
    assert.deepEqual(unknown(["Bun", "mise"], ["bun", "hk", "HK", "Mise"]), [
        "hk",
    ]);
});

test("a word list keeps its header and sorts without regard to case", () => {
    const { added, text } = addToList("# header\n\nbeta\nDelta\n", [
        "alpha",
        "charlie",
        "beta",
    ]);
    assert.deepEqual(added, ["alpha", "charlie"]);
    assert.equal(text, "# header\n\nalpha\nbeta\ncharlie\nDelta\n");
});

test("the house list is in the order addToList keeps", () => {
    const text = readFileSync(new URL("en.utf-8.add", import.meta.url), "utf8");
    assert.equal(addToList(text, []).text, text);
});

test("a configuration's words are sorted, its other keys kept", () => {
    const { added, text } = addToConfig(
        JSON.stringify({ import: ["x"], words: ["remarkrc"] }),
        ["attw"],
    );
    assert.deepEqual(added, ["attw"]);
    assert.deepEqual(JSON.parse(text), {
        import: ["x"],
        words: ["attw", "remarkrc"],
    });
    assert.deepEqual(JSON.parse(addToConfig("{}", ["a"]).text).words, ["a"]);
});

test("a commit names the words, or counts them past the header limit", () => {
    assert.deepEqual(message("fix(cspell)", ["vendir"]), [
        "fix(cspell): Know vendir",
    ]);
    const long = ["alphabetical", "beverages", "chocolate", "deltas"];
    assert.deepEqual(message("fix(cspell)", long), [
        "fix(cspell): Know 4 words",
        "- alphabetical\n- beverages\n- chocolate\n- deltas",
    ]);
});
