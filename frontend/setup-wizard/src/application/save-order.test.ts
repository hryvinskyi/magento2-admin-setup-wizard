/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The order saving everything sends things in: the settings, the items saved in the `normal` order, then the items
 * saved `last` — and a `last` item only once everything before it was stored. Otherwise its rows stay pending with
 * the outcome `held`, and the next save sends it.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseSaveResponse } from '../adapters/contract.ts';
import { hasPendingChanges, type SaveRequest } from '../domain/diff.ts';
import { createDraft, editItem, itemState, setValue, type Draft } from '../domain/draft.ts';
import type { Result } from '../domain/result.ts';
import { itemRowId, settingRowId } from '../domain/review.ts';
import { rowsItem, rowsServer, serveRows, type RowsState, type RowSwitch } from '../test/fake-items.ts';
import {
    recordingSession,
    recordingSettings,
    recordingTransports,
    type CallRecord,
    type ItemCall,
} from '../test/fakes.ts';
import { itemId, key, scope, snapshotOf } from '../test/fixtures/ids.ts';
import { multiScopeState, withChanges } from '../test/fixtures/wire-state.ts';
import type { RegisteredDraftItem, SavableItem } from './draft-item-definition.ts';
import { RequestError } from '@hryvinskyi/admin-ui';
import type { SaveResponse } from './responses.ts';
import { saveAll, type RowOutcome, type SaveOutcome } from './save-all.ts';

type RowsItem = RegisteredDraftItem<RowsState, RowSwitch>;

/** Saved last, its rows at the second website; registered before the normal item, so order is not registration's. */
const LIVE: RowsItem = rowsItem(itemId('other_item'), undefined, {
    saveOrder: 'last',
    scopeOf: () => scope('website:2'),
});
const NORMAL: RowsItem = rowsItem(itemId('test_item'));
const ITEMS: readonly SavableItem[] = [LIVE, NORMAL];

const SHOP_ROW = settingRowId(scope('default'), key('shop_name'));
const BETA_ROW = itemRowId(itemId('test_item'), 'beta');
const GAMMA_ROW = itemRowId(itemId('other_item'), 'gamma');
const SAVED: RowOutcome = { kind: 'saved' };
const HELD: RowOutcome = { kind: 'held' };

function ok<E>(result: Result<Draft, E>): Draft {
    if (!result.ok) {
        throw new assert.AssertionError({ message: `Refused: ${JSON.stringify(result.error)}` });
    }
    return result.value;
}

interface Edits {
    readonly setting?: boolean;
    readonly normal?: boolean;
    readonly live?: boolean;
}

function draftWith(edits: Edits, items: readonly SavableItem[] = ITEMS): Draft {
    let draft = createDraft(snapshotOf(multiScopeState), items);
    if (edits.setting === true) {
        draft = ok(setValue(draft, scope('default'), key('shop_name'), 'Renamed shop'));
    }
    if (edits.normal === true) {
        draft = ok(editItem(draft, NORMAL, { code: 'beta', enabled: true }));
    }
    if (edits.live === true) {
        draft = ok(editItem(draft, LIVE, { code: 'gamma', enabled: true }));
    }
    return draft;
}

interface Script {
    readonly settings?: (request: SaveRequest) => Promise<SaveResponse>;
    readonly item?: (call: ItemCall) => Promise<unknown> | undefined;
}

/** Stores what it is sent, unless the script answers instead. */
function server(script: Script = {}) {
    const log: CallRecord[] = [];
    const rows = new Map([
        ['test_item', rowsServer(multiScopeState.items['test_item'] ?? {})],
        ['other_item', rowsServer(multiScopeState.items['other_item'] ?? {})],
    ]);
    const store = (request: SaveRequest): Promise<SaveResponse> => {
        const results = request.changes.map((change) => ({ scope: change.scope, key: change.key, status: 'saved' }));
        return Promise.resolve(parseSaveResponse({ results, state: withChanges(multiScopeState, request.changes) }, request));
    };
    const items = recordingTransports((call) => {
        const scripted = script.item?.(call);
        if (scripted !== undefined) {
            return scripted;
        }
        const endpoint = rows.get(call.item);
        return endpoint === undefined
            ? Promise.reject(new RequestError('server'))
            : Promise.resolve(serveRows(endpoint, call.body));
    }, log);
    return {
        log,
        rows,
        ports: {
            settings: recordingSettings(script.settings ?? store, log),
            items: items.transports,
            session: recordingSession(undefined, log),
        },
    };
}

type Settled = Extract<SaveOutcome, { kind: 'settled' }>;

async function run(
    target: ReturnType<typeof server>,
    draft: Draft,
    items: readonly SavableItem[] = ITEMS,
): Promise<Settled> {
    const outcome = await saveAll(target.ports)(draft, items, new AbortController().signal);
    if (outcome.kind !== 'settled') {
        throw new assert.AssertionError({ message: 'not settled' });
    }
    return outcome;
}

const callOrder = (log: readonly CallRecord[]): readonly string[] =>
    log.map((call) => (call.to === 'item' ? `item ${call.item}` : call.to));

const liveEdits = (draft: Draft): readonly [string, boolean][] => [...(itemState(draft, LIVE)?.edits ?? [])];

