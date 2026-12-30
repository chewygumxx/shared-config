// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/markdownlint-cli2-config/relative-link-prefix.js
//
//

// @ts-check

// https://github.com/DavidAnson/markdownlint/blob/main/doc/CustomRules.md
//
// A relative link destination begins with `./`, so it reads as a path from
// the document rather than a bare word: `[a](./file.ext)` and
// `[a](./../file.ext)`, not `[a](file.ext)` and `[a](../file.ext)`. Covers
// links, images and reference definitions, angle-bracketed destinations
// included; raw HTML is left alone. The fix inserts the `./`.

/** @typedef {import("markdownlint").MicromarkToken} MicromarkToken */

// The tokens holding a destination as written, without its angle brackets.
const DESTINATIONS = new Set([
    "resourceDestinationString",
    "definitionDestinationString",
]);

// Not relative to the document: a URL with a scheme, a path from the root
// or protocol-relative, a fragment or query of the document itself, or a
// destination already beginning with `./`.
const EXEMPT = /^(?:[a-z][a-z\d+.-]*:|[/#?]|\.\/)/i;

/**
 * Every token under `tokens`, depth first.
 *
 * @param {readonly MicromarkToken[]} tokens
 * @returns {Generator<MicromarkToken>}
 */
function* walk(tokens) {
    for (const token of tokens) {
        yield token;
        yield* walk(token.children);
    }
}

/** @type {import("markdownlint").Rule} */
const relativeLinkPrefix = {
    names: ["relative-link-prefix"],
    description: "Relative link destinations should begin with ./",
    tags: ["links", "url"],
    information: new URL(
        "https://github.com/chewygumxx/shared-config/tree/main/packages/markdownlint-cli2-config#relative-link-prefix",
    ),
    parser: "micromark",
    function: (params, onError) => {
        for (const token of walk(params.parsers.micromark.tokens)) {
            const destination = token.text;
            if (
                !DESTINATIONS.has(token.type) ||
                destination === "" ||
                EXEMPT.test(destination)
            ) {
                continue;
            }
            // `.` alone, the document's directory, becomes `./`.
            const current = destination === ".";
            onError({
                lineNumber: token.startLine,
                context: destination,
                range: [token.startColumn, destination.length],
                fixInfo: {
                    editColumn: token.startColumn,
                    deleteCount: current ? 1 : 0,
                    insertText: "./",
                },
            });
        }
    },
};

export default relativeLinkPrefix;
