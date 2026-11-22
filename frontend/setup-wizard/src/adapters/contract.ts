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
import type { SaveResponse, SaveResult } from '../application/responses.ts';
import type { Session } from '../application/session.ts';
import type { SaveRequest } from '../domain/diff.ts';
import { isDraftItemId, type DraftItemId } from '../domain/draft-item.ts';
import { isEditableAt } from '../domain/inheritance.ts';
import type { JsonObject } from '@hryvinskyi/admin-ui';
import {
    createScopeTree,
    isScopeId,
    isScopeType,
    type Scope,
    type ScopeId,
    type ScopeTree,
    type ScopeType,
} from '../domain/scope.ts';
import {
    createFormatPattern,
    isSettingKey,
    isSettingKind,
    type FormatPattern,
    type SettingDefinition,
    type SettingKey,
    type SettingKind,
    type SettingOption,
    type StoredValue,
} from '../domain/setting.ts';
import type { SettingState, WizardSnapshot } from '../domain/snapshot.ts';
import { isStepId } from '../domain/steps.ts';
import {
    bool,
    branded,
    ContractError,
    filledText,
    finite,
    items,
    jsonObject,
    keyed,
    list,
    optional,
    record,
    text,
    type Fields,
} from '@hryvinskyi/admin-ui';

/* ------------------------------------------------------------------------------------------------------------
 * Wire shapes
 * ------------------------------------------------------------------------------------------------------------ */

export interface WireScope {
    readonly id: string;
    readonly type: ScopeType;
    readonly name: string;
    readonly code: string;
    readonly domain?: string;
    readonly parent: string | null;
}

export type WireStoredValue = boolean | string | { readonly set: boolean };

export interface WireSetting {
    readonly key: string;
    readonly path: string;
    readonly kind: SettingKind;
    readonly step: string;
    readonly label: string;
    readonly options: readonly { readonly value: string; readonly label: string }[];
    readonly reach: ScopeType;
    readonly builtIn: WireStoredValue;
    readonly values: Readonly<Record<string, WireStoredValue>>;
    readonly locks: Readonly<Record<string, string>>;
    readonly pattern?: { readonly source: string; readonly flags: string };
    readonly min?: number;
    readonly max?: number;
    readonly caseInsensitive?: boolean;
}

export interface WireState {
    readonly scopes: readonly WireScope[];
    readonly settings: readonly WireSetting[];
    readonly items: Readonly<Record<string, JsonObject>>;
}

export type WireSaveResult =
    | { readonly scope: string; readonly key: string; readonly status: 'saved' }
    | { readonly scope: string; readonly key: string; readonly status: 'failed'; readonly reason: string; readonly message?: string };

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

/* ------------------------------------------------------------------------------------------------------------
 * Keys
 * ------------------------------------------------------------------------------------------------------------ */

const SCOPE_KEY = { guard: isScopeId, expected: 'a scope id (default, website:<id> or store:<id>)' } as const;
const ITEM_KEY = { guard: isDraftItemId, expected: 'a draft item id ([a-z][a-z0-9_]{0,31})' } as const;

/** What an item's endpoint name is made of: what the server accepts from an item's provider. */
const ENDPOINT_NAME = /^[a-z][a-z0-9_]{0,31}$/;
const isEndpointName = (raw: string): raw is string => ENDPOINT_NAME.test(raw);
const ENDPOINT_KEY = { guard: isEndpointName, expected: 'an endpoint name ([a-z][a-z0-9_]{0,31})' } as const;

/** An object keyed by scope id where every key is a scope of the tree. */
function byScope<T>(
    value: unknown,
    path: string,
    tree: ScopeTree,
    read: (item: unknown, path: string, scope: ScopeId) => T,
): ReadonlyMap<ScopeId, T> {
    return keyed(value, path, SCOPE_KEY, (item, itemPath, scope) => {
        if (!tree.has(scope)) {
            throw new ContractError(itemPath, 'a scope of the scope tree');
        }
        return read(item, itemPath, scope);
    });
}

/* ------------------------------------------------------------------------------------------------------------
 * State
 * ------------------------------------------------------------------------------------------------------------ */

function parseScope(value: unknown, path: string): Scope {
    const fields = record(value, path);
    const domain = optional(fields, 'domain', path, text);
    const parent = fields['parent'] === null ? null : branded(isScopeId, fields['parent'], `${path}.parent`, 'a scope id or null');
    return {
        id: branded(isScopeId, fields['id'], `${path}.id`, SCOPE_KEY.expected),
        type: branded(isScopeType, fields['type'], `${path}.type`, 'default, website or store'),
        name: text(fields['name'], `${path}.name`),
        code: text(fields['code'], `${path}.code`),
        ...(domain === undefined ? {} : { domain }),
        parent,
    };
}

