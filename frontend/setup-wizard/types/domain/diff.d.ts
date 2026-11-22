/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * The pending setting changes of a draft, and the save request that carries them. A change is a real difference
 * from the stored snapshot: setting a scope's own value, or removing it so the scope inherits. Items keep their own
 * pending changes and send them through their own endpoints.
 */
import { type Draft, type Edit } from './draft.ts';
import type { ScopeId } from './scope.ts';
import { type EditValue, type SettingKey } from './setting.ts';
export interface Change {
    readonly scope: ScopeId;
    readonly key: SettingKey;
    readonly edit: Edit<EditValue>;
}
export type WireChange = {
    readonly scope: string;
    readonly key: string;
    readonly op: 'set';
    readonly value: boolean | string;
} | {
    readonly scope: string;
    readonly key: string;
    readonly op: 'inherit';
};
export interface SaveRequest {
    readonly changes: readonly WireChange[];
}
/**
 * Every pending setting change, ordered by scope (tree order), then by `order` (setting keys). Keys `order` leaves
 * out follow in the server's definition order.
 */
export declare function changes(draft: Draft, order?: readonly SettingKey[]): readonly Change[];
/** Whether saving would send anything: a setting change, or an item with a pending change. */
export declare function hasPendingChanges(draft: Draft): boolean;
/** The body of a settings save request: each change once, in the given order. */
export declare function toSaveRequest(list: readonly Change[]): SaveRequest;
