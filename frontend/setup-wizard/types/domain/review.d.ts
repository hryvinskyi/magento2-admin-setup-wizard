/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * What the review lists before a save: one row per pending change. The setting changes come first (by scope, then
 * by setting), then each item's rows in the order the items were registered and the item listed them. A row id
 * names the row among all others and stays the same while the change is pending, so a save's outcome can be put
 * on the row it belongs to.
 */
import { type Change } from './diff.ts';
import { type Draft } from './draft.ts';
import type { DraftItemId, ItemReviewRow } from './draft-item.ts';
import type { ScopeId } from './scope.ts';
import type { SettingKey } from './setting.ts';
/** What names a pending change of each kind: a setting at a scope, or one row of an item. */
export interface ReviewRefs {
    setting: {
        readonly scope: ScopeId;
        readonly key: SettingKey;
    };
    item: {
        readonly item: DraftItemId;
        readonly row: string;
    };
}
export type ReviewRef<K extends keyof ReviewRefs = keyof ReviewRefs> = {
    [P in K]: {
        readonly kind: P;
    } & ReviewRefs[P];
}[K];
export type ReviewRow = {
    readonly kind: 'setting';
    readonly id: string;
    readonly change: Change;
} | {
    readonly kind: 'item';
    readonly id: string;
    readonly item: DraftItemId;
    readonly row: ItemReviewRow;
};
/** The id of the row a reference names. */
export declare function reviewRowId<K extends keyof ReviewRefs>(ref: ReviewRef<K>): string;
/** The id of the row of one setting change. */
export declare const settingRowId: (scope: ScopeId, key: SettingKey) => string;
/** The id of one row of an item. */
export declare const itemRowId: (item: DraftItemId, row: string) => string;
/**
 * Every pending change as a review row.
 *
 * @throws RangeError when an item lists two rows under one key
 */
export declare function reviewRows(draft: Draft, order?: readonly SettingKey[]): readonly ReviewRow[];
/** Drop the pending change one row names. */
export declare function discardChange<K extends keyof ReviewRefs>(draft: Draft, ref: ReviewRef<K>): Draft;
