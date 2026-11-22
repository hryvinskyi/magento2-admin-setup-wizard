/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseSaveResponse, parseState } from '../adapters/contract.ts';
import { ContractError } from '@hryvinskyi/admin-ui';
import { changes, hasPendingChanges, type SaveRequest } from '../domain/diff.ts';
import { createDraft, editItem, itemState, ownAt, pendingItems, setValue, type Draft } from '../domain/draft.ts';
import type { Result } from '../domain/result.ts';
import { itemRowId, settingRowId } from '../domain/review.ts';
import type { ScopeId } from '../domain/scope.ts';
import type { EditValue, SettingKey } from '../domain/setting.ts';
import { rowsItem, rowsServer, serveRows } from '../test/fake-items.ts';
import {
    deferred,
    recordingSession,
    recordingSettings,
    recordingTransports,
    settle,
    type CallRecord,
    type ItemCall,
} from '../test/fakes.ts';
import { itemId, key, scope, snapshotOf } from '../test/fixtures/ids.ts';
import { multiScopeState, withChanges } from '../test/fixtures/wire-state.ts';
import { RequestError } from '@hryvinskyi/admin-ui';
import type { SaveResponse } from './responses.ts';
import { allSaved, saveAll, settleSettings, type RowOutcome, type SaveOutcome } from './save-all.ts';

const TEST_ITEM = rowsItem(itemId('test_item'));
const OTHER_ITEM = rowsItem(itemId('other_item'));
const ITEMS = [TEST_ITEM, OTHER_ITEM];

function ok<E>(result: Result<Draft, E>): Draft {
    if (!result.ok) {
        throw new assert.AssertionError({ message: `Refused: ${JSON.stringify(result.error)}` });
    }
    return result.value;
}

const set = (draft: Draft, at: ScopeId, setting: SettingKey, value: EditValue): Draft => ok(setValue(draft, at, setting, value));

/** Two setting changes and both items pending; the second item was edited first. */
function pending(): Draft {
    let draft = createDraft(snapshotOf(multiScopeState), ITEMS);
    draft = ok(editItem(draft, OTHER_ITEM, { code: 'gamma', enabled: true }));
    draft = set(draft, scope('default'), key('shop_name'), 'Renamed shop');
    draft = ok(editItem(draft, TEST_ITEM, { code: 'beta', enabled: true }));
    return set(draft, scope('website:1'), key('reference_code'), 'ref-new1');
}

interface Server {
    readonly log: CallRecord[];
    readonly settings: ReturnType<typeof recordingSettings>;
    readonly items: ReturnType<typeof recordingTransports>;
    readonly session: ReturnType<typeof recordingSession>;
}

interface ServerScript {
    /** Answers a settings save instead of storing it. */
    readonly settings?: (request: SaveRequest) => Promise<SaveResponse>;
    /** Answers an item call instead of storing it; undefined lets the item's endpoint store it. */
    readonly item?: (call: ItemCall) => Promise<unknown> | undefined;
    readonly session?: () => Promise<void>;
}

/** A server that stores what it is sent (settings upper-case a reference code), unless the script says otherwise. */
function server(script: ServerScript = {}): Server {
    const log: CallRecord[] = [];
    let wire = multiScopeState;
    const rows = new Map([
        ['test_item', rowsServer(multiScopeState.items['test_item'] ?? {})],
        ['other_item', rowsServer(multiScopeState.items['other_item'] ?? {})],
    ]);
    const store = (request: SaveRequest): Promise<SaveResponse> => {
        const normalised = request.changes.map((change) =>
            (change.op === 'set' && change.key === 'reference_code' && typeof change.value === 'string'
                ? { ...change, value: change.value.toUpperCase() }
                : change));
        wire = withChanges(wire, normalised);
        const results = request.changes.map((change) => ({ scope: change.scope, key: change.key, status: 'saved' }));
        return Promise.resolve(parseSaveResponse({ results, state: wire }, request));
    };
    return {
        log,
        settings: recordingSettings(script.settings ?? store, log),
        items: recordingTransports((call) => {
            const scripted = script.item?.(call);
            if (scripted !== undefined) {
                return scripted;
            }
            const endpoint = rows.get(call.item);
            return endpoint === undefined ? Promise.reject(new RequestError('server')) : Promise.resolve(serveRows(endpoint, call.body));
        }, log),
        session: recordingSession(script.session, log),
    };
}