function parseTree(value: unknown, path: string): ScopeTree {
    const tree = createScopeTree(items(value, path, parseScope));
    if (!tree.ok) {
        throw new ContractError(path, `a scope tree (refused: ${tree.error.code} at ${tree.error.scope})`);
    }
    return tree.value;
}

/** A secret travels as whether it is set, and nothing else: a field beside `set` is refused, never read. */
function secretState(value: unknown, path: string): StoredValue {
    const fields = record(value, path);
    const extra = Object.keys(fields).find((name) => name !== 'set');
    if (extra !== undefined) {
        throw new ContractError(`${path}.${extra}`, 'nothing beside "set" in a secret');
    }
    return { set: bool(fields['set'], `${path}.set`) };
}

/** How each kind's stored value arrives: a flag as a boolean, a secret as whether it is set, the rest as text. */
const STORED_READERS = {
    flag: bool,
    choice: text,
    text,
    number: text,
    secret: secretState,
} as const satisfies Record<SettingKind, (value: unknown, path: string) => StoredValue>;

function parseOption(value: unknown, path: string): SettingOption {
    const fields = record(value, path);
    return { value: text(fields['value'], `${path}.value`), label: text(fields['label'], `${path}.label`) };
}

function parsePattern(value: unknown, path: string): FormatPattern {
    const fields = record(value, path);
    const pattern = createFormatPattern(text(fields['source'], `${path}.source`), text(fields['flags'], `${path}.flags`));
    if (!pattern.ok) {
        throw new ContractError(path, 'an ECMAScript pattern without the global or sticky flag');
    }
    return pattern.value;
}

function parseSetting(value: unknown, path: string, tree: ScopeTree): SettingState {
    const fields = record(value, path);
    const kind = branded(isSettingKind, fields['kind'], `${path}.kind`, 'flag, choice, text, secret or number');
    const pattern = optional(fields, 'pattern', path, parsePattern);
    const min = optional(fields, 'min', path, finite);
    const max = optional(fields, 'max', path, finite);
    const definition: SettingDefinition = {
        key: branded(isSettingKey, fields['key'], `${path}.key`, 'a setting key ([a-z0-9_]+)'),
        path: filledText(fields['path'], `${path}.path`),
        kind,
        step: branded(isStepId, fields['step'], `${path}.step`, 'a step id ([a-z0-9_-]+)'),
        label: text(fields['label'], `${path}.label`),
        options: items(fields['options'], `${path}.options`, parseOption),
        reach: branded(isScopeType, fields['reach'], `${path}.reach`, 'default, website or store'),
        ...(pattern === undefined ? {} : { pattern }),
        ...(min === undefined ? {} : { min }),
        ...(max === undefined ? {} : { max }),
        caseInsensitive: optional(fields, 'caseInsensitive', path, bool) ?? false,
    };
    const readStored = STORED_READERS[kind];
    const withinReach = (item: unknown, itemPath: string, scope: ScopeId): StoredValue => {
        if (!isEditableAt(definition, tree.get(scope))) {
            throw new ContractError(itemPath, 'a scope within the setting\'s reach');
        }
        return readStored(item, itemPath);
    };
    return {
        definition,
        builtIn: readStored(fields['builtIn'], `${path}.builtIn`),
        stored: byScope(fields['values'], `${path}.values`, tree, withinReach),
        locks: byScope(fields['locks'], `${path}.locks`, tree, text),
    };
}

function parseSettings(value: unknown, path: string, tree: ScopeTree): ReadonlyMap<SettingKey, SettingState> {
    const settings = new Map<SettingKey, SettingState>();
    list(value, path).forEach((item, index) => {
        const setting = parseSetting(item, `${path}[${index}]`, tree);
        if (settings.has(setting.definition.key)) {
            throw new ContractError(`${path}[${index}].key`, 'a key no other setting uses');
        }
        settings.set(setting.definition.key, setting);
    });
    return settings;
}

/** Each item's slice: a JSON object under an item id, read later by the item registered under that id. */
function parseItems(value: unknown, path: string): ReadonlyMap<DraftItemId, JsonObject> {
    return keyed(value, path, ITEM_KEY, jsonObject);
}

/** The stored snapshot: the page's initial state, and a settings save's answer. */
export function parseState(value: unknown, path = '$'): WizardSnapshot {
    const fields = record(value, path);
    const tree = parseTree(fields['scopes'], `${path}.scopes`);
    return {
        tree,
        settings: parseSettings(fields['settings'], `${path}.settings`, tree),
        items: parseItems(fields['items'], `${path}.items`),
    };
}

/* ------------------------------------------------------------------------------------------------------------
 * Session
 * ------------------------------------------------------------------------------------------------------------ */

