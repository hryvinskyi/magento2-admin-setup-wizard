/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The page configuration a wizard's template prints as JSON inside the wizard's root: which wizard it is, the session
 * values, the wording, the step plug-ins to load, the scope to open at, the stored state and the data each plug-in
 * alone reads. It arrives as `unknown`; a field of the wrong shape stops the parse with a `ContractError` naming the
 * first wrong path, so a half-read configuration never starts a wizard.
 *
 * The session values (`formKey`, `endpoints`, `links`) are the document the session endpoint answers, and the state
 * is the one a settings save answers: both are read by the parsers of those answers, at their paths in this document.
 */
import type { Session } from '../application/session.ts';
import type { JsonValue } from '@hryvinskyi/admin-ui';
import { isEditableAt } from '../domain/inheritance.ts';
import { isScopeId, isScopeType, type ScopeId, type ScopeType } from '../domain/scope.ts';
import type { WizardSnapshot } from '../domain/snapshot.ts';
import { parseSession, parseState, type WireSession, type WireState } from './contract.ts';
import {
    at,
    branded,
    ContractError,
    filledText,
    items,
    json,
    keyed,
    optional,
    record,
    text,
} from '@hryvinskyi/admin-ui';

/** The page configuration as the server prints it. */
export interface WirePageConfig extends WireSession {
    readonly wizard: {
        readonly id: string;
        readonly title: string;
        readonly breadcrumbs?: readonly string[];
        readonly icon: string;
        readonly reach: ScopeType;
    };
    readonly locale: string;
    readonly phrases: Readonly<Record<string, string>>;
    readonly plugins: readonly { readonly id: string; readonly module: string }[];
    readonly initialScope: string;
    readonly state: WireState;
    readonly extensions: Readonly<Record<string, unknown>>;
}

/** Which wizard the page shows. */
export interface WizardIdentity {
    readonly id: string;
    /** Translated by the server. */
    readonly title: string;
    /**
     * The trail of the admin menu that leads to the wizard, outermost first, translated by the server; empty when the
     * wizard declares none or the document carries none.
     */
    readonly breadcrumbs: readonly string[];
    /** The name of the glyph the page's header draws; empty for none. */
    readonly icon: string;
    /** The narrowest scope the wizard offers: every scope of its tree lies within it. */
    readonly reach: ScopeType;
}

/** A step plug-in the page loads. */
export interface PluginReference {
    readonly id: string;
    /** The bare specifier the page's import map resolves. */
    readonly module: string;
}

export interface PageConfig {
    readonly wizard: WizardIdentity;
    /** The session values the page was printed with; the page renews them later, so nothing keeps these. */
    readonly session: Session;
    /** The admin user's interface locale, for plural rules and number formats. */
    readonly locale: string;
    /** Phrase key → text already translated by the server. */
    readonly phrases: ReadonlyMap<string, string>;
    /** In the order the page loads and registers them. */
    readonly plugins: readonly PluginReference[];
    readonly initialScope: ScopeId;
    readonly state: WizardSnapshot;
    /** Plug-in id → data only that plug-in reads; the plug-in parses it. */
    readonly extensions: ReadonlyMap<string, JsonValue>;
}

/** What a wizard id and a plug-in id are made of: what the server accepts for either. */
const ID = /^[a-z][a-z0-9_]{0,31}$/;
const isId = (raw: string): raw is string => ID.test(raw);
const ID_EXPECTED = 'an id ([a-z][a-z0-9_]{0,31})';

/** A glyph name: lower-case letters, digits and hyphens, or empty for none. */
const ICON = /^[a-z0-9-]*$/;
const isIcon = (raw: string): raw is string => ICON.test(raw);

function parseWizard(value: unknown, path: string): WizardIdentity {
    const fields = record(value, path);
    return {
        id: branded(isId, fields['id'], `${path}.id`, ID_EXPECTED),
        title: filledText(fields['title'], `${path}.title`),
        breadcrumbs: optional(fields, 'breadcrumbs', path, (trail, trailPath) => items(trail, trailPath, filledText)) ?? [],
        icon: branded(isIcon, fields['icon'], `${path}.icon`, 'a glyph name ([a-z0-9-]*)'),
        reach: branded(isScopeType, fields['reach'], `${path}.reach`, 'default, website or store'),
    };
}

/** A state whose every scope lies within the wizard's reach: the server narrows the tree to it. */
function stateWithin(value: unknown, path: string, reach: ScopeType): WizardSnapshot {
    const state = parseState(value, path);
    const index = state.tree.scopes.findIndex((scope) => !isEditableAt({ reach }, scope));
    if (index >= 0) {
        throw new ContractError(`${path}.scopes[${index}]`, `a scope within the wizard's reach (${reach})`);
    }
    return state;
}

function parsePlugins(value: unknown, path: string): readonly PluginReference[] {
    const ids = new Set<string>();
    return items(value, path, (item, itemPath) => {
        const fields = record(item, itemPath);
        const id = branded(isId, fields['id'], `${itemPath}.id`, ID_EXPECTED);
        if (ids.has(id)) {
            throw new ContractError(`${itemPath}.id`, 'an id no other plug-in uses');
        }
        ids.add(id);
        return { id, module: filledText(fields['module'], `${itemPath}.module`) };
    });
}

function textsByKey(value: unknown, path: string): ReadonlyMap<string, string> {
    return new Map(Object.entries(record(value, path)).map(([key, item]) => [key, text(item, at(path, key))]));
}

function scopeIn(state: WizardSnapshot, value: unknown, path: string): ScopeId {
    const scope = branded(isScopeId, value, path, 'a scope id (default, website:<id> or store:<id>)');
    if (!state.tree.has(scope)) {
        throw new ContractError(path, 'a scope of the scope tree');
    }
    return scope;
}

/** The page configuration the wizard's template prints. */
export function parsePageConfig(value: unknown): PageConfig {
    const fields = record(value, '$');
    const wizard = parseWizard(fields['wizard'], '$.wizard');
    const session = parseSession(value, '$');
    const state = stateWithin(fields['state'], '$.state', wizard.reach);
    return {
        wizard,
        session,
        locale: filledText(fields['locale'], '$.locale'),
        phrases: textsByKey(fields['phrases'], '$.phrases'),
        plugins: parsePlugins(fields['plugins'], '$.plugins'),
        initialScope: scopeIn(state, fields['initialScope'], '$.initialScope'),
        state,
        extensions: keyed(fields['extensions'], '$.extensions', { guard: isId, expected: ID_EXPECTED }, json),
    };
}