async function run(target: Server, draft: Draft, signal = new AbortController().signal): Promise<Extract<SaveOutcome, { kind: 'settled' }>> {
    const outcome = await saveAll({ settings: target.settings, items: target.items.transports, session: target.session })(draft, ITEMS, signal);
    assert.equal(outcome.kind, 'settled');
    if (outcome.kind !== 'settled') {
        throw new assert.AssertionError({ message: 'not settled' });
    }
    return outcome;
}

const callOrder = (log: readonly CallRecord[]): readonly string[] =>
    log.map((call) => (call.to === 'item' ? `item ${call.item}` : call.to));

const SHOP_ROW = settingRowId(scope('default'), key('shop_name'));
const REFERENCE_ROW = settingRowId(scope('website:1'), key('reference_code'));
const BETA_ROW = itemRowId(itemId('test_item'), 'beta');
const GAMMA_ROW = itemRowId(itemId('other_item'), 'gamma');
const SAVED: RowOutcome = { kind: 'saved' };

describe('saving everything', () => {
    it('saves the settings in one request, then each pending item in registration order, every row saved', async () => {
        const target = server();
        const outcome = await run(target, pending());

        assert.deepEqual(callOrder(target.log), ['settings', 'item test_item', 'item other_item']);
        assert.deepEqual(target.settings.calls, [{
            changes: [
                { scope: 'default', key: 'shop_name', op: 'set', value: 'Renamed shop' },
                { scope: 'website:1', key: 'reference_code', op: 'set', value: 'ref-new1' },
            ],
        }]);
        assert.deepEqual(target.items.calls.map((call) => [call.item, call.endpoint, call.body]), [
            ['test_item', 'save', { rows: [{ code: 'beta', enabled: true }] }],
            ['other_item', 'save', { rows: [{ code: 'gamma', enabled: true }] }],
        ]);
        assert.deepEqual(outcome.report, {
            rows: new Map([[SHOP_ROW, SAVED], [REFERENCE_ROW, SAVED], [BETA_ROW, SAVED], [GAMMA_ROW, SAVED]]),
            session: 'not_needed',
            scopes: new Map([[SHOP_ROW, scope('default')], [REFERENCE_ROW, scope('website:1')]]),
        });
        assert.equal(allSaved(outcome.report), true);
        assert.equal(outcome.aborted, false);
        assert.equal(hasPendingChanges(outcome.draft), false);
    });

    it('settles the draft on what the server holds, not on what was sent', async () => {
        const outcome = await run(server(), pending());

        assert.equal(ownAt(outcome.draft, scope('website:1'), key('reference_code')), 'REF-NEW1');
        assert.deepEqual([...(itemState(outcome.draft, TEST_ITEM)?.stored ?? [])], [['alpha', true], ['beta', true]]);
    });

    it('still saves the items when the settings request fails, and keeps the setting changes pending', async () => {
        const target = server({ settings: () => Promise.reject(new RequestError('server')) });
        const outcome = await run(target, pending());

        assert.deepEqual(callOrder(target.log), ['settings', 'item test_item', 'item other_item']);
        assert.deepEqual(outcome.report.rows, new Map<string, RowOutcome>([
            [SHOP_ROW, { kind: 'failed', failure: { kind: 'server', reason: null } }],
            [REFERENCE_ROW, { kind: 'failed', failure: { kind: 'server', reason: null } }],
            [BETA_ROW, SAVED],
            [GAMMA_ROW, SAVED],
        ]));
        assert.deepEqual(changes(outcome.draft).map((change) => change.key), ['shop_name', 'reference_code']);
        assert.deepEqual(pendingItems(outcome.draft), []);
    });

    it('still saves the second item when the first fails, and keeps the first one pending', async () => {
        const target = server({ item: (call) => (call.item === 'test_item' ? Promise.reject(new RequestError('timeout')) : undefined) });
        const outcome = await run(target, pending());

        assert.deepEqual(callOrder(target.log), ['settings', 'item test_item', 'item other_item']);
        assert.deepEqual(outcome.report.rows.get(BETA_ROW), { kind: 'failed', failure: { kind: 'timeout', reason: null } });
        assert.deepEqual(outcome.report.rows.get(GAMMA_ROW), SAVED);
        assert.equal(allSaved(outcome.report), false);
        assert.deepEqual(pendingItems(outcome.draft).map((entry) => entry.item.id), ['test_item']);
        assert.equal(changes(outcome.draft).length, 0);
    });

    it('sends only what is still pending when the person saves again', async () => {
        let failing = true;
        const target = server({
            item: (call) => (call.item === 'test_item' && failing ? Promise.reject(new RequestError('network')) : undefined),
        });
        const first = await run(target, pending());
        failing = false;
        const second = await run(target, first.draft);

        assert.deepEqual(callOrder(target.log), ['settings', 'item test_item', 'item other_item', 'item test_item']);
        assert.deepEqual(second.report.rows, new Map([[BETA_ROW, SAVED]]));
        assert.equal(hasPendingChanges(second.draft), false);
    });

    it('gives every row its own outcome when the servers store some changes and refuse others', async () => {
        const target = server({
            settings: (request) => Promise.resolve(parseSaveResponse({
                results: [
                    { scope: 'default', key: 'shop_name', status: 'saved' },
                    { scope: 'website:1', key: 'reference_code', status: 'failed', reason: 'refused', message: 'Unknown reference.' },
                ],
                state: withChanges(multiScopeState, [request.changes[0] ?? { scope: 'default', key: 'shop_name', op: 'inherit' }]),
            }, request)),
            item: (call) => (call.item === 'other_item'
                ? Promise.resolve({ rows: [{ code: 'gamma', enabled: false }], refused: [{ code: 'gamma', reason: 'in_use' }] })
                : undefined),
        });
        const outcome = await run(target, pending());

        assert.deepEqual(outcome.report.rows, new Map<string, RowOutcome>([
            [SHOP_ROW, SAVED],
            [REFERENCE_ROW, { kind: 'refused', reason: 'refused', message: 'Unknown reference.' }],
            [BETA_ROW, SAVED],
            [GAMMA_ROW, { kind: 'refused', reason: 'in_use', message: null }],
        ]));
        assert.deepEqual(changes(outcome.draft).map((change) => change.key), ['reference_code']);
        assert.deepEqual(pendingItems(outcome.draft).map((entry) => entry.item.id), ['other_item']);
    });

    it('reports a locked setting and a failing store per row', async () => {
        const target = server({
            settings: (request) => Promise.resolve(parseSaveResponse({
                results: [
                    { scope: 'default', key: 'shop_name', status: 'failed', reason: 'error' },
                    { scope: 'website:1', key: 'reference_code', status: 'failed', reason: 'locked' },
                ],
                state: multiScopeState,
            }, request)),
        });
        const outcome = await run(target, pending());

        assert.deepEqual(outcome.report.rows.get(SHOP_ROW), { kind: 'refused', reason: 'error', message: null });
        assert.deepEqual(outcome.report.rows.get(REFERENCE_ROW), { kind: 'refused', reason: 'locked', message: null });
    });

    it('renews an expired session once and carries on with the calls still to come, sending none twice', async () => {
        const target = server({ item: (call) => (call.item === 'test_item' ? Promise.reject(new RequestError('expired')) : undefined) });
        const outcome = await run(target, pending());

        assert.deepEqual(callOrder(target.log), ['settings', 'item test_item', 'session', 'item other_item']);
        assert.equal(target.session.refreshes, 1);
        assert.equal(outcome.report.session, 'renewed');
        assert.deepEqual(outcome.report.rows.get(BETA_ROW), { kind: 'failed', failure: { kind: 'expired', reason: null } });
        assert.deepEqual(outcome.report.rows.get(GAMMA_ROW), SAVED);
        assert.deepEqual(pendingItems(outcome.draft).map((entry) => entry.item.id), ['test_item'], 'nothing typed is lost');
    });

    it('asks for a fresh session once per save, however many calls find it expired', async () => {
        const target = server({
            settings: () => Promise.reject(new RequestError('expired')),
            item: () => Promise.reject(new RequestError('expired')),
        });
        const outcome = await run(target, pending());

        assert.deepEqual(callOrder(target.log), ['settings', 'session', 'item test_item', 'item other_item']);
        assert.equal(target.session.refreshes, 1);
        assert.equal(hasPendingChanges(outcome.draft), true);
        assert.equal(changes(outcome.draft).length, 2);
    });

    it('carries on when the session cannot be renewed yet, and says so', async () => {
        const target = server({
            settings: () => Promise.reject(new RequestError('expired')),
            session: () => Promise.reject(new RequestError('expired')),
        });
        const outcome = await run(target, pending());

        assert.equal(outcome.report.session, 'failed');
        assert.deepEqual(callOrder(target.log), ['settings', 'session', 'item test_item', 'item other_item']);
        assert.deepEqual(outcome.report.rows.get(BETA_ROW), SAVED);
    });

    it('reports an answer of the wrong shape as a server failure and keeps its cause for the log', async () => {
        const cause = new ContractError('$.rows', 'an array');
        const target = server({ item: (call) => (call.item === 'test_item' ? Promise.reject(cause) : undefined) });
        const outcome = await run(target, pending());

        assert.deepEqual(outcome.report.rows.get(BETA_ROW), { kind: 'failed', failure: { kind: 'server', reason: null } });
        assert.deepEqual(outcome.causes, [cause]);
    });

    it('stops at the caller\'s abort: no call after it, nothing reported for an unanswered one', async () => {
        const controller = new AbortController();
        const answer = deferred<SaveResponse>();
        const target = server({ settings: () => answer.promise });
        const saving = run(target, pending(), controller.signal);
        await settle();
        controller.abort();
        answer.reject(controller.signal.reason);
        const outcome = await saving;

        assert.equal(outcome.aborted, true);
        assert.equal(outcome.report.rows.size, 0);
        assert.deepEqual(callOrder(target.log), ['settings']);
        assert.equal(target.session.refreshes, 0);
        assert.deepEqual(outcome.causes, []);
    });

    it('sends nothing when nothing is pending', async () => {
        const target = server();
        const outcome = await saveAll({ settings: target.settings, items: target.items.transports, session: target.session })(
            createDraft(snapshotOf(multiScopeState), ITEMS),
            ITEMS,
            new AbortController().signal,
        );

        assert.deepEqual(outcome, { kind: 'unchanged' });
        assert.deepEqual(target.log, []);
    });

    it('sends only the items when no setting changed', async () => {
        const target = server();
        const draft = ok(editItem(createDraft(snapshotOf(multiScopeState), ITEMS), TEST_ITEM, { code: 'alpha', enabled: false }));
        const outcome = await run(target, draft);

        assert.deepEqual(callOrder(target.log), ['item test_item']);
        assert.deepEqual(outcome.report.rows, new Map([[itemRowId(itemId('test_item'), 'alpha'), SAVED]]));
    });
});

