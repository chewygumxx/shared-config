#!/usr/bin/env bun
// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: GPL-3.0-only

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/vendir-config/bin/cgxx-vendir.js
//
//

// @ts-check

import { main } from "../vendir.js";

try {
    process.exitCode = main(process.argv.slice(2));
} catch (error) {
    console.error(`cgxx-vendir: ${/** @type {Error} */ (error).message}`);
    process.exitCode = 1;
}
