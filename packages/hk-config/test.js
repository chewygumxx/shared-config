// vim:set expandtab shiftwidth=4 filetype=javascript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/hk-config/test.js
//
//

// @ts-check

import { afterAll, beforeAll, test } from "bun:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
    chmod,
    mkdir,
    mkdtemp,
    readFile,
    rm,
    symlink,
    writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const emdash = fileURLToPath(new URL("bin/cgxx-lint-emdash", import.meta.url));

// U+2014, escaped so this file does not trip the check it tests.
const dash = "\u2014";

/** @type {string} */
let dir;

beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "hk-config-"));
    await writeFile(join(dir, "clean.md"), "No dash here.\n");
    await writeFile(join(dir, "a,b.md"), `First.\nA ${dash} here.\n`);
});

afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
});

/**
 * @param {string[]} files
 * @param {Record<string, string>} [env]
 */
function lint(files, env = {}) {
    const { GITHUB_ACTIONS: _, ...rest } = process.env;
    return spawnSync(emdash, files, {
        cwd: dir,
        encoding: "utf8",
        env: { ...rest, ...env },
    });
}

test("cgxx-lint-emdash passes files without an em dash, and no files", () => {
    assert.equal(lint(["clean.md"]).status, 0);
    assert.equal(lint([]).status, 0);
});

test("cgxx-lint-emdash names the file and line of each em dash", () => {
    const result = lint(["clean.md", "a,b.md"]);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, `a,b.md:2:A ${dash} here.\n`);
    assert.match(result.stderr, /em dashes are prohibited/);
});

test("cgxx-lint-emdash names the file of a lone file too", () => {
    assert.equal(lint(["a,b.md"]).stdout, `a,b.md:2:A ${dash} here.\n`);
});

test("cgxx-lint-emdash annotates each em dash on GitHub Actions", () => {
    const result = lint(["a,b.md"], { GITHUB_ACTIONS: "true" });
    assert.equal(result.status, 1);
    assert.match(
        result.stdout,
        /^::error file=a%2Cb\.md,line=2,title=Em dash::Em dash \(U\+2014\) is prohibited$/m,
    );
});

// ------------------------------------------------------------------
// cgxx-lint-zsh, against the cases of chewygumxx/shared-config#131
// ------------------------------------------------------------------

const lintZsh = fileURLToPath(new URL("bin/cgxx-lint-zsh", import.meta.url));

// A Zsh script found by its shebang, a completion found only by its
// modeline, and a sh script with a finding shuck would report, which the
// step must leave to ShellCheck.
const scripts = {
    "bin/tool": "#!/usr/bin/env zsh\nprint -r -- hello\n",
    "completions/_x": "#compdef x\n# vim:set filetype=zsh:\n_files\n",
    "a.sh": "#!/bin/sh\nleft_to_shellcheck=1\n",
    "README.md": "Not a script.\n",
};

/**
 * A scratch directory holding `files`, and a function running
 * cgxx-lint-zsh there on all of them, plus any `args` before them.
 * @param {Record<string, string>} files
 */
async function fixture(files) {
    const root = await mkdtemp(join(tmpdir(), "hk-config-zsh-"));
    for (const [path, text] of Object.entries(files)) {
        await mkdir(dirname(join(root, path)), { recursive: true });
        await writeFile(join(root, path), text);
    }
    const { GITHUB_ACTIONS: _, ...env } = process.env;
    /** @param {string[]} [args] */
    const run = (args = []) => {
        const result = spawnSync(lintZsh, [...args, ...Object.keys(files)], {
            cwd: root,
            encoding: "utf8",
            env,
        });
        return { ...result, output: `${result.stdout}${result.stderr}` };
    };
    /** @param {string} path */
    const read = (path) => readFile(join(root, path), "utf8");
    return { root, run, read };
}

/** @type {string[]} */
const zshRoots = [];
afterAll(async () => {
    for (const root of zshRoots.splice(0))
        await rm(root, { recursive: true, force: true });
});

/** @param {Record<string, string>} files */
async function zshFixture(files) {
    const made = await fixture(files);
    zshRoots.push(made.root);
    return made;
}

test("cgxx-lint-zsh needs shuck, as tools.toml pins it", () => {
    assert.equal(spawnSync("shuck", ["--version"]).status, 0);
});

