#!/usr/bin/env bun
// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: GPL-3.0-only

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/cspell-config/bin/cgxx-cspell-words.js
//
//

// @ts-check

import { main } from "../words.js";

process.exitCode = await main(process.argv.slice(2));
