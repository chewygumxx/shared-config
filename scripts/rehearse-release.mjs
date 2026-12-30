// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
// ~chewygumxx/shared-config.git
// ::: :/scripts/rehearse-release.mjs
//

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { run } from "../packages/create-repo/lib/run.js";
import { registryState, waitForRegistry } from "./npm-registry.mjs";
import {
    npmResult,
    packReleaseArtifacts,
    selectReleaseTarball,
} from "./release-artifacts.mjs";
import {
    applyReleaseChanges,
    bunLockfilePlugin,
    releaseManifest,
    withDetachedCheckout,
} from "./release-proposal.mjs";

const fixtures = ["packages/commitlint-config", "packages/create-repo"];

function updateJson(path, update) {
    return {
        path,
        createIfMissing: false,
        updater: {
            updateContent(content) {
                const json = JSON.parse(content);
                update(json);
                return `${JSON.stringify(json, null, 4)}\n`;
            },
        },
    };
}

/**
 * The fixtures' release versions, and those of the workspace packages that
 * depend on them, as Release Please's node-workspace plugin releases a
 * collection with its members.
 */
async function releaseVersions() {
    const manifest = await Bun.file(releaseManifest).json();
    const packages = new Map();
    for (const path of Object.keys(manifest)) {
        const pkg = await Bun.file(`${path}/package.json`).json();
        packages.set(path, pkg);
    }
    const versions = new Map();
    const bump = (path) => {
        const [major, minor, patch] = manifest[path]
            .split(/[+-]/)[0]
            .split(".")
            .map(Number);
        versions.set(path, `${major}.${minor}.${patch + 1}-rehearsal.0`);
    };
    for (const path of fixtures) bump(path);
    for (let grew = true; grew; ) {
        grew = false;
        const released = new Set(
            [...versions.keys()].map((path) => packages.get(path).name),
        );
        for (const [path, pkg] of packages) {
            if (versions.has(path)) continue;
            const names = Object.keys(pkg.dependencies ?? {});
            if (!names.some((name) => released.has(name))) continue;
            bump(path);
            grew = true;
        }
    }
    return { versions, packages };
}

async function prepare(output) {
    const { GitHub } = await import("release-please");
    const { versions, packages } = await releaseVersions();
    const byName = new Map(
        [...versions].map(([path, version]) => [
            packages.get(path).name,
            version,
        ]),
    );
    const candidates = [...versions].map(([path, version]) => ({
        pullRequest: {
            updates: [
                updateJson(`${path}/package.json`, (json) => {
                    json.version = version;
                    for (const name of Object.keys(json.dependencies ?? {}))
                        if (byName.has(name))
                            json.dependencies[name] = byName.get(name);
                }),
                updateJson(releaseManifest, (json) => {
                    json[path] = version;
                }),
            ],
        },
    }));
    // Release Please renders its normal combined changes against local files.
    const github = {
        buildChangeSet: GitHub.prototype.buildChangeSet,
        async getFileContentsOnBranch(path) {
            const content = await Bun.file(path).text();
            return {
                content: Buffer.from(content).toString("base64"),
                parsedContent: content,
            };
        },
    };
    await bunLockfilePlugin(github, "main", () => {}).run(candidates);
    const updates = candidates.flatMap(
        ({ pullRequest }) => pullRequest.updates,
    );
    const changes = await github.buildChangeSet(updates, "main");
    await mkdir(output, { recursive: true });

    await withDetachedCheckout(async (cwd) => {
        await applyReleaseChanges(cwd, changes);
        const { stdout: patch } = await run(
            "git",
            ["diff", "--binary", "--no-textconv", "--no-ext-diff"],
            { cwd, capture: true },
        );
        await Bun.write(join(output, "release.patch"), patch);
        await packReleaseArtifacts(cwd, "HEAD", output);
    });
}

async function verify(output) {
    const { packages } = await Bun.file(join(output, "packages.json")).json();
    const { versions } = await releaseVersions();
    assert.deepEqual(
        packages.map(({ path }) => path).sort(),
        [...versions.keys()].sort(),
    );
    const preload = join(output, "registry.mjs");
    await Bun.write(
        preload,
        "globalThis.fetch = async () => new Response(null, { status: 404 });\n",
    );
    await run(process.execPath, [
        "--preload",
        preload,
        "scripts/release-status.mjs",
        "--check",
        "--base",
        "HEAD",
    ]);

    const { stdout: head } = await run("git", ["rev-parse", "HEAD"], {
        capture: true,
    });
    for (const { path, version } of packages) {
        const tag = `${path.split("/").at(-1)}@${version}`;
        const { tarball, name, filename, integrity } =
            await selectReleaseTarball(process.cwd(), output, head.trim(), tag);
        const { stdout } = await run(
            "npm",
            [
                "publish",
                tarball,
                "--dry-run",
                "--offline",
                "--json",
                "--ignore-scripts",
                "--tag",
                "rehearsal",
            ],
            { capture: true },
        );
        const result = npmResult(stdout);
        assert.equal(result.name, name);
        assert.equal(result.version, version);
        assert.equal(result.integrity, integrity);
        const bytes = await Bun.file(tarball).arrayBuffer();

        const metadata = `https://registry.npmjs.org/${encodeURIComponent(name)}/${version}`;
        const url = `https://registry.npmjs.org/${name}/-/${filename}`;
        let metadataReads = 0;
        let tarballReads = 0;
        const request = async (input) => {
            if (String(input) === metadata) {
                if (++metadataReads === 1)
                    return new Response(null, { status: 404 });
                return Response.json({
                    name,
                    version,
                    dist: { integrity, tarball: url },
                });
            }
            assert.equal(String(input), url);
            if (++tarballReads === 1)
                return new Response(null, { status: 404 });
            return new Response(bytes);
        };
        await waitForRegistry([{ name, version }], {
            read: (name, version) =>
                registryState(name, version, request, integrity),
            interval: 1,
            timeout: 1000,
        });
        assert.equal(metadataReads, 3);
        assert.equal(tarballReads, 2);
    }
}

const [mode, directory] = process.argv.slice(2);
if (!directory || !["prepare", "verify"].includes(mode))
    throw new Error(
        "Usage: bun scripts/rehearse-release.mjs prepare|verify <artifact directory>",
    );
await (mode === "prepare" ? prepare : verify)(resolve(directory));
