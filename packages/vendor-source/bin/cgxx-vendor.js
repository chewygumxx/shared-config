#!/usr/bin/env bun
// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/vendor-source/bin/cgxx-vendor.js
//
//

// @ts-check

import { main } from "../vendor.js";

try {
    process.exitCode = await main(process.argv.slice(2));
} catch (error) {
    console.error(`cgxx-vendor: ${/** @type {Error} */ (error).message}`);
    process.exitCode = 1;
}
