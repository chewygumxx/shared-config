// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/secretlint-rule-preset/index.js
//
//

// @ts-check

// https://github.com/secretlint/secretlint#configuration
//
// The house rules: secretlint's recommended preset, built into its core
// since secretlint 14, which finds credentials by their format, and two
// rules for what these repositories should never track: a `.env` file, and
// a path into the author's home directory.

import { recommendedRules } from "@secretlint/core/builtin";
import { creator as noDotenv } from "@secretlint/secretlint-rule-no-dotenv";
import { creator as noHomedir } from "@secretlint/secretlint-rule-no-homedir";

/** @typedef {import("@secretlint/types").SecretLintRulePresetCreator} SecretLintRulePresetCreator */
/** @typedef {import("@secretlint/types").SecretLintRuleCreator<unknown>} SecretLintRuleCreator */

/** @type {SecretLintRuleCreator[]} */
export const rules = [...recommendedRules, noDotenv, noHomedir];

/** @type {SecretLintRulePresetCreator} */
export const creator = {
    meta: {
        id: "@chewygumxx/secretlint-rule-preset",
        type: "preset",
        recommended: true,
        docs: {
            url: "https://github.com/chewygumxx/shared-config/tree/main/packages/secretlint-rule-preset#readme",
        },
    },
    rules,
    create(context) {
        for (const rule of rules) {
            context.registerRule(rule);
        }
    },
};
