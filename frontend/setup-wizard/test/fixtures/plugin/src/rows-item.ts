/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The plug-in's draft item: a switch per row, read from its slice `{rows: [{code, enabled}]}` and saved through its
 * own `save` endpoint, which answers every row it stores now. Its rows apply at the default scope, and it is saved
 * last: after the settings, once they are stored.
 */
import {
    bool,
    DEFAULT_SCOPE,
    defineDraftItem,
    failure,
    filledText,
    items,
    record,
    requireDraftItemId,
    requireStepId,
    success,
    type ItemIssue,
    type JsonObject,
    type RegisteredDraftItem,
    type Translator,
} from '@hryvinskyi/admin-setup-wizard';

export const IDENTITY_STEP = requireStepId('identity');

export interface RowsState {
    readonly stored: ReadonlyMap<string, boolean>;
    readonly edits: ReadonlyMap<string, boolean>;
}

export interface RowSwitch {
    readonly code: string;
    readonly enabled: boolean;
}

function readRows(value: unknown, path: string): ReadonlyMap<string, boolean> {
    return new Map(items(value, path, (row, rowPath): [string, boolean] => {
        const fields = record(row, rowPath);
        return [filledText(fields['code'], `${rowPath}.code`), bool(fields['enabled'], `${rowPath}.enabled`)];
    }));
}

const current = (state: RowsState): ReadonlyMap<string, boolean> => new Map([...state.stored, ...state.edits]);

/** The rows item, wording its review rows and its issues through the page's translator. */
export function createRowsItem(translator: Translator): RegisteredDraftItem<RowsState, RowSwitch> {
    return defineDraftItem<RowsState, RowSwitch, ReadonlyMap<string, boolean>>({
        id: requireDraftItemId('test_item'),
        saveOrder: 'last',
        read: (slice: JsonObject, path: string): RowsState => ({
            stored: readRows(slice['rows'], `${path}.rows`),
            edits: new Map(),
        }),
        edit: (state, edit) => {
            if (!state.stored.has(edit.code)) {
                return failure('unknown_row');
            }
            const edits = new Map(state.edits);
            if (state.stored.get(edit.code) === edit.enabled) {
                edits.delete(edit.code);
            } else {
                edits.set(edit.code, edit.enabled);
            }
            return success({ ...state, edits });
        },
        isPending: (state) => state.edits.size > 0,
        reviewRows: (state) => [...state.edits].map(([code, enabled]) => ({
            key: code,
            step: IDENTITY_STEP,
            label: code,
            current: translator.t(state.stored.get(code) === true ? 'frame.review.flag.yes' : 'frame.review.flag.no'),
            next: translator.t(enabled ? 'frame.review.flag.yes' : 'frame.review.flag.no'),
            scope: DEFAULT_SCOPE,
        })),
        discard: (state) => ({ ...state, edits: new Map() }),
        discardRow: (state, row) => ({ ...state, edits: new Map([...state.edits].filter(([code]) => code !== row)) }),
        issues: (state): readonly ItemIssue[] => ([...current(state).values()].some((enabled) => enabled)
            ? []
            : [{ step: IDENTITY_STEP, row: null, message: translator.t('test.rows.none') }]),
        save: async (state, transport, signal) => {
            const answer = await transport.post(
                'save',
                { rows: [...state.edits].map(([code, enabled]) => ({ code, enabled })) },
                signal,
            );
            return readRows(record(answer, '$')['rows'], '$.rows');
        },
        rebase: (latest, sent, stored) => ({
            state: {
                stored,
                edits: new Map([...latest.edits].filter(([code, enabled]) =>
                    sent.edits.get(code) !== enabled || stored.get(code) !== enabled)),
            },
            refused: new Map(),
        }),
    });
}
