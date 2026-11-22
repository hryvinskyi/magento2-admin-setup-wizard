/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import { type Draft } from '../domain/draft.ts';
import type { SavableItem } from './draft-item-definition.ts';
import type { ScopeId } from '../domain/scope.ts';
import type { ItemTransports, SessionRenewal, SettingsGateway } from './ports.ts';
import { type RequestFailure } from '@hryvinskyi/admin-ui';
import type { SaveResponse } from './responses.ts';
/** What happened to one review row's change. */
export type RowOutcome =
/** Stored. */
{
    readonly kind: 'saved';
}
/** The server answered and did not store this change; it stays pending. */
 | {
    readonly kind: 'refused';
    readonly reason: string;
    readonly message: string | null;
}
/** The call carrying it failed as a whole; it stays pending. */
 | {
    readonly kind: 'failed';
    readonly failure: RequestFailure;
}
/** Not sent, because a change that had to be stored before it was not; it stays pending. */
 | {
    readonly kind: 'held';
};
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
{
    readonly kind: 'unchanged';
}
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
/**
 * The draft after a settings save answered: the current draft's settings moved onto the answer's snapshot, keeping
 * every setting edit the answer did not report as saved, and every edit made after `sent` was taken (an edit
 * replaced since then is a new edit, even with the same value). The items keep their states.
 */
export declare function settleSettings(current: Draft, sent: Draft, response: SaveResponse): Draft;
/** Sends every pending change of the draft. Never rejects; never repeats a call. */
export declare const saveAll: (ports: SaveAllPorts) => (draft: Draft, items: readonly SavableItem[], signal: AbortSignal) => Promise<SaveOutcome>;
/** Whether every row of a report was saved. */
export declare function allSaved(report: SaveReport): boolean;
