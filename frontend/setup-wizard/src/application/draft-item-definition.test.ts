/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ForeignItemCellError } from '../domain/draft-item.ts';
import { rowsItem, type RowsState } from '../test/fake-items.ts';
import { recordingTransports } from '../test/fakes.ts';
import { itemId, scope, step } from '../test/fixtures/ids.ts';

const TEST_ITEM = rowsItem(itemId('test_item'));
const signal = new AbortController().signal;
const rowsState = (stored: readonly [string, boolean][], edits: readonly [string, boolean][]): RowsState =>
    ({ stored: new Map(stored), edits: new Map(edits) });

describe('a defined draft item', () => {
    it('sends the sealed state through its own transport once, and settles a later cell on the answer', async () => {
        const { calls, transports } = recordingTransports(() => Promise.resolve({
            rows: [{ code: 'alpha', enabled: false }, { code: 'beta', enabled: true }],
            refused: [{ code: 'alpha', reason: 'in_use', message: 'Alpha is in use.' }],
        }));
        const sent = TEST_ITEM.cellOf(rowsState([['alpha', true], ['beta', false]], [['alpha', false], ['beta', true]]));
        const settleOn = await TEST_ITEM.send(sent, transports(TEST_ITEM.id), signal);

        assert.deepEqual(calls, [{ item: 'test_item', endpoint: 'save', body: { rows: [{ code: 'alpha', enabled: false }, { code: 'beta', enabled: true }] } }]);

        const current = TEST_ITEM.cellOf(rowsState([['alpha', true], ['beta', false]], [['alpha', false], ['beta', true]]));
        const settlement = settleOn(current);
        assert.deepEqual([...TEST_ITEM.stateOf(settlement.cell).edits], [], 'the refused row is already stored as asked');
        assert.deepEqual([...settlement.refused], [['alpha', { reason: 'in_use', message: 'Alpha is in use.' }]]);
    });

    it('keeps a refused change pending, and a change made after the cell was sent', async () => {
        const { transports } = recordingTransports(() => Promise.resolve({
            rows: [{ code: 'alpha', enabled: true }, { code: 'beta', enabled: true }],
            refused: [{ code: 'alpha', reason: 'in_use' }],
        }));
        const sent = TEST_ITEM.cellOf(rowsState([['alpha', true], ['beta', false]], [['alpha', false], ['beta', true]]));
        const settleOn = await TEST_ITEM.send(sent, transports(TEST_ITEM.id), signal);
        const typedLater = TEST_ITEM.cellOf(rowsState([['alpha', true], ['beta', false]], [['alpha', false], ['beta', false]]));

        const state = TEST_ITEM.stateOf(settleOn(typedLater).cell);
        assert.deepEqual([...state.stored], [['alpha', true], ['beta', true]]);
        assert.deepEqual([...state.edits], [['alpha', false], ['beta', false]]);
    });

    it('rejects with what the transport or the answer\'s parser threw', async () => {
        const failing = recordingTransports(() => Promise.reject(new TypeError('Failed to fetch')));
        const sent = TEST_ITEM.cellOf(rowsState([['alpha', true]], [['alpha', false]]));
        await assert.rejects(TEST_ITEM.send(sent, failing.transports(TEST_ITEM.id), signal), TypeError);

        const malformed = recordingTransports(() => Promise.resolve({ rows: 'none' }));
        await assert.rejects(TEST_ITEM.send(sent, malformed.transports(TEST_ITEM.id), signal), (error: unknown) =>
            error instanceof Error && error.name === 'ContractError');
    });

    it('refuses to send a cell another item sealed', async () => {
        const other = rowsItem(itemId('other_item'));
        const { calls, transports } = recordingTransports(() => Promise.resolve({}));
        await assert.rejects(TEST_ITEM.send(other.cellOf(rowsState([], [])), transports(TEST_ITEM.id), signal), ForeignItemCellError);
        assert.equal(calls.length, 0);
    });

    it('reports the issues its definition words, and none when it defines no check', () => {
        const issue = { step: step('basics'), row: 'alpha', message: 'alpha.issue' };
        const checked = rowsItem(itemId('test_item'), (state) => (state.edits.size > 0 ? [issue] : []));
        const cell = (edits: readonly [string, boolean][]) => checked.cellOf(rowsState([['alpha', true]], edits));

        assert.deepEqual(checked.issues(cell([])), []);
        assert.deepEqual(checked.issues(cell([['alpha', false]])), [issue]);
        assert.deepEqual(TEST_ITEM.issues(TEST_ITEM.cellOf(rowsState([['alpha', true]], [['alpha', false]]))), []);
    });

    it('refuses to check a cell another item sealed', () => {
        const other = rowsItem(itemId('other_item'));
        assert.throws(() => TEST_ITEM.issues(other.cellOf(rowsState([], []))), ForeignItemCellError);
    });

    it('is saved in the normal order unless its definition says last', () => {
        assert.equal(TEST_ITEM.saveOrder, 'normal');
        assert.equal(rowsItem(itemId('other_item'), undefined, { saveOrder: 'last' }).saveOrder, 'last');
    });

    it('lists its rows with the scope its definition names, and without one when it names none', () => {
        const scoped = rowsItem(itemId('test_item'), undefined, { scopeOf: (code) => (code === 'alpha' ? scope('store:1') : undefined) });
        const cell = scoped.cellOf(rowsState([['alpha', true], ['beta', false]], [['alpha', false], ['beta', true]]));

        assert.deepEqual(scoped.reviewRows(cell).map((row) => [row.key, row.scope]), [['alpha', 'store:1'], ['beta', undefined]]);
    });
});
