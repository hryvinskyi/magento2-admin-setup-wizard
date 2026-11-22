/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * A draft item as a step plug-in would write one, for tests: rows with a switch each, read from the slice
 * `{rows: [{code, enabled}]}`, edited one switch at a time, saved by posting the switched rows to the item's `save`
 * endpoint, whose answer is `{rows: [{code, enabled}], refused: [{code, reason, message?}]}` — every row it stores
 * now, and the rows it did not store.
 *
 * The item reports issues through `issuesOf` when a test gives one; left out, it reports none. `options` say when
 * saving everything sends it, and at which scope each row applies.
 *
 * `serveRows` is the matching fake endpoint: it stores what it is sent, refusing the codes it is told to refuse.
 */
import {
    bool,
    filledText,
    items,
    optional,
    record,
    text,
} from '@hryvinskyi/admin-ui';
import {
    defineDraftItem,
    type ItemRowRefusal,
    type RegisteredDraftItem,
    type SaveOrder,
} from '../application/draft-item-definition.ts';
import type { DraftItemId, ItemIssue, ItemReviewRow } from '../domain/draft-item.ts';
import type { JsonObject } from '@hryvinskyi/admin-ui';
import { failure, success } from '../domain/result.ts';
import type { ScopeId } from '../domain/scope.ts';
import { requireStepId } from '../domain/steps.ts';

export interface RowsState {
    readonly stored: ReadonlyMap<string, boolean>;
    readonly edits: ReadonlyMap<string, boolean>;
}

export interface RowSwitch {
    readonly code: string;
    readonly enabled: boolean;
}

export interface RowsAnswer {
    readonly rows: ReadonlyMap<string, boolean>;
    readonly refused: ReadonlyMap<string, ItemRowRefusal>;
}

const BASICS = requireStepId('basics');

function readRows(value: unknown, path: string): ReadonlyMap<string, boolean> {
    const rows = items(value, path, (row, rowPath): [string, boolean] => {
        const fields = record(row, rowPath);
        return [filledText(fields['code'], `${rowPath}.code`), bool(fields['enabled'], `${rowPath}.enabled`)];
    });
    return new Map(rows);
}

function readAnswer(value: unknown): RowsAnswer {
    const fields = record(value, '$');
    const refused = items(fields['refused'], '$.refused', (row, path): [string, ItemRowRefusal] => {
        const refusal = record(row, path);
        return [filledText(refusal['code'], `${path}.code`), {
            reason: filledText(refusal['reason'], `${path}.reason`),
            message: optional(refusal, 'message', path, text) ?? null,
        }];
    });
    return { rows: readRows(fields['rows'], '$.rows'), refused: new Map(refused) };
}

const withoutStored = (
    stored: ReadonlyMap<string, boolean>,
    edits: Iterable<[string, boolean]>,
): ReadonlyMap<string, boolean> =>
    new Map([...new Map(edits)].filter(([code, enabled]) => stored.has(code) && stored.get(code) !== enabled));

export interface RowsItemOptions {
    /** When saving everything sends the item; left out, the item does not say. */
    readonly saveOrder?: SaveOrder;
    /** The scope a row applies at; left out (or undefined for a code), the row names none. */
    readonly scopeOf?: (code: string) => ScopeId | undefined;
}

const rowOf = (state: RowsState, code: string, enabled: boolean, scope: ScopeId | undefined): ItemReviewRow => ({
    key: code,
    step: BASICS,
    label: code,
    current: String(state.stored.get(code)),
    next: String(enabled),
    ...(scope === undefined ? {} : { scope }),
});

/** A rows item registered under `id`. */
export function rowsItem(
    id: DraftItemId,
    issuesOf?: (state: RowsState) => readonly ItemIssue[],
    options: RowsItemOptions = {},
): RegisteredDraftItem<RowsState, RowSwitch> {
    const scopeOf = options.scopeOf ?? ((): undefined => undefined);
    return defineDraftItem<RowsState, RowSwitch, RowsAnswer>({
        id,
        ...(issuesOf === undefined ? {} : { issues: issuesOf }),
        ...(options.saveOrder === undefined ? {} : { saveOrder: options.saveOrder }),
        read: (slice: JsonObject, path: string): RowsState => ({
            stored: readRows(slice['rows'], `${path}.rows`),
            edits: new Map(),
        }),
        edit: (state, edit) => {
            if (!state.stored.has(edit.code)) {
                return failure('unknown_row');
            }
            const edits = withoutStored(state.stored, [...state.edits, [edit.code, edit.enabled]]);
            return success({ ...state, edits });
        },
        isPending: (state) => state.edits.size > 0,
        reviewRows: (state) => [...state.edits].map(([code, enabled]) => rowOf(state, code, enabled, scopeOf(code))),
        discard: (state) => ({ ...state, edits: new Map() }),
        discardRow: (state, row) => ({ ...state, edits: new Map([...state.edits].filter(([code]) => code !== row)) }),
        save: async (state, transport, signal) => readAnswer(await transport.post(
            'save',
            { rows: [...state.edits].map(([code, enabled]) => ({ code, enabled })) },
            signal,
        )),
        rebase: (current, sent, answer) => {
            const kept = [...current.edits].filter(([code, enabled]) =>
                answer.refused.has(code) || sent.edits.get(code) !== enabled);
            return { state: { stored: answer.rows, edits: withoutStored(answer.rows, kept) }, refused: answer.refused };
        },
    });
}

/** What a rows endpoint holds: the stored rows. */
export interface RowsServer {
    rows: Map<string, boolean>;
    /** Codes the endpoint refuses to store. */
    readonly refuse: Set<string>;
}

export function rowsServer(slice: JsonObject): RowsServer {
    return { rows: new Map(readRows(slice['rows'], '$.rows')), refuse: new Set() };
}

/** Answers one `save` the way a rows endpoint does, storing what it does not refuse. */
export function serveRows(server: RowsServer, body: unknown): unknown {
    const sent = readRows(record(body, '$')['rows'], '$.rows');
    const refused: { code: string; reason: string; message: string }[] = [];
    for (const [code, enabled] of sent) {
        if (server.refuse.has(code)) {
            refused.push({ code, reason: 'refused', message: `${code} cannot change` });
        } else {
            server.rows.set(code, enabled);
        }
    }
    return { rows: [...server.rows].map(([code, enabled]) => ({ code, enabled })), refused };
}
