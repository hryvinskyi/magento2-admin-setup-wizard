/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * One draft item as its step sees it: the item's typed state in the current draft, whether it holds changes the
 * store does not, what keeps it from being saved, and the edit the item understands.
 *
 * An edit is answered at once, from the state every edit dispatched so far leaves: applied, refused with the item's
 * own code (nothing is thrown, nothing changes), or locked while a save is in flight.
 */
import { useCallback, useMemo } from 'preact/hooks';
import { isSaving, itemEdit } from '../../application/wizard-store.ts';
import { editItem } from '../../domain/draft.ts';
import { UnknownDraftItemError, type DraftItem, type ItemIssue } from '../../domain/draft-item.ts';
import { useStoreValue } from '../context.tsx';

/** What became of one edit. */
export type ItemEditAnswer =
    | { readonly status: 'applied' }
    /** The item refused the edit; `reason` is its own code. */
    | { readonly status: 'refused'; readonly reason: string }
    /** A save is in flight: nothing changes until it settles. */
    | { readonly status: 'locked' };

export interface DraftItemBinding<S, E> {
    readonly state: S;
    /** Whether the state holds changes the store does not hold yet. */
    readonly pending: boolean;
    /** What keeps the state from being saved as it stands, on every step; none when the item's check failed. */
    readonly issues: readonly ItemIssue[];
    edit(edit: E): ItemEditAnswer;
}

const APPLIED: ItemEditAnswer = Object.freeze({ status: 'applied' });
const LOCKED: ItemEditAnswer = Object.freeze({ status: 'locked' });

/** @throws UnknownDraftItemError at render when the page holds no such item (not registered, or no state sent) */
export function useDraftItem<S, E>(item: DraftItem<S, E>): DraftItemBinding<S, E> {
    const { state, dispatch, latest } = useStoreValue();
    const entry = state.draft.items.get(item.id);
    if (entry === undefined) {
        throw new UnknownDraftItemError(item.id);
    }
    const typed = useMemo(() => item.stateOf(entry.cell), [item, entry]);
    // The draft's entry holds the item behind its guard: a check that throws is logged and reads as nothing.
    const pending = useMemo(() => entry.item.isPending(entry.cell), [entry]);
    const issues = useMemo(() => entry.item.issues(entry.cell), [entry]);

    const edit = useCallback((next: E): ItemEditAnswer => {
        const current = latest();
        if (isSaving(current)) {
            return LOCKED;
        }
        const result = editItem(current.draft, item, next);
        if (!result.ok) {
            return result.error.code === 'refused'
                ? { status: 'refused', reason: result.error.reason }
                : { status: 'refused', reason: result.error.code };
        }
        dispatch({ type: 'editItem', edit: itemEdit(item, next) });
        return APPLIED;
    }, [item, latest, dispatch]);

    return { state: typed, pending, issues, edit };
}
