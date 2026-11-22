/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import { type ValueSource } from '../../domain/inheritance.ts';
import { type FieldOrigin } from '../../domain/origin.ts';
import type { Scope, ScopeId, ScopeTree } from '../../domain/scope.ts';
import { type EditValue, type SettingDefinition, type SettingKey, type SettingValue } from '../../domain/setting.ts';
import { type IssueCode } from '../../domain/validation.ts';
export interface ScopeBinding {
    readonly scope: Scope;
    readonly tree: ScopeTree;
    /** Edit another scope; the draft is kept, what was touched is forgotten. */
    select(scope: ScopeId): void;
}
export declare function useScope(): ScopeBinding;
export interface SettingBinding {
    readonly definition: SettingDefinition;
    /** The value that applies here once the edits apply. */
    readonly value: SettingValue;
    /** Whether this scope has a value of its own. */
    readonly own: boolean;
    /** Where the value would come from without one: the nearest ancestor that sets it, or the built-in default. */
    readonly inheritedFrom: ValueSource;
    /** Within reach, not locked, and either the default scope or already overridden here. */
    readonly editable: boolean;
    /** Whether the setting can be set at this scope at all. */
    readonly withinReach: boolean;
    /** Why deployment configuration locks it here. */
    readonly lock: string | null;
    /** Where the value comes from here, as the field's origin line shows it. */
    readonly origin: FieldOrigin;
    readonly touched: boolean;
    /** The first problem to show: only once touched, and only where the person can change the value. */
    readonly error: IssueCode | null;
    /** Whether this scope has a pending change of the setting. */
    readonly changed: boolean;
    /** Whether a new secret is being typed over one the store keeps, which `discard()` keeps instead. */
    readonly replacing: boolean;
    set(value: EditValue): void;
    inherit(): void;
    override(): void;
    touch(): void;
    /** Drops this scope's pending change, back to what is stored. */
    discard(): void;
}
/** @throws UnknownSettingError for a key the page state does not hold */
export declare function useSetting(key: SettingKey): SettingBinding;
