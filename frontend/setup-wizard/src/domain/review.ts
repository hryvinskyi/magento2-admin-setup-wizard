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
import { changes, type Change } from './diff.ts';
import { discardItemRow, resetAt, type Draft } from './draft.ts';
import type { DraftItemId, ItemReviewRow } from './draft-item.ts';
import type { ScopeId } from './scope.ts';
import type { SettingKey } from './setting.ts';

/** What names a pending change of each kind: a setting at a scope, or one row of an item. */
export interface ReviewRefs {
    setting: { readonly scope: ScopeId; readonly key: SettingKey };
    item: { readonly item: DraftItemId; readonly row: string };
}

export type ReviewRef<K extends keyof ReviewRefs = keyof ReviewRefs> = {
    [P in K]: { readonly kind: P } & ReviewRefs[P];
}[K];

export type ReviewRow =
    | { readonly kind: 'setting'; readonly id: string; readonly change: Change }
    | { readonly kind: 'item'; readonly id: string; readonly item: DraftItemId; readonly row: ItemReviewRow };

const ROW_IDS: { readonly [K in keyof ReviewRefs]: (ref: ReviewRef<K>) => string } = {
    setting: (ref) => `setting ${ref.scope} ${ref.key}`,
    item: (ref) => `item ${ref.item} ${ref.row}`,
};

const DISCARDS: { readonly [K in keyof ReviewRefs]: (draft: Draft, ref: ReviewRef<K>) => Draft } = {
    setting: (draft, ref) => resetAt(draft, { scope: ref.scope, key: ref.key }),
    item: (draft, ref) => discardItemRow(draft, ref.item, ref.row),
};

/** The id of the row a reference names. */
export function reviewRowId<K extends keyof ReviewRefs>(ref: ReviewRef<K>): string {
    const id: (ref: ReviewRef<K>) => string = ROW_IDS[ref.kind];
    return id(ref);
}

/** The id of the row of one setting change. */
export const settingRowId = (scope: ScopeId, key: SettingKey): string => reviewRowId({ kind: 'setting', scope, key });

/** The id of one row of an item. */
export const itemRowId = (item: DraftItemId, row: string): string => reviewRowId({ kind: 'item', item, row });

/**
 * Every pending change as a review row.
 *
 * @throws RangeError when an item lists two rows under one key
 */
export function reviewRows(draft: Draft, order: readonly SettingKey[] = []): readonly ReviewRow[] {
    const rows: ReviewRow[] = changes(draft, order).map((change) => ({
        kind: 'setting',
        id: settingRowId(change.scope, change.key),
        change,
    }));
    for (const [id, entry] of draft.items) {
        const keys = new Set<string>();
        for (const row of entry.item.reviewRows(entry.cell)) {
            if (keys.has(row.key)) {
                throw new RangeError(`The draft item ${id} lists the review row ${row.key} twice`);
            }
            keys.add(row.key);
            rows.push({ kind: 'item', id: itemRowId(id, row.key), item: id, row });
        }
    }
    return rows;
}

/** Drop the pending change one row names. */
export function discardChange<K extends keyof ReviewRefs>(draft: Draft, ref: ReviewRef<K>): Draft {
    const discard: (draft: Draft, ref: ReviewRef<K>) => Draft = DISCARDS[ref.kind];
    return discard(draft, ref);
}