test("cgxx-lint-zsh checks Zsh by shebang and modeline, and leaves sh alone", async () => {
    /** @type {Record<string, string>[]} */
    const configs = [
        {},
        { ".shuck.toml": '[format]\nindent-style = "space"\n' },
    ];
    for (const config of configs) {
        const { run } = await zshFixture({ ...scripts, ...config });
        const result = run();
        assert.equal(result.status, 0, result.output);
        assert.doesNotMatch(result.output, /a\.sh|left_to_shellcheck/);
    }
});

test("cgxx-lint-zsh passes no files, and no Zsh among them", async () => {
    assert.equal(spawnSync(lintZsh, [], { encoding: "utf8" }).status, 0);
    const { run } = await zshFixture({ "a.sh": scripts["a.sh"] });
    assert.equal(run().status, 0);
});

test("cgxx-lint-zsh fails an unused variable, in a completion too", async () => {
    const { run } = await zshFixture({
        "completions/_x": "#compdef x\n# vim:set filetype=zsh:\nunused=1\n",
    });
    const result = run();
    assert.equal(result.status, 1);
    assert.match(result.output, /C001/);
    assert.match(result.output, /completions\/_x/);
});

// After a command, as here, a suppression covers the next command alone;
// before the first, shuck applies it to the whole file, as ShellCheck does.
test("cgxx-lint-zsh honours a suppression for its command alone", async () => {
    const { run } = await zshFixture({
        "bin/tool":
            "#!/usr/bin/env zsh\nprint -r -- start\n# shuck: disable=C001\nkept=1\ndropped=1\n",
    });
    const result = run();
    assert.equal(result.status, 1);
    assert.match(result.output, /dropped/);
    assert.doesNotMatch(result.output, /`kept`/);
});

