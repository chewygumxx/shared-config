// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/remark-preset/index.js
//
//

// @ts-check
/// <reference types="remark-stringify" />

import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import remarkLintMaximumLineLength from "remark-lint-maximum-line-length";
import remarkLintNoUndefinedReferences from "remark-lint-no-undefined-references";
import remarkPresetLintConsistent from "remark-preset-lint-consistent";
import remarkPresetLintRecommended from "remark-preset-lint-recommended";
import remarkValidateLinks from "remark-validate-links";
import remarkLintNoEmDash from "./no-em-dash.js";

/** @type {import("unified").Preset} */
const preset = {
    settings: {
        bullet: "-",
    },
    plugins: [
        remarkFrontmatter,
        remarkGfm,
        remarkPresetLintRecommended,
        remarkPresetLintConsistent,
        // Stated explicitly: the plugin's docs disagree on its default.
        // remark-lint drops a warning positioned after the last node, so an
        // over-long final line of a file goes unreported.
        [remarkLintMaximumLineLength, 80],
        // GitHub renders `> [!NOTE]` and its siblings as alerts, not as
        // references.
        [
            remarkLintNoUndefinedReferences,
            { allow: [/^!(?:note|tip|important|warning|caution)$/i] },
        ],
        remarkLintNoEmDash,
        // A relative link or image must reach a file, and a fragment a
        // heading, across the files linted together. `repository: false`
        // leaves full URLs to the hosted repository unchecked, which would
        // otherwise make a repository without a Git remote, such as one
        // newly made, fail to lint at all; such a link belongs relative.
        [remarkValidateLinks, { repository: false }],
    ],
};

export default preset;
