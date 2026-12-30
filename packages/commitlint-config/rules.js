// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/commitlint-config/rules.js
//
//

// @ts-check

// The rules a resolved commitlint configuration enforces, written as
// instructions for whoever writes a commit message, an LLM included. Only
// the rules a writer must know are described; the rest are left to the
// commit-msg hook.

/**
 * @typedef {object} Resolved
 * @property {Record<string, unknown>} [rules]
 * @property {any} [prompt]
 */

/** @param {string} name such as sentence-case */
const words = (name) => name.replaceAll("-", " ");

/**
 * @param {string[]} items
 * @param {string} conjunction
 */
const list = (items, conjunction) =>
    items.length < 2
        ? items.join("")
        : `${items.slice(0, -1).join(", ")} ${conjunction} ${items.at(-1)}`;

/**
 * Each name, with what commitlint's prompt says of it: its description, and
 * its title too where asked for and not merely the name.
 * @param {string[]} names
 * @param {Record<string, { title?: string, description?: string }> | undefined} described
 * @param {boolean} [titled]
 */
const entries = (names, described, titled = false) =>
    names.map((name) => {
        const { title, description } = described?.[name] ?? {};
        const said = [
            titled && title && title.toLowerCase() !== name ? title : "",
            description ?? "",
        ].filter(Boolean);
        return said.length ? `  - ${name}: ${said.join(", ")}` : `  - ${name}`;
    });

/**
 * @param {Resolved} config
 * @returns {string}
 */
export function describe(config) {
    /**
     * A rule that is on and applies "always" or "never".
     * @param {string} name
     * @returns {[number, string, any] | undefined}
     */
    const rule = (name) => {
        const value = config.rules?.[name];
        return Array.isArray(value) && value[0] > 0
            ? /** @type {[number, string, any]} */ (value)
            : undefined;
    };
    const questions = config.prompt?.questions;
    const lines = [
        "This repository's commit message rules, which its commit-msg hook enforces:",
    ];

    const header = rule("header-max-length");
    lines.push(
        `- Header: \`type(scope): Subject\`${header ? `, at most ${header[2]} characters` : ""}. Mark a breaking change with \`!\` before the colon.`,
    );

    const subject = [];
    const subjectCase = rule("subject-case");
    if (subjectCase?.[1] === "always")
        subject.push(`in ${list([subjectCase[2]].flat().map(words), "or")}`);
    const fullStop = rule("subject-full-stop");
    if (fullStop?.[1] === "never")
        subject.push(`not ending in \`${fullStop[2]}\``);
    if (subject.length) lines.push(`- Subject: ${subject.join(", ")}.`);

    const body = ["optional", "after a blank line"];
    const bodyLength = rule("body-max-line-length");
    if (bodyLength)
        body.push(`hard-wrapped so no line passes ${bodyLength[2]} characters`);
    lines.push(`- Body: ${body.join(", ")}, saying why rather than what.`);

    const types = rule("type-enum");
    if (types?.[1] === "always" && types[2]?.length)
        lines.push(
            "- Type, one of:",
            ...entries(types[2], questions?.type?.enum),
        );

    const scopes = rule("scope-enum");
    const delimiters = rule("scope-delimiter-style")?.[2];
    const join = delimiters?.length
        ? `, several joined with \`${delimiters[0]}\``
        : "";
    if (scopes?.[1] === "always" && scopes[2]?.length)
        lines.push(
            `- Scope: optional; when given, one of these${join}:`,
            ...entries(scopes[2], questions?.scope?.enum, true),
        );
    else lines.push(`- Scope: optional, naming the area changed${join}.`);

    return lines.join("\n");
}
