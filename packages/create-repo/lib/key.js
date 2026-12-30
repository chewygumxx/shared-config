// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/create-repo/lib/key.js
//
//

// @ts-check

// The GitHub Apps' private keys, the metadata App's and the Release Please
// App's: where each comes from, what it must look like, and keeping it out
// of every child process that does not need it.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { UsageError } from "./args.js";

/** @typedef {import("./args.js").Options} Options */

/**
 * @typedef {object} KeySources
 * @property {() => Promise<string>} readStdin
 * @property {(path: string) => string} readFile
 * @property {(command: string) => Promise<string>} runCommand
 */

export const DEFAULT_ENV_FILE = join(
    homedir(),
    ".config",
    "chewygumxx",
    "create-repo.env",
);

/**
 * A GitHub App a new repository's workflows act as, by its client ID in a
 * variable and its private key in a secret, both named as here.
 * @typedef {object} App
 * @property {string} title for messages
 * @property {string} flag `--<flag>-key-file`, `--<flag>-key-command`,
 *     `--no-<flag>`
 * @property {"metadataKeyFile" | "releaseKeyFile"} fileOption
 * @property {"metadataKeyCommand" | "releaseKeyCommand"} commandOption
 * @property {"metadata" | "release"} enabledOption
 * @property {string} clientIdVariable
 * @property {string} keyVariable the secret, and the variable that may
 *     carry the key itself
 * @property {string} fileVariable
 * @property {string} commandVariable
 */

/** @type {{ metadata: App, release: App }} */
export const APPS = {
    metadata: {
        title: "metadata App",
        flag: "metadata",
        fileOption: "metadataKeyFile",
        commandOption: "metadataKeyCommand",
        enabledOption: "metadata",
        clientIdVariable: "METADATA_APP_CLIENT_ID",
        keyVariable: "METADATA_APP_PRIVATE_KEY",
        fileVariable: "METADATA_APP_PRIVATE_KEY_FILE",
        commandVariable: "CREATE_REPO_METADATA_KEY_COMMAND",
    },
    release: {
        title: "Release Please App",
        flag: "release",
        fileOption: "releaseKeyFile",
        commandOption: "releaseKeyCommand",
        enabledOption: "release",
        clientIdVariable: "RELEASE_APP_CLIENT_ID",
        keyVariable: "RELEASE_APP_PRIVATE_KEY",
        fileVariable: "RELEASE_APP_PRIVATE_KEY_FILE",
        commandVariable: "CREATE_REPO_RELEASE_PLEASE_KEY_COMMAND",
    },
};

/** Variables that carry a key or lead to it; never passed to children. */
const KEY_VARIABLES = Object.values(APPS).flatMap((app) => [
    app.keyVariable,
    app.fileVariable,
    app.commandVariable,
]);

const PEM =
    /-----BEGIN (?:RSA )?PRIVATE KEY-----[\s\S]+?-----END (?:RSA )?PRIVATE KEY-----/;

/**
 * Loads `KEY=value` lines into `env`, leaving variables already set alone.
 * The default file is optional; a named one must exist.
 * @param {NodeJS.ProcessEnv} env
 * @param {string | undefined} path `--env-file`, or undefined for the default
 * @param {(path: string) => string} [read]
 */
export function loadEnvFile(env, path, read = (p) => readFileSync(p, "utf8")) {
    const file = path ?? DEFAULT_ENV_FILE;
    let text;
    try {
        text = read(file);
    } catch (error) {
        if (
            path === undefined &&
            /** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT"
        ) {
            return;
        }
        throw new UsageError(
            `Cannot read env-file ${file}: ${/** @type {Error} */ (error).message}`,
        );
    }
    for (const [name, value] of Object.entries(parseEnv(text))) {
        if (env[name] === undefined) env[name] = value;
    }
}

/**
 * @param {App} app
 * @param {string} key
 * @param {string} source where the key came from, for the error only
 */
function checkPem(app, key, source) {
    if (!PEM.test(key)) {
        throw new UsageError(
            `The ${app.title} private key from ${source} is not a PEM private key.`,
        );
    }
}

/**
 * @param {App} app
 * @param {KeySources} sources
 * @param {string} path
 */
function readKeyFile(app, sources, path) {
    try {
        return sources.readFile(path);
    } catch (error) {
        throw new UsageError(
            `Cannot read the ${app.title} private key from ${path}: ${/** @type {Error} */ (error).message}`,
        );
    }
}

/**
 * Finds an App's key: `--<flag>-key-file`, then the key variable, then the
 * file variable, then the key command, by flag or variable. The metadata
 * App's by default.
 * @param {Options} options
 * @param {NodeJS.ProcessEnv} env
 * @param {KeySources} sources
 * @param {App} [app]
 * @returns {Promise<{ key: string, source: string }>}
 */
export async function resolveKey(options, env, sources, app = APPS.metadata) {
    /** @type {{ key: string, source: string } | undefined} */
    let found;
    const file = options[app.fileOption];
    const command = options[app.commandOption] ?? env[app.commandVariable];
    const fromVariable = env[app.keyVariable];
    const fileVariable = env[app.fileVariable];
    if (file === "-") {
        found = { key: await sources.readStdin(), source: "standard input" };
    } else if (file !== undefined) {
        found = { key: readKeyFile(app, sources, file), source: file };
    } else if (fromVariable) {
        found = { key: fromVariable, source: app.keyVariable };
    } else if (fileVariable) {
        found = {
            key: readKeyFile(app, sources, fileVariable),
            source: fileVariable,
        };
    } else if (command) {
        found = {
            key: await sources.runCommand(command),
            source: `the command "${command}"`,
        };
    }
    if (!found) {
        throw new UsageError(
            `No ${app.title} private key. Pass --${app.flag}-key-file, or set ${app.keyVariable}, ${app.fileVariable} or ${app.commandVariable} (an env-file may set them), or pass --no-${app.flag}.`,
        );
    }
    checkPem(app, found.key, found.source);
    return found;
}

/**
 * A copy of `env` without the key variables, for child processes.
 * @param {NodeJS.ProcessEnv} env
 */
export function childEnv(env) {
    const copy = { ...env };
    for (const name of KEY_VARIABLES) delete copy[name];
    return copy;
}
