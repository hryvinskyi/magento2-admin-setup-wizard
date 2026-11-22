/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * The wire contract with the server: the JSON shapes it prints and answers (the `Wire*` types), and the parsers that
 * turn them into the wizard's types. Everything arrives as `unknown`; a field of the wrong shape stops the parse with
 * a `ContractError` naming its path. An item's slice is checked to be a JSON object and is read only by its item.
 */
import type { SaveResponse } from '../application/responses.ts';
import type { Session } from '../application/session.ts';
import type { SaveRequest } from '../domain/diff.ts';
import type { JsonObject } from '@hryvinskyi/admin-ui';
import { type ScopeType } from '../domain/scope.ts';
import { type SettingKind } from '../domain/setting.ts';
import type { WizardSnapshot } from '../domain/snapshot.ts';
export interface WireScope {
    readonly id: string;
    readonly type: ScopeType;
    readonly name: string;
    readonly code: string;
    readonly domain?: string;
    readonly parent: string | null;
}
export type WireStoredValue = boolean | string | {
    readonly set: boolean;
};
export interface WireSetting {
    readonly key: string;
    readonly path: string;
    readonly kind: SettingKind;
    readonly step: string;
    readonly label: string;
    readonly options: readonly {
        readonly value: string;
        readonly label: string;
    }[];
    readonly reach: ScopeType;
    readonly builtIn: WireStoredValue;
    readonly values: Readonly<Record<string, WireStoredValue>>;
    readonly locks: Readonly<Record<string, string>>;
    readonly pattern?: {
        readonly source: string;
        readonly flags: string;
    };
    readonly min?: number;
    readonly max?: number;
    readonly caseInsensitive?: boolean;
}
export interface WireState {
    readonly scopes: readonly WireScope[];
    readonly settings: readonly WireSetting[];
    readonly items: Readonly<Record<string, JsonObject>>;
}
export type WireSaveResult = {
    readonly scope: string;
    readonly key: string;
    readonly status: 'saved';
} | {
    readonly scope: string;
    readonly key: string;
    readonly status: 'failed';
    readonly reason: string;
    readonly message?: string;
};
export interface WireSession {
    readonly formKey: string;
    readonly endpoints: {
        readonly save: string;
        readonly session: string;
        readonly items: Readonly<Record<string, Readonly<Record<string, string>>>>;
    };
    readonly links: {
        readonly advanced: Readonly<Record<string, string>>;
        readonly close: Readonly<Record<string, string>>;
    };
}
/** The stored snapshot: the page's initial state, and a settings save's answer. */
export declare function parseState(value: unknown, path?: string): WizardSnapshot;
/**
 * The session values: the form key, the endpoint addresses and the per-scope links. The page is printed with them,
 * and the session endpoint answers them again once the person signed in anew.
 */
export declare function parseSession(value: unknown, path?: string): Session;
/**
 * The settings save endpoint's answer: one result per sent change, in the order sent, and the snapshot after the
 * save. A result that names another change than the one sent at its place is refused.
 */
export declare function parseSaveResponse(value: unknown, request: SaveRequest): SaveResponse;