function addressesByScope(value: unknown, path: string): ReadonlyMap<ScopeId, string> {
    return keyed(value, path, SCOPE_KEY, filledText);
}

function itemEndpoints(value: unknown, path: string): ReadonlyMap<DraftItemId, ReadonlyMap<string, string>> {
    return keyed(value, path, ITEM_KEY, (item, itemPath) => keyed(item, itemPath, ENDPOINT_KEY, filledText));
}

/**
 * The session values: the form key, the endpoint addresses and the per-scope links. The page is printed with them,
 * and the session endpoint answers them again once the person signed in anew.
 */
export function parseSession(value: unknown, path = '$'): Session {
    const fields = record(value, path);
    const endpoints = record(fields['endpoints'], `${path}.endpoints`);
    const links = record(fields['links'], `${path}.links`);
    return {
        formKey: filledText(fields['formKey'], `${path}.formKey`),
        endpoints: {
            save: filledText(endpoints['save'], `${path}.endpoints.save`),
            session: filledText(endpoints['session'], `${path}.endpoints.session`),
            items: itemEndpoints(endpoints['items'], `${path}.endpoints.items`),
        },
        links: {
            advanced: addressesByScope(links['advanced'], `${path}.links.advanced`),
            close: addressesByScope(links['close'], `${path}.links.close`),
        },
    };
}

/* ------------------------------------------------------------------------------------------------------------
 * Settings save
 * ------------------------------------------------------------------------------------------------------------ */

type FailedResult = Extract<SaveResult, { readonly status: 'failed' }>;
type ResultHead = Pick<SaveResult, 'scope' | 'key'>;

/** How each failure reason reads its fields: only a refusal carries a message. */
const FAILURE_READERS = {
    locked: (head: ResultHead, fields: Fields, path: string): FailedResult => {
        noMessage(fields, path);
        return { ...head, status: 'failed', reason: 'locked' };
    },
    error: (head: ResultHead, fields: Fields, path: string): FailedResult => {
        noMessage(fields, path);
        return { ...head, status: 'failed', reason: 'error' };
    },
    refused: (head: ResultHead, fields: Fields, path: string): FailedResult => ({
        ...head,
        status: 'failed',
        reason: 'refused',
        message: optional(fields, 'message', path, text) ?? null,
    }),
} as const satisfies Record<FailedResult['reason'], (head: ResultHead, fields: Fields, path: string) => FailedResult>;

const isFailureReason = (raw: string): raw is keyof typeof FAILURE_READERS => Object.hasOwn(FAILURE_READERS, raw);

function noMessage(fields: Fields, path: string): void {
    if (fields['message'] !== undefined) {
        throw new ContractError(`${path}.message`, 'no message beside a reason other than refused');
    }
}

/** How each status reads the rest of a result. */
const STATUS_READERS = {
    saved: (head: ResultHead): SaveResult => ({ ...head, status: 'saved' }),
    failed: (head: ResultHead, fields: Fields, path: string): SaveResult => {
        const reason = branded(isFailureReason, fields['reason'], `${path}.reason`, 'locked, refused or error');
        return FAILURE_READERS[reason](head, fields, path);
    },
} as const satisfies Record<SaveResult['status'], (head: ResultHead, fields: Fields, path: string) => SaveResult>;

const isSaveStatus = (raw: string): raw is keyof typeof STATUS_READERS => Object.hasOwn(STATUS_READERS, raw);

/**
 * The settings save endpoint's answer: one result per sent change, in the order sent, and the snapshot after the
 * save. A result that names another change than the one sent at its place is refused.
 */
export function parseSaveResponse(value: unknown, request: SaveRequest): SaveResponse {
    const fields = record(value, '$');
    const snapshot = parseState(fields['state'], '$.state');
    const raw = list(fields['results'], '$.results');
    if (raw.length !== request.changes.length) {
        throw new ContractError('$.results', `one result per change (${request.changes.length})`);
    }
    const results = raw.map((item, index): SaveResult => {
        const path = `$.results[${index}]`;
        const result = record(item, path);
        const sent = request.changes[index];
        const scope = branded(isScopeId, result['scope'], `${path}.scope`, SCOPE_KEY.expected);
        if (scope !== sent?.scope) {
            throw new ContractError(`${path}.scope`, `the scope of change ${index}`);
        }
        const key = branded(isSettingKey, result['key'], `${path}.key`, 'a setting key ([a-z0-9_]+)');
        if (key !== sent.key) {
            throw new ContractError(`${path}.key`, `the key of change ${index}`);
        }
        const status = branded(isSaveStatus, result['status'], `${path}.status`, 'saved or failed');
        return STATUS_READERS[status]({ scope, key }, result, path);
    });
    return { results, snapshot };
}
