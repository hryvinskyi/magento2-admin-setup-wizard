/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * Where a field's value comes from at the scope being edited, as a field shows it next to the control. The answers
 * are checked in order, so each field has exactly one:
 *
 * 1. `locked`: deployment configuration fixes the value here; nothing in the wizard can change it.
 * 2. `outOfReach`: the setting cannot be set at this kind of scope; `target` is the scope where it can (the store
 *    view's website, or the default scope).
 * 3. `default`: the default scope, whose value (its own, or the built-in one when `own` is false) applies wherever
 *    no scope below sets one; `overriders` are the scopes below that do.
 * 4. `own`: a website or store view with a value of its own.
 * 5. `inherited`: a website or store view taking the value of the nearest ancestor that sets one, or the built-in.
 */
import { type Draft } from './draft.ts';
import { type ValueSource } from './inheritance.ts';
import { type ScopeId, type ScopeType } from './scope.ts';
import type { SettingKey } from './setting.ts';
export type FieldOrigin = {
    readonly kind: 'locked';
    readonly message: string;
} | {
    readonly kind: 'outOfReach';
    readonly reach: ScopeType;
    readonly target: ScopeId | null;
} | {
    readonly kind: 'default';
    readonly own: boolean;
    readonly overriders: readonly ScopeId[];
} | {
    readonly kind: 'own';
    readonly scopeType: Exclude<ScopeType, 'default'>;
} | {
    readonly kind: 'inherited';
    readonly from: ValueSource;
};
export type FieldOriginKind = FieldOrigin['kind'];
/** Where one setting's value comes from at `scope`, edits included. @throws UnknownSettingError, UnknownScopeError */
export declare function settingOrigin(draft: Draft, scope: ScopeId, key: SettingKey): FieldOrigin;
