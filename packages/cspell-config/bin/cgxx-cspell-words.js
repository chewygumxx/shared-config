#!/usr/bin/env bun
// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/cspell-config/bin/cgxx-cspell-words.js
//
//

// @ts-check

import { main } from "../words.js";

process.exitCode = await main(process.argv.slice(2));
