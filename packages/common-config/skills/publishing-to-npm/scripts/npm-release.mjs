#!/usr/bin/env node
// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/common-config/skills/publishing-to-npm/scripts/npm-release.mjs
//
//

// Usage: npm-release.mjs preflight [dir] | verify <package> <version>
//
// Checks a package before it is published, and the exact version after,
// so neither depends on an agent remembering what npm silently rewrites,
// refuses or takes minutes to show. Node 18 or later alone; read-only,
// asking the registry over HTTPS without credentials.

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const USAGE = `usage: npm-release.mjs preflight [dir] [options]
       npm-release.mjs verify <package> <version> [options]

preflight  Reads dir's package.json (default: the current directory) for
           what would fail or surprise a publish by npm trusted
           publishing, asks the registry whether the package and version
           exist, and prints the commands that come next, filled in.
verify     Polls the registry until <package>@<version> appears or the
           timeout passes, then reports its provenance and bin entries.
           npm takes minutes to show a new version, so a first miss
           proves nothing.

options:
  --registry <url>   The registry. Default: https://registry.npmjs.org
  --offline          preflight: skip the registry.
  --timeout <s>      verify: give up after this many seconds. Default: 600
  --interval <s>     verify: seconds between polls. Default: 15
  --no-provenance    verify: do not require a provenance attestation,
                     as for a first version published by hand.
  --json             Print the result as JSON on stdout.
  -h, --help         Show this help.

Exit codes: 0 ready, or published as required; 1 preflight found an
error, or the version lacks provenance; 2 a bad option or an unreadable
package.json; 3 the registry could not be reached; 4 the version did not
appear before the timeout.

examples:
  npm-release.mjs preflight
  npm-release.mjs preflight packages/cli --offline
  npm-release.mjs verify @scope/name 1.2.3
  npm-release.mjs verify @scope/name 0.1.0 --no-provenance --timeout 300
`;

function usage(message) {
    process.stderr.write(`npm-release.mjs: ${message}\n\n${USAGE}`);
    process.exit(2);
}

let parsed;
try {
    parsed = parseArgs({
        allowPositionals: true,
        options: {
            registry: { type: "string", default: "https://registry.npmjs.org" },
            offline: { type: "boolean", default: false },
            timeout: { type: "string", default: "600" },
            interval: { type: "string", default: "15" },
            "no-provenance": { type: "boolean", default: false },
            json: { type: "boolean", default: false },
            help: { type: "boolean", short: "h", default: false },
        },
    });
} catch (error) {
    usage(error.message);
}
const { values: options, positionals } = parsed;
if (options.help) {
    process.stdout.write(USAGE);
    process.exit(0);
}
const registry = options.registry.replace(/\/+$/, "");

/** The registry's URL of a package, or of one of its versions. */
function registryUrl(name, version) {
    const path = name.startsWith("@") ? name.replace("/", "%2F") : name;
    return `${registry}/${path}${version === undefined ? "" : `/${version}`}`;
}

/** The registry's document, `null` for a 404, or exit 3. */
async function fetchDocument(url) {
    let response;
    try {
        response = await fetch(url, {
            headers: { accept: "application/json" },
        });
    } catch (error) {
        process.stderr.write(
            `npm-release.mjs: ${url}: ${error.cause?.message ?? error.message}\n`,
        );
        process.exit(3);
    }
    if (response.status === 404) {
        return null;
    }
    if (!response.ok) {
        process.stderr.write(
            `npm-release.mjs: ${url}: HTTP ${response.status}\n`,
        );
        process.exit(3);
    }
    return response.json();
}

