#!/usr/bin/env bun
// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/compose-config/bin/cgxx-compose.js
//
//

// @ts-check

import { main } from "../compose.js";

try {
    process.exitCode = main(process.argv.slice(2));
} catch (error) {
    console.error(`cgxx-compose: ${/** @type {Error} */ (error).message}`);
    process.exitCode = 1;
}
