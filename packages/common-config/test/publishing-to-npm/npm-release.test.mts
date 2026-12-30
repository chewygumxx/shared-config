// vim:set expandtab shiftwidth=4 filetype=typescript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/common-config/test/publishing-to-npm/npm-release.test.mts
//
//

// npm-release.mjs against made-up packages and a stand-in registry: what
// preflight refuses, warns of and prints next, and what verify reports of
// a version and how it exits.

import { afterAll, describe, expect, it } from "bun:test";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const script = join(
    import.meta.dir,
    "..",
    "..",
    "skills",
    "publishing-to-npm",
    "scripts",
    "npm-release.mjs",
);

const base = mkdtempSync(join(tmpdir(), "npm-release-"));

/** The registry's documents, by package name. */
const documents: Record<string, { versions: Record<string, unknown> }> = {
    "@scope/published": {
        versions: {
            "1.0.0": {
                version: "1.0.0",
                bin: { tool: "dist/cli.js" },
                dist: {
                    fileCount: 3,
                    attestations: {
                        provenance: {
                            predicateType: "https://slsa.dev/provenance/v1",
                        },
                    },
                },
            },
            "0.1.0": { version: "0.1.0", dist: { fileCount: 3 } },
        },
    },
};

const server = Bun.serve({
    port: 0,
    fetch(request) {
        const path = decodeURIComponent(new URL(request.url).pathname).slice(1);
        const name = Object.keys(documents).find(
            (key) => path === key || path.startsWith(`${key}/`),
        );
        if (name === undefined) {
            return new Response("{}", { status: 404 });
        }
        const document = documents[name];
        if (path === name) {
            return Response.json(document);
        }
        const version = document?.versions[path.slice(name.length + 1)];
        return version === undefined
            ? new Response("{}", { status: 404 })
            : Response.json(version);
    },
});
const registry = `http://localhost:${server.port}`;

afterAll(() => {
    server.stop(true);
    rmSync(base, { recursive: true, force: true });
});

function run(...args: string[]) {
    return new Promise<{
        status: number | null;
        stdout: string;
        stderr: string;
    }>((done) => {
        const child = spawn("node", [script, ...args]);
        let stdout = "";
        let stderr = "";
        child.stdout.on("data", (chunk) => {
            stdout += chunk;
        });
        child.stderr.on("data", (chunk) => {
            stderr += chunk;
        });
        child.on("close", (status) => done({ status, stdout, stderr }));
    });
}

let count = 0;

/** A package directory holding `manifest` and any `files`. */
function project(
    manifest: Record<string, unknown>,
    files: Record<string, string> = {},
): string {
    const dir = join(base, `project-${count++}`);
    mkdirSync(join(dir, "dist"), { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify(manifest));
    for (const [path, text] of Object.entries(files)) {
        writeFileSync(join(dir, path), text);
    }
    return dir;
}

const good = {
    name: "@scope/fresh",
    version: "0.1.0",
    repository: { url: "git+https://github.com/owner/repo.git" },
    files: ["dist"],
    bin: { tool: "dist/cli.js" },
    engines: { node: ">=22" },
    publishConfig: { access: "public", provenance: true },
};

describe("preflight", () => {
    it("passes a ready package and prints the first publish, filled in", async () => {
        const dir = project(good, { "dist/cli.js": "#!/usr/bin/env node\n" });
        const { status, stdout } = await run(
            "preflight",
            dir,
            "--registry",
            registry,
        );
        expect(status).toBe(0);
        expect(stdout).toContain("@scope/fresh is not on the registry");
        expect(stdout).toContain("npm publish --provenance=false");
        expect(stdout).toContain(
            "npm trust github @scope/fresh --repo owner/repo --file publish.yaml --allow-publish --yes",
        );
    });

    it("refuses a version already published", async () => {
        const dir = project(
            { ...good, name: "@scope/published", version: "1.0.0" },
            { "dist/cli.js": "#!/usr/bin/env node\n" },
        );
        const { status, stdout } = await run(
            "preflight",
            dir,
            "--registry",
            registry,
        );
        expect(status).toBe(1);
        expect(stdout).toContain("@scope/published@1.0.0 is already published");
    });

    it("refuses a scoped package without public access or a repository", async () => {
        const dir = project({
            name: "@scope/closed",
            version: "1.0.0",
            files: [],
        });
        const { status, stdout } = await run("preflight", dir, "--offline");
        expect(status).toBe(1);
        expect(stdout).toContain('without publishConfig.access "public"');
        expect(stdout).toContain("no GitHub repository.url");
        expect(stdout).not.toContain("next:");
    });

    it("warns of a bin path npm rewrites, and refuses one without #!", async () => {
        const dir = project(
            { ...good, bin: { tool: "./dist/cli.js" } },
            { "dist/cli.js": "console.log(1);\n" },
        );
        const { status, stdout } = await run("preflight", dir, "--offline");
        expect(status).toBe(1);
        expect(stdout).toContain('write "dist/cli.js", not "./dist/cli.js"');
        expect(stdout).toContain("has no #! line");
    });

    it("notes a bin a build script makes, and refuses one nothing makes", async () => {
        const built = project({ ...good, scripts: { prepack: "tsc" } });
        const unbuilt = project(good);
        expect((await run("preflight", built, "--offline")).status).toBe(0);
        const { status, stdout } = await run("preflight", unbuilt, "--offline");
        expect(status).toBe(1);
        expect(stdout).toContain("nothing builds it");
    });

    it("exits 2 on an unreadable package.json", async () => {
        const { status, stderr } = await run(
            "preflight",
            join(base, "missing"),
        );
        expect(status).toBe(2);
        expect(stderr).toContain("package.json");
    });
});

describe("verify", () => {
    it("reports a version with provenance and its bin", async () => {
        const { status, stdout } = await run(
            "verify",
            "@scope/published",
            "1.0.0",
            "--registry",
            registry,
            "--json",
        );
        expect(status).toBe(0);
        expect(JSON.parse(stdout)).toMatchObject({
            version: "1.0.0",
            provenance: "https://slsa.dev/provenance/v1",
            bin: { tool: "dist/cli.js" },
        });
    });

    it("fails a version without provenance unless told not to", async () => {
        const args = [
            "verify",
            "@scope/published",
            "0.1.0",
            "--registry",
            registry,
        ];
        const missing = await run(...args);
        expect(missing.status).toBe(1);
        expect(missing.stderr).toContain("no provenance");
        expect((await run(...args, "--no-provenance")).status).toBe(0);
    });

    it("exits 4 when the version does not appear in time", async () => {
        const { status, stderr } = await run(
            "verify",
            "@scope/published",
            "2.0.0",
            "--registry",
            registry,
            "--timeout",
            "0",
        );
        expect(status).toBe(4);
        expect(stderr).toContain("did not appear within 0s");
    });

    it("exits 3 when the registry cannot be reached", async () => {
        const { status } = await run(
            "verify",
            "@scope/published",
            "1.0.0",
            "--registry",
            "http://localhost:9",
        );
        expect(status).toBe(3);
    });
});

it("exits 2 on bad arguments", async () => {
    expect((await run()).status).toBe(2);
    expect((await run("verify", "@scope/published")).status).toBe(2);
});
