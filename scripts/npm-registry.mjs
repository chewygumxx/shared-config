// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
// ~chewygumxx/shared-config.git
// ::: :/scripts/npm-registry.mjs
//

import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

const registry = "https://registry.npmjs.org";

class IntegrityError extends Error {}

/**
 * A version can be listed before its tarball is available to install.
 * @param {string} name
 * @param {string} version
 * @param {typeof fetch} [request]
 * @param {string} [expectedIntegrity]
 * @returns {Promise<"missing" | "processing" | "downloadable">}
 */
export async function registryState(
    name,
    version,
    request = fetch,
    expectedIntegrity,
) {
    const metadata = await request(
        `${registry}/${encodeURIComponent(name)}/${encodeURIComponent(version)}`,
        { cache: "no-cache", signal: AbortSignal.timeout(10000) },
    );
    if (metadata.status === 404) return "missing";
    if (!metadata.ok)
        throw new Error(
            `npm metadata returned HTTP ${metadata.status} for ${name}@${version}`,
        );

    const {
        name: actualName,
        version: actualVersion,
        dist,
    } = await metadata.json();
    if (actualName !== name || actualVersion !== version || !dist?.integrity) {
        throw new Error(
            `npm returned unexpected metadata for ${name}@${version}`,
        );
    }
    const hashes = dist.integrity.split(/\s+/);
    if (expectedIntegrity && !hashes.includes(expectedIntegrity))
        throw new IntegrityError(
            `npm metadata for ${name}@${version} does not match the verified CI tarball`,
        );

    const url = new URL(dist.tarball);
    if (url.origin !== registry) {
        throw new Error(
            `npm tarball for ${name}@${version} is outside the registry`,
        );
    }
    const tarball = await request(url, {
        redirect: "error",
        signal: AbortSignal.timeout(10000),
    });
    if (tarball.status === 404) return "processing";
    if (!tarball.ok)
        throw new Error(
            `npm tarball returned HTTP ${tarball.status} for ${name}@${version}`,
        );

    const hash = createHash("sha512").update(
        Buffer.from(await tarball.arrayBuffer()),
    );
    const integrity = `sha512-${hash.digest("base64")}`;
    if (
        !hashes.includes(integrity) ||
        (expectedIntegrity && integrity !== expectedIntegrity)
    ) {
        throw new IntegrityError(
            `npm tarball integrity mismatch for ${name}@${version}`,
        );
    }
    return "downloadable";
}

/** The Accept header npm and Bun send for a package's document. */
const installAccept =
    "application/vnd.npm.install-v1+json; q=1.0, application/json; q=0.8, */*";

/**
 * Whether an install resolving a range would find the version. npm and Bun
 * read the package's abbreviated document, which the registry's CDN caches
 * for up to five minutes, apart from the version's own document. So a
 * version can be downloadable before an install can find it. The request
 * is made as theirs are, to see what they see.
 * @param {string} name
 * @param {string} version
 * @param {typeof fetch} [request]
 */
export async function listedForInstall(name, version, request = fetch) {
    const response = await request(`${registry}/${encodeURIComponent(name)}`, {
        headers: { accept: installAccept },
        signal: AbortSignal.timeout(10000),
    });
    if (response.status === 404) return false;
    if (!response.ok)
        throw new Error(
            `npm package document returned HTTP ${response.status} for ${name}`,
        );
    const { versions } = await response.json();
    return Object.hasOwn(versions ?? {}, version);
}

/**
 * registryState, but "processing" until an install can find the version.
 * @param {string} name
 * @param {string} version
 * @param {typeof fetch} [request]
 * @returns {Promise<"missing" | "processing" | "downloadable">}
 */
export async function installState(name, version, request = fetch) {
    const state = await registryState(name, version, request);
    if (state !== "downloadable") return state;
    return (await listedForInstall(name, version, request))
        ? "downloadable"
        : "processing";
}

/**
 * @param {{ name: string, version: string }[]} packages
 * @param {{ read?: typeof registryState, interval?: number, timeout?: number }} [options]
 */
export async function waitForRegistry(
    packages,
    { read = registryState, interval = 20000, timeout = 15 * 60 * 1000 } = {},
) {
    const pending = new Map(
        packages.map(({ name, version }) => [name, version]),
    );
    const deadline = Date.now() + timeout;
    while (pending.size) {
        const results = await Promise.allSettled(
            [...pending].map(async ([name, version]) => {
                const state = await read(name, version);
                console.log(`${name}@${version} | ${state}`);
                if (state === "downloadable") pending.delete(name);
            }),
        );
        for (const result of results) {
            if (result.status === "rejected") {
                if (result.reason instanceof IntegrityError)
                    throw result.reason;
                console.error(result.reason.message);
            }
        }
        if (!pending.size) return;
        if (Date.now() >= deadline) {
            const versions = [...pending].map(
                ([name, version]) => `${name}@${version}`,
            );
            throw new Error(
                `npm tarball verification timed out for ${versions.join(", ")}`,
            );
        }
        await delay(interval);
    }
}

// The registry job needs only Node and these two arguments.
if (import.meta.main) {
    const [name, version, integrity] = process.argv.slice(2);
    if (!name || !version || !/^sha512-[A-Za-z0-9+/]{86}==$/.test(integrity))
        throw new Error(
            "Usage: node scripts/npm-registry.mjs <package> <version> <integrity>",
        );
    await waitForRegistry([{ name, version }], {
        read: (packageName, packageVersion) =>
            registryState(packageName, packageVersion, fetch, integrity),
    });
}