describe('settling the settings on a save answer', () => {
    const sent = pending();
    const answer = (request: SaveRequest): SaveResponse => parseSaveResponse({
        results: request.changes.map((change) => ({ scope: change.scope, key: change.key, status: 'saved' })),
        state: withChanges(multiScopeState, request.changes),
    }, request);
    const request: SaveRequest = {
        changes: [
            { scope: 'default', key: 'shop_name', op: 'set', value: 'Renamed shop' },
            { scope: 'website:1', key: 'reference_code', op: 'set', value: 'ref-new1' },
        ],
    };

    it('keeps an edit made after the request was taken, even of a saved setting', () => {
        const typedLater = set(sent, scope('default'), key('shop_name'), 'Typed later');
        const settled = settleSettings(typedLater, sent, answer(request));

        assert.equal(ownAt(settled, scope('default'), key('shop_name')), 'Typed later');
        assert.deepEqual(changes(settled).map((change) => change.key), ['shop_name']);
    });

    it('keeps a sent change the answer does not report as saved, and the items as they were', () => {
        const settled = settleSettings(sent, sent, { results: [], snapshot: parseState(multiScopeState) });

        assert.equal(changes(settled).length, 2);
        assert.equal(pendingItems(settled).length, 2);
    });
});

describe('an item that breaks while everything is saved', () => {
    type RowsItem = typeof TEST_ITEM;
    const boom = new Error('plug-in bug');
    const fail = (): never => {
        throw boom;
    };
    const SERVER_FAILED: RowOutcome = { kind: 'failed', failure: { kind: 'server', reason: null } };

    /** The test item with some of its functions replaced by broken ones, before the other item. */
    function broken(patch: Partial<RowsItem>): RowsItem {
        return { ...TEST_ITEM, ...patch };
    }

    function pendingWith(first: RowsItem): Draft {
        let draft = createDraft(snapshotOf(multiScopeState), [first, OTHER_ITEM]);
        draft = ok(editItem(draft, OTHER_ITEM, { code: 'gamma', enabled: true }));
        draft = set(draft, scope('default'), key('shop_name'), 'Renamed shop');
        return ok(editItem(draft, first, { code: 'beta', enabled: true }));
    }

    async function saveWith(first: RowsItem): Promise<{ readonly target: Server; readonly outcome: SaveOutcome }> {
        const target = server();
        const ports = { settings: target.settings, items: target.items.transports, session: target.session };
        const outcome = await saveAll(ports)(pendingWith(first), [first, OTHER_ITEM], new AbortController().signal);
        return { target, outcome };
    }

    /** The settings and the other item are saved, the broken item keeps its edit, the cause is kept for the log. */
    function assertContained(outcome: SaveOutcome): Extract<SaveOutcome, { kind: 'settled' }> {
        assert.equal(outcome.kind, 'settled');
        if (outcome.kind !== 'settled') {
            throw new assert.AssertionError({ message: 'not settled' });
        }
        assert.deepEqual(outcome.report.rows.get(SHOP_ROW), SAVED);
        assert.deepEqual(outcome.report.rows.get(GAMMA_ROW), SAVED);
        assert.deepEqual(outcome.causes, [boom]);
        const edits = [...(itemState(outcome.draft, TEST_ITEM)?.edits ?? [])];
        assert.deepEqual(edits, [['beta', true]], 'its state as it was');
        return outcome;
    }

    it('treats an item whose rows cannot be read as a failed call with no row, and sends the next', async () => {
        const { target, outcome } = await saveWith(broken({ reviewRows: fail }));

        assert.deepEqual(callOrder(target.log), ['settings', 'item other_item']);
        assert.equal(assertContained(outcome).report.rows.has(BETA_ROW), false, 'no row of its own could be known');
    });

    it('treats an item whose save throws at once as a failed call of the server kind, and sends the next', async () => {
        const { target, outcome } = await saveWith(broken({ send: fail }));

        assert.deepEqual(callOrder(target.log), ['settings', 'item other_item']);
        const settled = assertContained(outcome);
        assert.deepEqual(settled.report.rows.get(BETA_ROW), SERVER_FAILED);
    });

    it('treats an item whose settlement throws as a failed call, keeping its state as it was', async () => {
        const { target, outcome } = await saveWith(broken({
            send: async (sent, transport, signal) => {
                await TEST_ITEM.send(sent, transport, signal);
                return fail;
            },
        }));

        assert.deepEqual(callOrder(target.log), ['settings', 'item test_item', 'item other_item']);
        const settled = assertContained(outcome);
        assert.deepEqual(settled.report.rows.get(BETA_ROW), SERVER_FAILED);
    });

    it('sends nothing for an item that cannot say whether it is pending, and sends the rest', async () => {
        const { target, outcome } = await saveWith(broken({ isPending: fail }));

        assert.deepEqual(callOrder(target.log), ['settings', 'item other_item']);
        assert.equal(assertContained(outcome).report.rows.has(BETA_ROW), false);
    });

    it('sends nothing for an item that lists no row, however pending it says it is', async () => {
        const { target, outcome } = await saveWith(broken({ reviewRows: () => [] }));

        assert.deepEqual(callOrder(target.log), ['settings', 'item other_item']);
        assert.equal(outcome.kind === 'settled' && outcome.report.rows.has(BETA_ROW), false);
    });
});
