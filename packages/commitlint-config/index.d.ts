// vim:set expandtab shiftwidth=4 filetype=typescript:
// SPDX-License-Identifier: (0BSD OR CC0-1.0)

//
//
// ~chewygumxx/shared-config.git
// ::: :/packages/commitlint-config/index.d.ts
//
//

import type { UserConfig } from "@commitlint/types";

/** A commit type or scope, as listed by the rules and the commit prompt. */
export interface Enumerable {
    name: string;
    fullName: string;
    description: string;
}

export interface Options {
    /** Permitted types; when empty or omitted, use the shared types. */
    types?: Enumerable[];
    /** Permitted scopes; when empty or omitted, any scope is accepted. */
    scopes?: Enumerable[];
}

export declare const types: Enumerable[];

export declare function defineConfig(options?: Options): UserConfig;

declare const config: UserConfig;
export default config;
