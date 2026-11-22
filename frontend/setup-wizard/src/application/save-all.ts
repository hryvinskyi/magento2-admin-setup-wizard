/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * Saving every pending change: the settings first, in one request to the wizard's endpoint; then each item with a
 * pending change saved in the `normal` order, one after another in registration order, each through its own
 * endpoint; then each pending item saved `last`, in registration order.
 *
 * An item saved `last` makes the rest live, so it is sent only when the settings request and every item sent before
 * it stored everything they carried. Otherwise it is not sent: its rows keep their pending change with the outcome
 * `held`, and a later save sends it once the rest is stored.
 *
 * The calls cannot be one transaction, so every row of the review gets its own outcome, and no call's failure stops
 * the next call of the `normal` order: a failed settings request leaves every setting change pending and those items
 * are still sent; a failed item leaves its own changes pending and the next item is still sent (only an item saved
 * `last` waits, as above). After each answer the draft moves onto what
 * the server says it holds — the settings onto the answer's snapshot (the store normalises what it saves, and the
 * page must show what it holds, never what was sent), an item through its own rebase — keeping every change that
 * was not saved. Saving again therefore sends only what is still pending.
 *
 * A plug-in's fault is never the page's: an item that cannot say whether it is pending, cannot list its rows, or whose
 * save or settlement throws is treated as that item's call having failed — its rows known before the call (none when
 * they could not be read) report a failed call of the `server` kind, its state stays as it was, the thrown value goes
 * to the causes for the log, and the next item is still sent. An item that lists no row has shown the person nothing
 * to save, so nothing is sent for it. The returned promise always resolves.
 *
 * Nothing is sent twice. When a call finds the admin session expired, the session endpoint is asked once for a
 * fresh form key and addresses, and the calls still to come use them; the call that found it expired is not
 * repeated, its changes stay pending, and the person saves again. A call's outcome may be unknown (a timed-out save
 * may have reached the store), which is harmless: each setting change is a set or an inherit and each item's
 * endpoint keys what it stores, so the person's next save leaves the same result.
 */
import { changes, toSaveRequest } from '../domain/diff.ts';
import { rebase, withItemCell, type Draft, type EditRef } from '../domain/draft.ts';
import { itemRowId, settingRowId } from '../domain/review.ts';
import type { ItemReviewRow } from '../domain/draft-item.ts';
import type { ItemRowRefusal, SavableItem, SaveOrder } from './draft-item-definition.ts';
import type { ScopeId } from '../domain/scope.ts';
import type { ItemTransports, SessionRenewal, SettingsGateway } from './ports.ts';
import { failureOf, type RequestFailure } from '@hryvinskyi/admin-ui';
import type { SaveResponse, SaveResult } from './responses.ts';

/** What happened to one review row's change. */
export type RowOutcome =
    /** Stored. */
    | { readonly kind: 'saved' }
    /** The server answered and did not store this change; it stays pending. */
    | { readonly kind: 'refused'; readonly reason: string; readonly message: string | null }
    /** The call carrying it failed as a whole; it stays pending. */
    | { readonly kind: 'failed'; readonly failure: RequestFailure }
    /** Not sent, because a change that had to be stored before it was not; it stays pending. */
    | { readonly kind: 'held' };

/** Whether the session had to be renewed during the save, and whether that worked. */
export type SessionRenewalOutcome = 'not_needed' | 'renewed' | 'failed';

export interface SaveReport {
    /** Review row id → its outcome, for every row whose call was made, and every row held back. */
    readonly rows: ReadonlyMap<string, RowOutcome>;
    readonly session: SessionRenewalOutcome;
    /**
     * Review row id → the scope its change applies at, for every row of `rows` that has one: each setting change, and
     * each item row that names a scope. Always given by the frame's save.
     */
    readonly scopes?: ReadonlyMap<string, ScopeId>;
}

export type SaveOutcome =
    /** Nothing was pending, so nothing was sent. */
    | { readonly kind: 'unchanged' }
    /**
     * The calls were made (all of them, or up to the caller's abort). `draft` is the sent draft settled on every
     * answer; `causes` are the thrown values behind failed calls, for the log only.
     */
    | {
        readonly kind: 'settled';
        readonly draft: Draft;
        readonly report: SaveReport;
        readonly aborted: boolean;
        readonly causes: readonly unknown[];
    };

export interface SaveAllPorts {
    readonly settings: SettingsGateway;
    readonly items: ItemTransports;
    readonly session: SessionRenewal;
}

const SAVED: RowOutcome = Object.freeze({ kind: 'saved' });
const HELD: RowOutcome = Object.freeze({ kind: 'held' });

const refKey = (ref: EditRef): string => settingRowId(ref.scope, ref.key);

/** The row outcome a settings result stands for. */
function resultOutcome(result: SaveResult): RowOutcome {
    if (result.status === 'saved') {
        return SAVED;
    }
    return { kind: 'refused', reason: result.reason, message: 'message' in result ? result.message : null };
}

function itemRowOutcome(refusal: ItemRowRefusal | undefined): RowOutcome {
    return refusal === undefined ? SAVED : { kind: 'refused', reason: refusal.reason, message: refusal.message };
}

const editAt = (draft: Draft, ref: EditRef): unknown => draft.settingEdits.get(ref.key)?.get(ref.scope);

/**
 * The draft after a settings save answered: the current draft's settings moved onto the answer's snapshot, keeping
 * every setting edit the answer did not report as saved, and every edit made after `sent` was taken (an edit
 * replaced since then is a new edit, even with the same value). The items keep their states.
 */