test("cgxx-lint-zsh fails a formatting difference and leaves the file alone", async () => {
    const text = "#!/usr/bin/env zsh\nif (( $# == 2 )); then\n    :\nfi\n";
    const { run, read } = await zshFixture({ "bin/tool": text });
    const result = run();
    assert.equal(result.status, 1);
    assert.match(result.output, /^\+if \(\(\$# == 2\)\)/m);
    assert.equal(await read("bin/tool"), text);
});

test("cgxx-lint-zsh keeps Zsh as Zsh under a formatting-only config, root or nested", async () => {
    const completion =
        "#compdef x\n# vim:set filetype=zsh:\nif (( $+functions[_git] )); then\n    :\nfi\n";
    const format = '[format]\nindent-style = "space"\nindent-width = 4\n';
    for (const config of [".shuck.toml", "completions/.shuck.toml"]) {
        const { run, read } = await zshFixture({
            "completions/_x": completion,
            [config]: format,
        });
        assert.doesNotMatch(run().output, /\$ \+ functions/);
        assert.equal(run(["--fix"]).status, 0);
        const fixed = await read("completions/_x");
        assert.match(fixed, /\(\(\$\+functions\[_git\]\)\)/);
        assert.equal(run().status, 0);
    }
});

// shuck resolves a pattern against the configuration governing the file,
// which may be nested, and may map the file to Zsh, or to sh. Neither the
// mapping to Zsh nor the configuration's other settings may be lost, and a
// mapping to sh is overridden. Neither script has a shebang to go by.
test("cgxx-lint-zsh parses Zsh as Zsh beneath a nested config, keeping its settings", async () => {
    const zshOnly = "(($+commands[git])) || return\nunused=1\n";
    const { run } = await zshFixture({
        "nest/.shuck.toml":
            '[per-file-shell]\n"util/*" = "zsh"\n"other/*" = "sh"\n\n[lint]\nignore = ["C001"]\n',
        "nest/util/a.zsh": zshOnly,
        "nest/other/b": `# vim:set filetype=zsh:\n${zshOnly}`,
    });
    const result = run();
    assert.equal(result.status, 0, result.output);
});

test("cgxx-lint-zsh matches a path holding glob characters as itself", async () => {
    const { run } = await zshFixture({
        "odd[1]/*x?.zsh": "unused=1\n",
    });
    const result = run();
    assert.equal(result.status, 1);
    assert.match(result.output, /C001/);
});

// Each construct shuck's formatter has been seen to change the meaning of.
const mislaid = {
    "clobber.zsh": '#!/usr/bin/env zsh\ncat >>| "$1"\n',
    "brace.zsh": '#!/usr/bin/env zsh\nPS1="${PS1//"\\${info}"/}"\n',
    "default.zsh":
        '#!/usr/bin/env zsh\nlocal m=(--message="${*:-"Lazy: $(date)"}")\n',
    "pipe/pipe.zsh":
        '#!/usr/bin/env zsh\nout="$(\n    herdr open --label "x" \\\n          --workspace "$W" \\\n          --path  "$p" \\\n          --no-focus | jq -r ".a"\n)"\nprint -r -- "$out"\n',
    "pipe/.shuck.toml":
        '[format]\nindent-style = "space"\nindent-width = 4\nkeep-padding = true\n',
};

test("cgxx-lint-zsh --fix leaves alone, and names, what shuck's layout would change", async () => {
    const { run, read } = await zshFixture({
        ...mislaid,
        "plain.zsh": "#!/usr/bin/env zsh\nif (( $# )); then\n    :\nfi\n",
    });
    const result = run(["--fix"]);
    assert.equal(result.status, 1, result.output);
    for (const [path, text] of Object.entries(mislaid)) {
        assert.equal(await read(path), text, path);
        if (path.endsWith(".zsh"))
            assert.match(
                result.output,
                new RegExp(
                    `${path}: left as it was: shuck's layout would change what it means`,
                ),
            );
    }
    assert.match(await read("plain.zsh"), /^if \(\(\$#\)\); then$/m);
});

// A stand-in for shuck's formatter, to try the guard on chosen layouts:
// `format` writes, over each file named, the candidate of the same name in
// $CANDIDATES, if any, and exits with $STUB_EXIT.
async function stubShuck() {
    const dir = await mkdtemp(join(tmpdir(), "hk-config-stub-"));
    zshRoots.push(dir);
    await writeFile(
        join(dir, "shuck"),
        `#!/usr/bin/env bash
[[ $1 == format ]] || exit 0
for file in "$@"; do
    [[ -f $CANDIDATES/\${file##*/} ]] && cp -- "$CANDIDATES/\${file##*/}" "$file"
done
exit "\${STUB_EXIT:-0}"
`,
    );
    await chmod(join(dir, "shuck"), 0o755);
    return dir;
}

/**
 * Runs the fix with the stand-in on `before`, a file's text, offering
 * `after` as its layout; resolves to the file's text afterwards.
 * @param {string} before
 * @param {string} after
 * @param {Record<string, string>} [env]
 */
async function guarded(before, after, env = {}) {
    const stub = await stubShuck();
    const candidates = await mkdtemp(join(tmpdir(), "hk-config-candidates-"));
    zshRoots.push(candidates);
    await writeFile(join(candidates, "a.zsh"), after);
    const { root, read } = await zshFixture({ "a.zsh": before });
    const result = spawnSync(lintZsh, ["--fix", "a.zsh"], {
        cwd: root,
        encoding: "utf8",
        env: {
            ...process.env,
            PATH: `${stub}:${process.env.PATH}`,
            CANDIDATES: candidates,
            ...env,
        },
    });
    return {
        status: result.status,
        stderr: result.stderr,
        text: await read("a.zsh"),
    };
}

test("the guard keeps a layout that differs only in unquoted whitespace", async () => {
    for (const [before, after] of [
        ["(( x == 1 )) && print ok\n", "((x == 1)) && print ok\n"],
        [
            'print -r -- "$(jq .x <<<"$j" 2>/dev/null)"\n',
            'print -r -- "$(jq .x <<< "$j" 2> /dev/null)"\n',
        ],
    ]) {
        const result = await guarded(before, after);
        assert.equal(result.status, 0, result.stderr);
        assert.equal(result.text, after);
    }
});

test("the guard refuses a layout that changes a quoted word or an expansion", async () => {
    for (const [before, after] of [
        ['print -r -- "a b"\n', 'print -r -- "ab"\n'],
        ["print -r -- 'a b'\n", "print -r -- 'ab'\n"],
        ["print -r -- ${(j: :)argv}\n", "print -r -- ${(j::)argv}\n"],
        ['PS1="${PS1//"\\${x}"/}"\n', 'PS1="${PS1//"\\${x/}"/}"\n'],
    ]) {
        const result = await guarded(before, after);
        assert.equal(result.status, 1, after);
        assert.equal(result.text, before, after);
        assert.match(
            result.stderr,
            /a\.zsh: left as it was: shuck's layout would change what it means/,
        );
    }
});

test("the guard refuses whenever it cannot be sure", async () => {
    const failed = await guarded("(( x == 1 ))\n", "((x == 1))\n", {
        STUB_EXIT: "1",
    });
    assert.equal(failed.status, 1);
    assert.equal(failed.text, "(( x == 1 ))\n");
    assert.match(failed.stderr, /left as it was: shuck failed to format it/);

    const unreadable = await guarded("}\nprint a\n", "}\nprint  a\n");
    assert.equal(unreadable.status, 1);
    assert.equal(unreadable.text, "}\nprint a\n");
    assert.match(unreadable.stderr, /left as it was: zsh cannot read it/);

    // A PATH holding all the wrapper needs but zsh.
    const bin = await mkdtemp(join(tmpdir(), "hk-config-no-zsh-"));
    zshRoots.push(bin);
    for (const tool of [
        "bash",
        "cp",
        "cmp",
        "mktemp",
        "rm",
        "head",
        "tail",
        "grep",
        "printf",
        "tr",
        "awk",
        "env",
    ]) {
        const path = spawnSync("bash", ["-c", `command -v ${tool}`], {
            encoding: "utf8",
        }).stdout.trim();
        if (path) await symlink(path, join(bin, tool));
    }
    const stub = await stubShuck();
    const { root, read } = await zshFixture({ "a.zsh": "(( x == 1 ))\n" });
    const result = spawnSync(lintZsh, ["--fix", "a.zsh"], {
        cwd: root,
        encoding: "utf8",
        env: { PATH: `${stub}:${bin}`, CANDIDATES: root },
    });
    assert.equal(result.status, 1);
    assert.match(
        result.stderr,
        /zsh is not installed, so no layout is written unverified/,
    );
    assert.equal(await read("a.zsh"), "(( x == 1 ))\n");
});

// ------------------------------------------------------------------
// cgxx-lint-tombi
// ------------------------------------------------------------------

const lintTombi = fileURLToPath(
    new URL("bin/cgxx-lint-tombi.js", import.meta.url),
);

const bothSidecars =
    '[files]\nexclude = [ "**/.config/mise/locks/**", "**/.mise/locks/**" ]\n';

/**
 * Runs cgxx-lint-tombi in a scratch Git repository holding `files`, all
 * tracked.
 * @param {Record<string, string>} files
 * @param {Record<string, string>} [env]
 */
async function tombiLint(files, env = {}) {
    const { root } = await zshFixture(files);
    spawnSync("git", ["init", "-q"], { cwd: root });
    spawnSync("git", ["add", "-A"], { cwd: root });
    const { GITHUB_ACTIONS: _, ...rest } = process.env;
    const result = spawnSync(lintTombi, [], {
        cwd: root,
        encoding: "utf8",
        env: { ...rest, ...env },
    });
    return { ...result, output: `${result.stdout}${result.stderr}` };
}

test("cgxx-lint-tombi passes no configuration, and one excluding both", async () => {
    assert.equal((await tombiLint({ "a.toml": "a = 1\n" })).status, 0);
    for (const name of [".tombi.toml", "tombi.toml", ".config/tombi.toml"]) {
        const result = await tombiLint({ [name]: bothSidecars });
        assert.equal(result.status, 0, result.output);
    }
    const pyproject = await tombiLint({
        "pyproject.toml": `[project]\nname = "x"\n\n[tool.tombi.files]\n${bothSidecars.split("\n")[1]}\n`,
    });
    assert.equal(pyproject.status, 0, pyproject.output);
});

test("cgxx-lint-tombi fails a configuration leaving a sidecar to tombi", async () => {
    const result = await tombiLint({
        ".config/tombi.toml":
            'extends = [ "./node_modules/@chewygumxx/tombi-config/tombi.toml" ]\n',
    });
    assert.equal(result.status, 1);
    assert.match(
        result.output,
        /\.config\/tombi\.toml leaves mise's lock sidecars/,
    );
    assert.match(result.output, /not excluded: \.mise\/locks\//);
});

test("cgxx-lint-tombi tries a nested root's tracked sidecars too", async () => {
    const result = await tombiLint(
        {
            "tombi.toml":
                '[files]\nexclude = [ ".config/mise/locks/**", ".mise/locks/**" ]\n',
            "actions/.config/mise/locks/x/1.0.0/pyproject.toml": "[project]\n",
        },
        { GITHUB_ACTIONS: "true" },
    );
    assert.equal(result.status, 1);
    assert.match(
        result.output,
        /not excluded: actions\/\.config\/mise\/locks\/x\/1\.0\.0\/pyproject\.toml/,
    );
    assert.match(
        result.stdout,
        /^::error file=tombi\.toml,title=tombi configuration::/m,
    );
});

test("cgxx-lint-tombi ignores a pyproject.toml without [tool.tombi]", async () => {
    const result = await tombiLint({
        "pyproject.toml": '[project]\nname = "x"\n',
    });
    assert.equal(result.status, 0, result.output);
});
