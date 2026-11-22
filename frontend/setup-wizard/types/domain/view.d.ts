/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * The draft's settings as seen from one scope: what rules, warnings and step plug-ins read. Values are the
 * effective ones once the edits apply.
 */
import { type Draft } from './draft.ts';
import { type Scope, type ScopeId, type ScopeTree } from './scope.ts';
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
export declare function viewOf(draft: Draft, scopeId: ScopeId): SettingsView;
