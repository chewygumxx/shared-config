// vim:set expandtab shiftwidth=4 filetype=typescript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/repo-tmpl.git
// ::: :/test/index.test.ts
//
//

import { SELF } from "cloudflare:test";
import { expect, it } from "vitest";

it("greets the world", async () => {
    const response = await SELF.fetch("https://example.com/");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("Hello, world!");
});

it("answers 404 elsewhere", async () => {
    const response = await SELF.fetch("https://example.com/missing");
    expect(response.status).toBe(404);
});