describe('saving everything in its order', () => {
    it('sends the settings, then the items saved normally, then the item saved last', async () => {
        const target = server();
        const outcome = await run(target, draftWith({ setting: true, normal: true, live: true }));

        assert.deepEqual(callOrder(target.log), ['settings', 'item test_item', 'item other_item']);
        assert.deepEqual(outcome.report.rows, new Map([[SHOP_ROW, SAVED], [BETA_ROW, SAVED], [GAMMA_ROW, SAVED]]));
        assert.equal(hasPendingChanges(outcome.draft), false);
    });

    it('holds the item saved last when the settings request fails, keeping its change pending', async () => {
        const target = server({ settings: () => Promise.reject(new RequestError('network')) });
        const outcome = await run(target, draftWith({ setting: true, normal: true, live: true }));

        assert.deepEqual(callOrder(target.log), ['settings', 'item test_item'], 'the last item is not sent');
        assert.deepEqual(outcome.report.rows.get(GAMMA_ROW), HELD);
        assert.deepEqual(outcome.report.rows.get(BETA_ROW), SAVED, 'a normal item is still sent');
        assert.deepEqual(liveEdits(outcome.draft), [['gamma', true]], 'its change stays pending');
    });

    it('holds the item saved last when an item before it fails', async () => {
        const target = server({
            item: (call) => (call.item === itemId('test_item') ? Promise.reject(new RequestError('server')) : undefined),
        });
        const outcome = await run(target, draftWith({ normal: true, live: true }));

        assert.deepEqual(callOrder(target.log), ['item test_item']);
        assert.deepEqual(outcome.report.rows.get(GAMMA_ROW), HELD);
        assert.deepEqual(liveEdits(outcome.draft), [['gamma', true]]);
    });

    it('holds the item saved last when the settings request stored only part of what it carried', async () => {
        const target = server({
            settings: (request) => Promise.resolve(parseSaveResponse({
                results: request.changes.map((change) => ({
                    scope: change.scope,
                    key: change.key,
                    status: 'failed',
                    reason: 'locked',
                })),
                state: multiScopeState,
            }, request)),
        });
        const outcome = await run(target, draftWith({ setting: true, live: true }));

        assert.deepEqual(callOrder(target.log), ['settings']);
        assert.deepEqual(outcome.report.rows.get(GAMMA_ROW), HELD);
    });

    it('sends the held item with the next save, once the rest is stored', async () => {
        let failing = true;
        const store = server();
        const target = server({
            settings: (request) => (failing
                ? Promise.reject(new RequestError('timeout'))
                : store.ports.settings.save(request, new AbortController().signal)),
        });
        const first = await run(target, draftWith({ setting: true, live: true }));
        assert.deepEqual(first.report.rows.get(GAMMA_ROW), HELD);

        failing = false;
        const second = await run(target, first.draft);

        assert.deepEqual(callOrder(target.log), ['settings', 'settings', 'item other_item']);
        assert.deepEqual(second.report.rows, new Map([[SHOP_ROW, SAVED], [GAMMA_ROW, SAVED]]));
        assert.equal(hasPendingChanges(second.draft), false);
    });

    it('skips an item saved last that has nothing pending, and holds nothing for it', async () => {
        const target = server({ settings: () => Promise.reject(new RequestError('network')) });
        const outcome = await run(target, draftWith({ setting: true }));

        assert.deepEqual(callOrder(target.log), ['settings']);
        assert.equal(outcome.report.rows.has(GAMMA_ROW), false);
    });

    it('holds a second item saved last when the first one saved last fails', async () => {
        const second = rowsItem(itemId('test_item'), undefined, { saveOrder: 'last' });
        const items = [LIVE, second];
        let draft = draftWith({ live: true }, items);
        draft = ok(editItem(draft, second, { code: 'beta', enabled: true }));
        const target = server({
            item: (call) => (call.item === itemId('other_item') ? Promise.reject(new RequestError('server')) : undefined),
        });
        const outcome = await run(target, draft, items);

        assert.deepEqual(callOrder(target.log), ['item other_item']);
        assert.equal(outcome.report.rows.get(GAMMA_ROW)?.kind, 'failed');
        assert.deepEqual(outcome.report.rows.get(BETA_ROW), HELD);
    });

    it('settles when the item saved last throws as it is sent: its rows failed, its change kept', async () => {
        const broken: SavableItem = {
            ...LIVE,
            send: () => {
                throw new Error('a bug in the item');
            },
        };
        const items = [broken, NORMAL];
        const outcome = await run(server(), draftWith({ normal: true, live: true }, items), items);

        assert.equal(outcome.report.rows.get(GAMMA_ROW)?.kind, 'failed');
        assert.deepEqual(liveEdits(outcome.draft), [['gamma', true]]);
        assert.equal(outcome.causes.length, 1);
    });

    it('reports the scope of every row that names one, held rows included', async () => {
        const target = server({ settings: () => Promise.reject(new RequestError('network')) });
        const outcome = await run(target, draftWith({ setting: true, normal: true, live: true }));

        assert.deepEqual(outcome.report.scopes, new Map([[SHOP_ROW, scope('default')], [GAMMA_ROW, scope('website:2')]]));
    });
});
