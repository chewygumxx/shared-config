// vim:set expandtab shiftwidth=4 filetype=typescript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/repo-tmpl.git
// ::: :/vitest.config.ts
//
//

import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
    plugins: [cloudflareTest({ wrangler: { configPath: "./wrangler.jsonc" } })],
    // Setup restores the dependencies' source, their test suites included,
    // into vendor/.
    test: { exclude: [...configDefaults.exclude, "vendor/**"] },
});
