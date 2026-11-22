/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { rowsItem } from '../test/fake-items.ts';
import { itemId, key, scope, snapshotOf, step } from '../test/fixtures/ids.ts';
import { multiScopeState } from '../test/fixtures/wire-state.ts';
import { createDraft, editItem, inheritValue, setValue, type Draft } from './draft.ts';
import { createDraftItem } from './draft-item.ts';
import { success, type Result } from './result.ts';
import { discardChange, itemRowId, reviewRows, settingRowId } from './review.ts';

const state = snapshotOf(multiScopeState);
const TEST_ITEM = rowsItem(itemId('test_item'));
const OTHER_ITEM = rowsItem(itemId('other_item'));

function ok<E>(result: Result<Draft, E>): Draft {
    if (!result.ok) {
        throw new assert.AssertionError({ message: `Refused: ${JSON.stringify(result.error)}` });
    }
    return result.value;
}

/** Settings at two scopes and both items pending, each edited in an order unlike the one the review shows. */
function edited(): Draft {
    let draft = createDraft(state, [TEST_ITEM, OTHER_ITEM]);
    draft = ok(editItem(draft, OTHER_ITEM, { code: 'gamma', enabled: true }));
    draft = ok(setValue(draft, scope('store:1'), key('sort_order'), 'name'));
    draft = ok(editItem(draft, TEST_ITEM, { code: 'beta', enabled: true }));
    draft = ok(inheritValue(draft, scope('website:2'), key('shop_name')));
    draft = ok(editItem(draft, TEST_ITEM, { code: 'alpha', enabled: false }));
    return ok(setValue(draft, scope('default'), key('notify_admin'), false));
}

describe('review rows', () => {
    it('list the setting changes first, then each item\'s rows in registration order', () => {
        const rows = reviewRows(edited());

        assert.deepEqual(rows.map((row) => row.id), [
            settingRowId(scope('default'), key('notify_admin')),
            settingRowId(scope('store:1'), key('sort_order')),
            settingRowId(scope('website:2'), key('shop_name')),
            itemRowId(itemId('test_item'), 'beta'),
            itemRowId(itemId('test_item'), 'alpha'),
            itemRowId(itemId('other_item'), 'gamma'),
        ]);
        assert.deepEqual(rows.map((row) => row.id), reviewRows(edited()).map((row) => row.id), 'the same draft lists the same order');
    });

    it('carry the setting change, or the item\'s own worded row', () => {
        const [first, , , item] = reviewRows(edited());
        assert.deepEqual(first, {
            kind: 'setting',
            id: 'setting default notify_admin',
            change: { scope: 'default', key: 'notify_admin', edit: { op: 'set', value: false } },
        });
        assert.deepEqual(item, {
            kind: 'item',
            id: 'item test_item beta',
            item: 'test_item',
            row: { key: 'beta', step: 'basics', label: 'beta', current: 'false', next: 'true' },
        });
    });

    it('are none when nothing is pending', () => {
        assert.deepEqual(reviewRows(createDraft(state, [TEST_ITEM, OTHER_ITEM])), []);
    });

    it('discard the one change a row names, a setting\'s or an item\'s', () => {
        const withoutSetting = discardChange(edited(), { kind: 'setting', scope: scope('website:2'), key: key('shop_name') });
        assert.equal(reviewRows(withoutSetting).some((row) => row.id === 'setting website:2 shop_name'), false);
        assert.equal(reviewRows(withoutSetting).length, 5);

        const withoutRow = discardChange(edited(), { kind: 'item', item: itemId('test_item'), row: 'alpha' });
        assert.equal(reviewRows(withoutRow).some((row) => row.id === 'item test_item alpha'), false);
        assert.equal(reviewRows(withoutRow).length, 5);
    });

    it('refuse an item that lists two rows under one key', () => {
        const twice = createDraftItem<boolean, boolean>({
            id: itemId('test_item'),
            read: () => true,
            edit: (_state, edit) => success(edit),
            isPending: () => true,
            reviewRows: () => [
                { key: 'same', step: step('basics'), label: 'one', current: '', next: '' },
                { key: 'same', step: step('basics'), label: 'two', current: '', next: '' },
            ],
            discard: (current) => current,
            discardRow: (current) => current,
        });
        assert.throws(() => reviewRows(createDraft(state, [twice])), RangeError);
    });
});