function githubRepository(repository) {
    const url = typeof repository === "string" ? repository : repository?.url;
    if (typeof url !== "string") {
        return null;
    }
    const match =
        /github\.com[/:]([^/]+)\/([^/#]+?)(?:\.git)?(?:#.*)?$/.exec(url) ??
        /^(?:github:)?([^/:]+)\/([^/]+)$/.exec(url);
    return match ? `${match[1]}/${match[2]}` : null;
}

async function preflight(dir) {
    const file = join(resolve(dir), "package.json");
    let pkg;
    try {
        pkg = JSON.parse(readFileSync(file, "utf8"));
    } catch (error) {
        usage(`${file}: ${error.message}`);
    }
    const findings = [];
    const error = (text) => findings.push({ level: "error", text });
    const warn = (text) => findings.push({ level: "warning", text });
    const note = (text) => findings.push({ level: "note", text });
    const scripts = pkg.scripts ?? {};
    const builds = Boolean(
        scripts.prepack || scripts.prepare || scripts.prepublishOnly,
    );

    if (typeof pkg.name !== "string" || pkg.name === "") {
        error("no name");
    }
    if (pkg.private === true) {
        error('"private": true: npm refuses to publish it');
    }
    if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(pkg.version ?? "")) {
        error(`version ${JSON.stringify(pkg.version)} is not semver`);
    }
    if (pkg.name?.startsWith("@") && pkg.publishConfig?.access !== "public") {
        error(
            'scoped, without publishConfig.access "public": npm publishes a ' +
                "scoped package restricted, which needs a paid plan",
        );
    }
    const repo = githubRepository(pkg.repository);
    if (repo === null) {
        error(
            "no GitHub repository.url: trusted publishing requires it to " +
                "match the repository the publisher names",
        );
    }
    if (pkg.publishConfig?.provenance === true) {
        note(
            "publishConfig.provenance is true: a publish by hand needs " +
                "--provenance=false, as only CI can attest one",
        );
    }
    if (pkg.publishConfig?.registry) {
        warn(
            `publishConfig.registry redirects the publish to ${pkg.publishConfig.registry}`,
        );
    }
    if (!Array.isArray(pkg.files)) {
        warn(
            'no "files": everything npm does not ignore ships; check with npm publish --dry-run',
        );
    }
    const bins =
        typeof pkg.bin === "string"
            ? { [pkg.name?.replace(/^@[^/]+\//, "") ?? ""]: pkg.bin }
            : (pkg.bin ?? {});
    for (const [command, target] of Object.entries(bins)) {
        if (target.startsWith("./")) {
            warn(
                `bin ${command}: write "${target.slice(2)}", not "${target}"; ` +
                    "npm rewrites it and warns that it corrected package.json",
            );
        }
        const path = join(resolve(dir), target);
        if (!existsSync(path)) {
            (builds ? note : error)(
                builds
                    ? `bin ${command}: ${target} does not exist yet; a build ` +
                          'script must make it, and npm warns "No bin file ' +
                          'found" before it runs: check the published bin'
                    : `bin ${command}: ${target} does not exist, and nothing builds it`,
            );
            continue;
        }
        const first = readFileSync(path, "utf8").split("\n", 1)[0];
        if (!first.startsWith("#!")) {
            error(
                `bin ${command}: ${target} has no #! line, so npx and bunx cannot run it`,
            );
        } else if (!/\bnode\b/.test(first)) {
            warn(
                `bin ${command}: ${target} runs with "${first.slice(2).trim()}"; ` +
                    "npx users need that on PATH",
            );
        }
    }
    if (Object.keys(bins).length > 0 && pkg.engines?.node === undefined) {
        warn("a bin without engines.node: say which Node its npx users need");
    }

    let exists = null;
    let published = null;
    if (!options.offline && typeof pkg.name === "string") {
        const document = await fetchDocument(registryUrl(pkg.name));
        exists = document !== null;
        published = exists && pkg.version in (document.versions ?? {});
        if (published) {
            error(
                `${pkg.name}@${pkg.version} is already published; versions are never reused`,
            );
        } else if (!exists) {
            note(
                `${pkg.name} is not on the registry: publish its first ` +
                    "version by hand, then trust the workflow",
            );
        }
    }

    const name = pkg.name ?? "<package>";
    const owner = repo ?? "<owner>/<repo>";
    const hand =
        pkg.publishConfig?.provenance === true ? " --provenance=false" : "";
    const next =
        exists === false
            ? [
                  "npm publish --dry-run",
                  "npm whoami || npm login  # the person, with 2FA",
                  `npm publish${hand}`,
                  `npm trust github ${name} --repo ${owner} --file publish.yaml --allow-publish --yes`,
                  `npm trust list ${name}`,
                  "npm logout",
                  "# then release the next version through CI within 2 days",
              ]
            : ["npm publish --dry-run", "# then release through CI"];

    const errors = findings.filter(({ level }) => level === "error").length;
    if (options.json) {
        process.stdout.write(
            `${JSON.stringify({ name, version: pkg.version, repository: repo, exists, published, findings, next }, null, 2)}\n`,
        );
    } else {
        process.stdout.write(
            `${name}@${pkg.version}${repo ? ` from ${repo}` : ""}\n`,
        );
        for (const { level, text } of findings) {
            process.stdout.write(`  ${level}: ${text}\n`);
        }
        if (errors === 0) {
            process.stdout.write(
                `\nnext:\n${next.map((line) => `  ${line}`).join("\n")}\n`,
            );
        }
    }
    process.exit(errors === 0 ? 0 : 1);
}

async function verify(name, version) {
    const timeout = Number(options.timeout);
    const interval = Number(options.interval);
    if (!(timeout >= 0) || !(interval > 0)) {
        usage("--timeout and --interval take seconds");
    }
    const deadline = Date.now() + timeout * 1000;
    let manifest = null;
    for (;;) {
        manifest = await fetchDocument(registryUrl(name, version));
        if (manifest !== null || Date.now() + interval * 1000 > deadline) {
            break;
        }
        process.stderr.write(`${name}@${version} not there yet; polling\n`);
        await new Promise((done) => setTimeout(done, interval * 1000));
    }
    if (manifest === null) {
        process.stderr.write(
            `npm-release.mjs: ${name}@${version} did not appear within ${timeout}s; ` +
                "check the workflow's log for '+ <package>@<version>'\n",
        );
        process.exit(4);
    }
    const provenance =
        manifest.dist?.attestations?.provenance?.predicateType ?? null;
    const result = {
        name,
        version: manifest.version,
        provenance,
        bin: manifest.bin ?? null,
        gitHead: manifest.gitHead ?? null,
        fileCount: manifest.dist?.fileCount ?? null,
        next: [
            `cd "$(mktemp -d)" && npx -y ${name}@${version} --version`,
            "npm audit signatures  # in a project that installs it",
        ],
    };
    const missing = provenance === null && !options["no-provenance"];
    if (options.json) {
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    } else {
        process.stdout.write(
            [
                `${name}@${result.version} is published`,
                `  provenance: ${provenance ?? "none"}`,
                `  bin: ${result.bin ? JSON.stringify(result.bin) : "none"}`,
                `  files: ${result.fileCount ?? "unknown"}`,
                "next:",
                ...result.next.map((line) => `  ${line}`),
                "",
            ].join("\n"),
        );
    }
    if (missing) {
        process.stderr.write(
            "npm-release.mjs: no provenance: a publish from CI by OIDC of a " +
                "public package from a public repository should carry one\n",
        );
    }
    process.exit(missing ? 1 : 0);
}

const [command, ...rest] = positionals;
if (command === "preflight" && rest.length <= 1) {
    await preflight(rest[0] ?? ".");
} else if (command === "verify" && rest.length === 2) {
    await verify(rest[0], rest[1]);
} else {
    usage(command === undefined ? "no command" : `bad arguments to ${command}`);
}
