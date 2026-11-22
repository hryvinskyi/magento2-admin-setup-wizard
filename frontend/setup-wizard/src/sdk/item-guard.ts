/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * A plug-in's fault is never the page's: every question the frame asks a draft item about its state goes through
 * this guard, which the registry puts around each item as it is registered. The draft, the store, the hooks, the
 * footer's count, the review and saving everything therefore only ever hold the guarded item.
 *
 * A call that throws is logged once per item and question and answers the safe value:
 *
 * - whether it is pending: no — an item that cannot say is not sent;
 * - its review rows: none (rows that repeat a key count as a throw) — it then has nothing the frame can show or save;
 * - its issues: none — the server checks every value again;
 * - discarding all of it, or one row: the state as it was.
 *
 * Reading the slice is not guarded: it already succeeded when the plug-in registered, or the plug-in was left out.
 * Saving is not guarded here either: saving everything treats an item whose call throws as a failed call. When the
 * item is sent passes through as the item says, `normal` when it says nothing. The item's
 * own step, which reads the item through its own handle, is contained by the shell's step boundary.
 */
import type { SavableItem } from '../application/draft-item-definition.ts';
import type { ItemTransport } from '../application/ports.ts';
import type { ItemCell, ItemIssue, ItemReviewRow } from '../domain/draft-item.ts';
import type { JsonObject } from '@hryvinskyi/admin-ui';
import type { FaultLog } from './faults.ts';

const NO_ROWS: readonly ItemReviewRow[] = Object.freeze([]);
const NO_ISSUES: readonly ItemIssue[] = Object.freeze([]);

/** @throws RangeError when two rows share a key: the review could not tell them, or their outcomes, apart */
function distinct(rows: readonly ItemReviewRow[]): readonly ItemReviewRow[] {
    const keys = new Set(rows.map((row) => row.key));
    if (keys.size !== rows.length) {
        throw new RangeError('Two review rows share a key');
    }
    return rows;
}

/** The item behind the guard; its id, its slice reader and its saving pass through. */
export function guardItem(item: SavableItem, faults: FaultLog): SavableItem {
    const ask = <T>(question: string, fallback: T, call: () => T): T =>
        faults.guarded(`draft item ${item.id} ${question}`, fallback, call);
    return Object.freeze({
        id: item.id,
        saveOrder: item.saveOrder ?? 'normal',
        read: (slice: JsonObject, path: string): ItemCell => item.read(slice, path),
        isPending: (cell: ItemCell): boolean => ask('pending check', false, () => item.isPending(cell)),
        reviewRows: (cell: ItemCell): readonly ItemReviewRow[] =>
            ask('review rows', NO_ROWS, () => distinct(item.reviewRows(cell))),
        discard: (cell: ItemCell): ItemCell => ask('discard', cell, () => item.discard(cell)),
        discardRow: (cell: ItemCell, row: string): ItemCell => ask('row discard', cell, () => item.discardRow(cell, row)),
        issues: (cell: ItemCell): readonly ItemIssue[] => ask('issues', NO_ISSUES, () => item.issues(cell)),
        send: (sent: ItemCell, transport: ItemTransport, signal: AbortSignal) =>
            item.send(sent, transport, signal),
    });
}
