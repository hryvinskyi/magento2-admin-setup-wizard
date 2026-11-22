/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import { type DraftItem, type ItemIssue } from '../../domain/draft-item.ts';
/** What became of one edit. */
export type ItemEditAnswer = {
    readonly status: 'applied';
}
/** The item refused the edit; `reason` is its own code. */
 | {
    readonly status: 'refused';
    readonly reason: string;
}
/** A save is in flight: nothing changes until it settles. */
 | {
    readonly status: 'locked';
};
export interface DraftItemBinding<S, E> {
    readonly state: S;
    /** Whether the state holds changes the store does not hold yet. */
    readonly pending: boolean;
    /** What keeps the state from being saved as it stands, on every step; none when the item's check failed. */
    readonly issues: readonly ItemIssue[];
    edit(edit: E): ItemEditAnswer;
}
/** @throws UnknownDraftItemError at render when the page holds no such item (not registered, or no state sent) */
export declare function useDraftItem<S, E>(item: DraftItem<S, E>): DraftItemBinding<S, E>;
