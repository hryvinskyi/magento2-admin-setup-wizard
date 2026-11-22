/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDraft, editItem, pendingItems, reset, type Draft, type DraftItemEntry } from '../domain/draft.ts';
import { reviewRows } from '../domain/review.ts';
import { rowsItem } from '../test/fake-items.ts';
import { recordingLogger } from '../test/fakes.ts';
import { itemId, snapshotOf, step } from '../test/fixtures/ids.ts';
import { multiScopeState } from '../test/fixtures/wire-state.ts';
import { createFaultLog } from './faults.ts';
import { createDraftItemRegistry } from './items.ts';

const HEALTHY = rowsItem(itemId('test_item'), (state) => (state.edits.size === 0
    ? []
    : [{ step: step('basics'), row: null, message: 'rows.issue' }]));

const fail = (): never => {
    throw new Error('plug-in bug');
};

/** The other item with every question the frame asks about its state broken. */
const BROKEN = {
    ...rowsItem(itemId('other_item')),
    isPending: fail,
    reviewRows: fail,
    issues: fail,
    discard: fail,
    discardRow: fail,
};

/** A draft over the registry's guarded items, the healthy one edited. */
function guardedDraft() {
    const logger = recordingLogger();
    const registry = createDraftItemRegistry(createFaultLog(logger));
    registry.register(HEALTHY);
    registry.register(BROKEN);
    let draft: Draft = createDraft(snapshotOf(multiScopeState), registry.list());
    const edited = editItem(draft, HEALTHY, { code: 'beta', enabled: true });
    assert.ok(edited.ok);
    draft = edited.value;
    const entry = (id: string): DraftItemEntry => {
        const found = draft.items.get(itemId(id));
        assert.ok(found);
        return found;
    };
    return { logger, draft, entry };
}

describe('a draft item behind its guard', () => {
    it('answers for a healthy item exactly as the item does', () => {
        const { draft, entry, logger } = guardedDraft();

        assert.deepEqual(pendingItems(draft).map((pending) => pending.item.id), ['test_item']);
        assert.deepEqual(reviewRows(draft).map((row) => row.id), ['item test_item beta']);
        const healthy = entry('test_item');
        assert.deepEqual(healthy.item.issues(healthy.cell), [{ step: 'basics', row: null, message: 'rows.issue' }]);
        const blamed = logger.errors.filter((error) => error.message.includes('test_item'));
        assert.deepEqual(blamed, [], 'only the broken item is ever logged');
    });

    it('answers the safe value for a broken item, and logs each question once', () => {
        const { draft, entry, logger } = guardedDraft();
        const broken = entry('other_item');

        for (let round = 0; round < 2; round++) {
            assert.equal(broken.item.isPending(broken.cell), false, 'an item that cannot say is not pending');
            assert.deepEqual(broken.item.reviewRows(broken.cell), [], 'no rows to show or save');
            assert.deepEqual(broken.item.issues(broken.cell), []);
            assert.equal(broken.item.discard(broken.cell), broken.cell, 'the state as it was');
            assert.equal(broken.item.discardRow(broken.cell, 'gamma'), broken.cell);
        }
        assert.deepEqual(reviewRows(reset(draft)), [], 'discarding everything still discards the healthy item');

        assert.deepEqual(logger.errors.map((error) => error.message), [
            'The wizard draft item other_item pending check failed',
            'The wizard draft item other_item review rows failed',
            'The wizard draft item other_item issues failed',
            'The wizard draft item other_item discard failed',
            'The wizard draft item other_item row discard failed',
        ]);
    });

    it('lists no rows for an item whose rows repeat a key, and says why', () => {
        const logger = recordingLogger();
        const registry = createDraftItemRegistry(createFaultLog(logger));
        registry.register({
            ...HEALTHY,
            reviewRows: () => [
                { key: 'same', step: step('basics'), label: 'one', current: 'a', next: 'b' },
                { key: 'same', step: step('basics'), label: 'two', current: 'a', next: 'b' },
            ],
        });
        const [guarded] = registry.list();
        assert.ok(guarded);
        const cell = guarded.read(multiScopeState.items['test_item'] ?? {}, '$');

        assert.deepEqual(guarded.reviewRows(cell), []);
        assert.equal(logger.errors[0]?.message, 'The wizard draft item test_item review rows failed');
    });

    it('keeps when the item is saved, and the normal order for an item that does not say', () => {
        const registry = createDraftItemRegistry(createFaultLog(recordingLogger()));
        registry.register(rowsItem(itemId('test_item'), undefined, { saveOrder: 'last' }));
        const { saveOrder: _ignored, ...silent } = rowsItem(itemId('other_item'));
        registry.register(silent);

        assert.deepEqual(registry.list().map((item) => [item.id, item.saveOrder]), [
            ['test_item', 'last'],
            ['other_item', 'normal'],
        ]);
    });
});
