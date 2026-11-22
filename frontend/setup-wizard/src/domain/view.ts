/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The draft's settings as seen from one scope: what rules, warnings and step plug-ins read. Values are the
 * effective ones once the edits apply.
 */
import { effectiveAt, isWithinReach, lockAt, ownAt, type Draft } from './draft.ts';
import { DEFAULT_SCOPE, type Scope, type ScopeId, type ScopeTree } from './scope.ts';
import type { SettingDefinition, SettingKey, SettingValue } from './setting.ts';

export interface SettingsView {
    readonly scope: Scope;
    readonly tree: ScopeTree;
    /** Every setting definition, in the server's order. */
    definitions(): readonly SettingDefinition[];
    definition(key: SettingKey): SettingDefinition | undefined;
    /** The effective value at this scope; undefined for a key the state does not hold. */
    value(key: SettingKey): SettingValue | undefined;
    /** The effective value at another scope, for rules that read a website's setting from a store view. */
    valueAt(key: SettingKey, scope: ScopeId): SettingValue | undefined;
    /** Whether this scope has a value of its own (the default scope always uses its own or the built-in). */
    isOwn(key: SettingKey): boolean;
    isLocked(key: SettingKey): boolean;
    isWithinReach(key: SettingKey): boolean;
    /**
     * Whether a person can change the value here right now: within reach, not locked, and either the default
     * scope or a scope that already overrides it. An inherited value has to be overridden first.
     */
    isEditable(key: SettingKey): boolean;
}

/** @throws UnknownScopeError */
export function viewOf(draft: Draft, scopeId: ScopeId): SettingsView {
    const tree = draft.snapshot.tree;
    const scope = tree.get(scopeId);
    const has = (key: SettingKey): boolean => draft.snapshot.settings.has(key);
    const valueAt = (key: SettingKey, at: ScopeId): SettingValue | undefined =>
        (has(key) ? effectiveAt(draft, at, key) : undefined);
    const isOwn = (key: SettingKey): boolean => has(key) && ownAt(draft, scopeId, key) !== undefined;
    const isLocked = (key: SettingKey): boolean => has(key) && lockAt(draft, scopeId, key) !== undefined;
    const withinReach = (key: SettingKey): boolean => has(key) && isWithinReach(draft, scopeId, key);

    return Object.freeze({
        scope,
        tree,
        definitions: (): readonly SettingDefinition[] =>
            [...draft.snapshot.settings.values()].map((state) => state.definition),
        definition: (key: SettingKey): SettingDefinition | undefined => draft.snapshot.settings.get(key)?.definition,
        value: (key: SettingKey): SettingValue | undefined => valueAt(key, scopeId),
        valueAt,
        isOwn,
        isLocked,
        isWithinReach: withinReach,
        isEditable: (key: SettingKey): boolean =>
            withinReach(key) && !isLocked(key) && (scopeId === DEFAULT_SCOPE || isOwn(key)),
    });
}
