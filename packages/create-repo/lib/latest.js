// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/create-repo/lib/latest.js
//
//

// @ts-check

// `bun create @chewygumxx/repo` runs whatever bunx has cached as the
// package's `@latest`, which bunx does not check against npm again for
// some time: a release's fixes can go unused for hours. So the CLI asks npm
// itself, and runs the latest version in its place when it is not.

import { readFileSync } from "node:fs";

/** @type {string} This package's name, as npm knows it. */
export const PACKAGE_NAME = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
).name;

/** Set to `0` to skip the check; the version it runs has it set. */
export const CHECK_VARIABLE = "CREATE_REPO_LATEST_CHECK";

const TIMEOUT_MS = 5000;

/**
 * @typedef {object} LatestOptions
 * @property {string} name this package's name
 * @property {string} version this package's version
 * @property {NodeJS.ProcessEnv} env
 * @property {typeof fetch} [fetch]
 * @property {(message: string) => void} [warn]
 */

/**
 * The version npm calls latest, when it is newer than this one; otherwise,
 * and when the check is off or npm cannot say, undefined.
 * @param {LatestOptions} options
 * @returns {Promise<string | undefined>}
 */
export async function newerVersion({
    name,
    version,
    env,
    fetch = globalThis.fetch,
    warn = (message) => console.error(message),
}) {
    if (env[CHECK_VARIABLE] === "0") return undefined;
    const registry = (
        env.NPM_CONFIG_REGISTRY ||
        env.npm_config_registry ||
        "https://registry.npmjs.org"
    ).replace(/\/+$/, "");
    const url = `${registry}/${name.replace("/", "%2f")}/latest`;
    try {
        const response = await fetch(url, {
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const latest = /** @type {{ version?: unknown }} */ (
            await response.json()
        ).version;
        if (typeof latest !== "string") throw new Error("no version");
        return Bun.semver.order(latest, version) > 0 ? latest : undefined;
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        warn(
            `Could not ask npm for the latest ${name} (${reason}); going on with ${version}.`,
        );
        return undefined;
    }
}

/**
 * The command that runs `latest` with the same arguments, the check off.
 * @param {{ name: string, latest: string, argv: string[], env: NodeJS.ProcessEnv, bun: string }} options
 */
export function relaunch({ name, latest, argv, env, bun }) {
    return {
        file: bun,
        args: ["x", `${name}@${latest}`, ...argv],
        env: { ...env, [CHECK_VARIABLE]: "0" },
    };
}
