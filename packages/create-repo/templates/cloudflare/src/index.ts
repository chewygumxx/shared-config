// vim:set expandtab shiftwidth=4 filetype=typescript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/repo-tmpl.git
// ::: :/src/index.ts
//
//

export default {
    async fetch(request): Promise<Response> {
        const { pathname } = new URL(request.url);
        if (pathname === "/") return new Response("Hello, world!");
        return new Response("Not found", { status: 404 });
    },
} satisfies ExportedHandler<Env>;
