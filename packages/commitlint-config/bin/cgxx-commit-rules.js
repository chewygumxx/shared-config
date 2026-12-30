#!/usr/bin/env bun
// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/commitlint-config/bin/cgxx-commit-rules.js
//
//

// @ts-check

// Prints the commit message rules of the repository's commitlint
// configuration, for whoever writes a message, an LLM included.

import load from "@commitlint/load";
import { describe } from "../rules.js";

try {
    process.stdout.write(
        `${describe(await load({}, { cwd: process.cwd() }))}\n`,
    );
} catch (error) {
    console.error(`cgxx-commit-rules: ${/** @type {Error} */ (error).message}`);
    process.exitCode = 1;
}
