// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/scripts/check-workspace-versions.mjs
//
//

import { dirname } from "node:path";
import { checkCollections } from "./package.mjs";

const lockfile = Bun.JSONC.parse(await Bun.file("bun.lock").text());
const manifests = new Bun.Glob("packages/*/package.json");

for await (const path of manifests.scan()) {
    const { version } = await Bun.file(path).json();
    const lockedVersion = lockfile.workspaces[dirname(path)]?.version;
    if (lockedVersion !== version) {
        console.error(
            `${path} is ${version}, but bun.lock records ${lockedVersion ?? "no version"}.`,
        );
        process.exitCode = 1;
    }
}

// Each package is tested against the versions bun.lock resolves here, so
// every version it resolves for a package's peer must fall within the peer
// range consumers are told: a bump here prompts the range to follow. A peer
// that is itself a workspace package is resolved at its workspace version.
const workspaceVersions = new Map(
    Object.values(lockfile.workspaces).map(({ name, version }) => [
        name,
        version,
    ]),
);
for await (const path of manifests.scan()) {
    const { name: owner, peerDependencies } = await Bun.file(path).json();
    for (const [name, range] of Object.entries(peerDependencies ?? {})) {
        const resolved = lockfile.packages[name]?.[0];
        const version =
            workspaceVersions.get(name) ??
            resolved?.slice(resolved.lastIndexOf("@") + 1);
        if (!version) {
            console.error(`bun.lock resolves no ${name}, a peer of ${owner}.`);
            process.exitCode = 1;
        } else if (!Bun.semver.satisfies(version, range)) {
            console.error(
                `bun.lock resolves ${name} ${version}, outside ${owner}'s peer range ${range}.`,
            );
            process.exitCode = 1;
        }
    }
}

// A collection pins each workspace member at its workspace version, and
// lists the members that ship skills for the skills CLI to follow.
const problems = await checkCollections(".");
for (const problem of problems) console.error(problem);
if (problems.length) {
    console.error(
        "Run `mise run package:sync` to bring the collections up to date.",
    );
    process.exitCode = 1;
}