export function settleSettings(current: Draft, sent: Draft, response: SaveResponse): Draft {
    const saved = new Set(response.results.filter((result) => result.status === 'saved').map(refKey));
    return rebase(
        current,
        response.snapshot,
        (ref) => !saved.has(refKey(ref)) || editAt(current, ref) !== editAt(sent, ref),
    );
}

/** When saving everything sends an item; an item that does not say is sent in the `normal` order. */
const orderOf = (item: SavableItem): SaveOrder => item.saveOrder ?? 'normal';

/** Records the scope of each of the item's rows that names one. */
function scopesOf(item: SavableItem, listed: readonly ItemReviewRow[], scopes: Map<string, ScopeId>): void {
    listed.forEach((row) => {
        if (row.scope !== undefined) {
            scopes.set(itemRowId(item.id, row.key), row.scope);
        }
    });
}

/** The items of the draft that say they are pending; an item whose check throws is left out, its cause kept. */
function pendingOf(draft: Draft, items: readonly SavableItem[], causes: unknown[]): readonly SavableItem[] {
    return items.filter((item) => {
        const entry = draft.items.get(item.id);
        if (entry === undefined) {
            return false;
        }
        try {
            return item.isPending(entry.cell);
        } catch (error) {
            causes.push(error);
            return false;
        }
    });
}

/** Sends every pending change of the draft. Never rejects; never repeats a call. */
export const saveAll = (ports: SaveAllPorts) =>
    async (draft: Draft, items: readonly SavableItem[], signal: AbortSignal): Promise<SaveOutcome> => {
        const causes: unknown[] = [];
        const settingChanges = changes(draft);
        const queue = pendingOf(draft, items, causes);
        if (settingChanges.length === 0 && queue.length === 0 && causes.length === 0) {
            return { kind: 'unchanged' };
        }

        let current = draft;
        let session: SessionRenewalOutcome = 'not_needed';
        const rows = new Map<string, RowOutcome>();
        const scopes = new Map<string, ScopeId>();
        /** Whether every call so far stored everything it carried. */
        const storedSoFar = (): boolean => [...rows.values()].every((outcome) => outcome.kind === 'saved');

        const renew = async (): Promise<SessionRenewalOutcome> => {
            try {
                await ports.session.refresh(signal);
                return 'renewed';
            } catch (error) {
                if (!signal.aborted) {
                    causes.push(error);
                }
                return 'failed';
            }
        };

        /** Marks the call's rows failed; an expired session is renewed once for the calls still to come. */
        const callFailed = async (error: unknown, rowIds: readonly string[]): Promise<void> => {
            const failure = failureOf(error);
            causes.push(error);
            rowIds.forEach((id) => rows.set(id, { kind: 'failed', failure }));
            if (failure.kind === 'expired' && session === 'not_needed') {
                session = await renew();
            }
        };

        settingChanges.forEach((change) => scopes.set(refKey(change), change.scope));
        if (settingChanges.length > 0) {
            const request = toSaveRequest(settingChanges);
            try {
                const response = await ports.settings.save(request, signal);
                current = settleSettings(current, draft, response);
                response.results.forEach((result) => rows.set(refKey(result), resultOutcome(result)));
            } catch (error) {
                if (!signal.aborted) {
                    await callFailed(error, settingChanges.map(refKey));
                }
            }
        }

        /** Sends one item and settles the draft on its answer; a call that throws marks the item's rows failed. */
        const send = async (item: SavableItem): Promise<void> => {
            const entry = current.items.get(item.id);
            if (entry === undefined) {
                return;
            }
            let rowKeys: readonly string[] = [];
            try {
                const listed = item.reviewRows(entry.cell);
                rowKeys = listed.map((row) => row.key);
                if (rowKeys.length === 0) {
                    return;
                }
                scopesOf(item, listed, scopes);
                const settle = await item.send(entry.cell, ports.items(item.id), signal);
                const settled = settle(current.items.get(item.id)?.cell ?? entry.cell);
                current = withItemCell(current, settled.cell);
                rowKeys.forEach((key) => rows.set(itemRowId(item.id, key), itemRowOutcome(settled.refused.get(key))));
            } catch (error) {
                if (!signal.aborted) {
                    await callFailed(error, rowKeys.map((key) => itemRowId(item.id, key)));
                }
            }
        };

        /** Keeps an item's rows pending, each with the outcome `held`; an item that cannot list them holds none. */
        const hold = (item: SavableItem): void => {
            const entry = current.items.get(item.id);
            if (entry === undefined) {
                return;
            }
            try {
                const listed = item.reviewRows(entry.cell);
                scopesOf(item, listed, scopes);
                listed.forEach((row) => rows.set(itemRowId(item.id, row.key), HELD));
            } catch (error) {
                causes.push(error);
            }
        };

        for (const item of queue.filter((candidate) => orderOf(candidate) === 'normal')) {
            if (signal.aborted) {
                break;
            }
            await send(item);
        }
        for (const item of queue.filter((candidate) => orderOf(candidate) === 'last')) {
            if (signal.aborted) {
                break;
            }
            if (storedSoFar()) {
                await send(item);
            } else {
                hold(item);
            }
        }

        return { kind: 'settled', draft: current, report: { rows, session, scopes }, aborted: signal.aborted, causes };
    };

/** Whether every row of a report was saved. */
export function allSaved(report: SaveReport): boolean {
    return [...report.rows.values()].every((outcome) => outcome.kind === 'saved');
}
