/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ContractError } from '@hryvinskyi/admin-ui';
import { rowsItem, type RowsState } from '../test/fake-items.ts';
import { itemId, key, scope, snapshotOf } from '../test/fixtures/ids.ts';
import { LOCK_MESSAGE, multiScopeState, withField, withSetting } from '../test/fixtures/wire-state.ts';
import { parseState } from '../adapters/contract.ts';
import {
    createDraft,
    discardItemRow,
    editItem,
    effectiveAt,
    inheritValue,
    itemState,
    lockAt,
    ownAt,
    pendingItems,
    rebase,
    reset,
    resetAt,
    setValue,
    withItemCell,
    type Draft,
    type DraftRefusal,
    type ItemEditRefusal,
} from './draft.ts';
import { ForeignItemCellError } from './draft-item.ts';
import type { Result } from './result.ts';

const state = snapshotOf(multiScopeState);
const SHOP = key('shop_name');

function ok<E>(result: Result<Draft, E>): Draft {
    if (!result.ok) {
        throw new assert.AssertionError({ message: `Refused: ${JSON.stringify(result.error)}` });
    }
    return result.value;
}

const refusal = (result: Result<Draft, DraftRefusal>): DraftRefusal | null => (result.ok ? null : result.error);

describe('draft values', () => {
    it('starts as the stored snapshot', () => {
        const draft = createDraft(state);
        assert.equal(effectiveAt(draft, scope('store:3'), SHOP), 'Second shop');
        assert.equal(effectiveAt(draft, scope('store:1'), SHOP), 'Main shop');
        assert.equal(ownAt(draft, scope('store:1'), SHOP), undefined);
        assert.equal(lockAt(draft, scope('website:1'), key('rounding')), LOCK_MESSAGE);
    });

    it('sets a website value its store views inherit, leaving the original draft unchanged', () => {
        const draft = createDraft(state);
        const next = ok(setValue(draft, scope('website:1'), SHOP, 'Main website shop'));
        assert.equal(ownAt(next, scope('website:1'), SHOP), 'Main website shop');
        assert.equal(effectiveAt(next, scope('store:2'), SHOP), 'Main website shop');
        assert.equal(effectiveAt(draft, scope('store:2'), SHOP), 'Main shop');
    });

    it('keeps no edit that would leave the scope as stored', () => {
        const draft = ok(setValue(createDraft(state), scope('website:2'), SHOP, 'Second shop'));
        assert.equal(draft.settingEdits.size, 0);
        const back = ok(setValue(ok(setValue(createDraft(state), scope('default'), SHOP, 'X')), scope('default'), SHOP, 'Main shop'));
        assert.equal(back.settingEdits.size, 0);
    });

    it('inherits by removing the scope\'s own value', () => {
        const draft = ok(inheritValue(createDraft(state), scope('website:2'), SHOP));
        assert.equal(ownAt(draft, scope('website:2'), SHOP), undefined);
        assert.equal(effectiveAt(draft, scope('store:3'), SHOP), 'Main shop');
        assert.deepEqual(draft.settingEdits.get(SHOP)?.get(scope('website:2')), { op: 'inherit' });
    });

    it('records nothing when inheriting at a scope that already inherits', () => {
        assert.equal(ok(inheritValue(createDraft(state), scope('store:1'), SHOP)).settingEdits.size, 0);
    });

    it('drops a pending set when the scope goes back to inheriting', () => {
        const set = ok(setValue(createDraft(state), scope('store:1'), SHOP, 'English shop'));
        assert.equal(ok(inheritValue(set, scope('store:1'), SHOP)).settingEdits.size, 0);
    });

    it('refuses what the scope cannot take', () => {
        const draft = createDraft(state);
        assert.equal(refusal(inheritValue(draft, scope('default'), SHOP)), 'default_scope');
        assert.equal(refusal(setValue(draft, scope('website:1'), key('rounding'), 'up')), 'locked');
        assert.equal(refusal(inheritValue(draft, scope('website:1'), key('rounding'))), 'locked');
        assert.equal(refusal(setValue(draft, scope('store:1'), key('retention_days'), '10')), 'out_of_reach');
        assert.equal(refusal(setValue(draft, scope('website:9'), SHOP, 'X')), 'unknown_scope');
        assert.equal(refusal(setValue(draft, scope('default'), key('missing'), 'x')), 'unknown_setting');
    });

    it('takes only the value its kind holds; a secret only as replacement text', () => {
        const draft = createDraft(state);
        assert.equal(refusal(setValue(draft, scope('default'), key('notify_admin'), 'yes')), 'wrong_kind');
        assert.equal(refusal(setValue(draft, scope('default'), SHOP, true)), 'wrong_kind');
        assert.equal(refusal(setValue(draft, scope('default'), key('api_secret'), 'plain')), 'wrong_kind');
        const secret = ok(setValue(draft, scope('website:1'), key('api_secret'), { replace: 'abc' }));
        assert.deepEqual(ownAt(secret, scope('website:1'), key('api_secret')), { replace: 'abc' });
        assert.deepEqual(effectiveAt(draft, scope('website:1'), key('api_secret')), { set: true });
    });

    it('keeps no blank replacement of a secret the scope holds as not set, but keeps one that starts an override', () => {
        const unset = snapshotOf(withSetting(multiScopeState, 'api_secret', { values: { 'website:2': { set: false } } }));
        const SECRET = key('api_secret');
        const draft = createDraft(unset);

        assert.equal(ok(setValue(draft, scope('default'), SECRET, { replace: '' })).settingEdits.size, 0, 'the built-in default is not set');
        assert.equal(ok(setValue(draft, scope('website:2'), SECRET, { replace: '  ' })).settingEdits.size, 0, 'its own row is not set');
        const typed = ok(setValue(draft, scope('website:2'), SECRET, { replace: 'k8Xq' }));
        assert.equal(ok(setValue(typed, scope('website:2'), SECRET, { replace: '' })).settingEdits.size, 0, 'clearing what was typed drops the edit');

        const override = ok(setValue(draft, scope('website:1'), SECRET, { replace: '' }));
        assert.deepEqual(ownAt(override, scope('website:1'), SECRET), { replace: '' }, 'an inheriting scope starts its own secret');
        const stored = ok(setValue(createDraft(state), scope('default'), SECRET, { replace: '' }));
        assert.deepEqual(ownAt(stored, scope('default'), SECRET), { replace: '' }, 'a stored secret is being replaced');
    });

    it('resets every edit, or one', () => {
        const two = ok(setValue(ok(setValue(createDraft(state), scope('default'), SHOP, 'X')), scope('store:1'), key('sort_order'), 'name'));
        assert.equal(reset(two).settingEdits.size, 0);
        const one = resetAt(two, { scope: scope('default'), key: SHOP });
        assert.equal(one.settingEdits.has(SHOP), false);
        assert.equal(ownAt(one, scope('store:1'), key('sort_order')), 'name');
    });
});

describe('draft items', () => {
    const TEST_ITEM = rowsItem(itemId('test_item'));
    const OTHER_ITEM = rowsItem(itemId('other_item'));
    const fresh = (): Draft => createDraft(state, [TEST_ITEM, OTHER_ITEM]);
    const rowsOf = (draft: Draft, item = TEST_ITEM): RowsState | undefined => itemState(draft, item);
    const itemRefusal = (result: Result<Draft, ItemEditRefusal>): ItemEditRefusal | null => (result.ok ? null : result.error);

    it('reads each registered item from its slice, in registration order, with nothing pending', () => {
        const draft = fresh();
        assert.deepEqual([...draft.items.keys()], ['test_item', 'other_item']);
        assert.deepEqual([...(rowsOf(draft)?.stored ?? [])], [['alpha', true], ['beta', false]]);
        assert.deepEqual(pendingItems(draft), []);
    });

    it('leaves out an item the snapshot holds no slice for, and ignores a slice no item is registered for', () => {
        const draft = createDraft(state, [rowsItem(itemId('missing_item')), OTHER_ITEM]);
        assert.deepEqual([...draft.items.keys()], ['other_item']);
    });

    it('refuses two items under one id', () => {
        assert.throws(() => createDraft(state, [TEST_ITEM, rowsItem(itemId('test_item'))]), RangeError);
    });

    it('refuses a slice of the wrong shape, naming the path from the state\'s root', () => {
        const broken = parseState(withField(multiScopeState, ['items', 'test_item', 'rows', 1, 'enabled'], 'no'));
        assert.throws(() => createDraft(broken, [TEST_ITEM]), (error: unknown) =>
            error instanceof ContractError && error.path === '$.items["test_item"].rows[1].enabled');
    });

    it('edits one item through the item, and tells which items are pending', () => {
        const draft = ok(editItem(fresh(), TEST_ITEM, { code: 'beta', enabled: true }));
        assert.deepEqual([...(rowsOf(draft)?.edits ?? [])], [['beta', true]]);
        assert.deepEqual(pendingItems(draft).map((entry) => entry.item.id), ['test_item']);
        assert.deepEqual([...(rowsOf(fresh())?.edits ?? [])], [], 'the original draft is unchanged');

        const both = ok(editItem(draft, OTHER_ITEM, { code: 'gamma', enabled: true }));
        assert.deepEqual(pendingItems(both).map((entry) => entry.item.id), ['test_item', 'other_item']);
    });

    it('drops an item edit that brings the row back to what is stored', () => {
        const there = ok(editItem(fresh(), TEST_ITEM, { code: 'alpha', enabled: false }));
        const back = ok(editItem(there, TEST_ITEM, { code: 'alpha', enabled: true }));
        assert.deepEqual(pendingItems(back), []);
    });

    it('passes the item\'s own refusal through, and refuses an item the draft does not hold', () => {
        assert.deepEqual(itemRefusal(editItem(fresh(), TEST_ITEM, { code: 'zeta', enabled: true })), { code: 'refused', reason: 'unknown_row' });
        const without = createDraft(state, [OTHER_ITEM]);
        assert.deepEqual(itemRefusal(editItem(without, TEST_ITEM, { code: 'alpha', enabled: false })), { code: 'unknown_item' });
        assert.equal(itemState(without, TEST_ITEM), undefined);
    });

    it('discards one item row, or every change of every item with reset', () => {
        let draft = ok(editItem(fresh(), TEST_ITEM, { code: 'alpha', enabled: false }));
        draft = ok(editItem(draft, TEST_ITEM, { code: 'beta', enabled: true }));
        draft = ok(editItem(draft, OTHER_ITEM, { code: 'gamma', enabled: true }));
        draft = ok(setValue(draft, scope('default'), SHOP, 'X'));

        assert.deepEqual([...(rowsOf(discardItemRow(draft, TEST_ITEM.id, 'alpha'))?.edits ?? [])], [['beta', true]]);
        const cleared = reset(draft);
        assert.deepEqual(pendingItems(cleared), []);
        assert.equal(cleared.settingEdits.size, 0);
    });

    it('keeps the items\' states when the settings move onto a new snapshot', () => {
        const draft = ok(editItem(fresh(), TEST_ITEM, { code: 'beta', enabled: true }));
        const next = rebase(draft, snapshotOf(withSetting(multiScopeState, 'shop_name', { values: { default: 'Renamed' } })), () => true);
        assert.deepEqual([...(rowsOf(next)?.edits ?? [])], [['beta', true]]);
        assert.equal(effectiveAt(next, scope('default'), SHOP), 'Renamed');
    });

    it('seals each item\'s state: one item cannot open another\'s cell', () => {
        const draft = fresh();
        const otherCell = draft.items.get(OTHER_ITEM.id)?.cell;
        assert.ok(otherCell);
        assert.throws(() => TEST_ITEM.stateOf(otherCell), ForeignItemCellError);
        const twin = rowsItem(itemId('test_item'));
        assert.throws(() => itemState(draft, twin), ForeignItemCellError, 'a second registration under the same id is another item');
    });

    it('takes a new cell only for an item it holds', () => {
        const draft = createDraft(state, [OTHER_ITEM]);
        assert.equal(withItemCell(draft, TEST_ITEM.cellOf({ stored: new Map(), edits: new Map() })), draft);
    });
});

describe('rebase onto the next snapshot', () => {
    it('keeps only the edits asked for', () => {
        const draft = ok(setValue(ok(setValue(createDraft(state), scope('default'), SHOP, 'Kept')), scope('store:1'), key('sort_order'), 'name'));
        const next = rebase(draft, state, (ref) => ref.key === SHOP);
        assert.equal(ownAt(next, scope('default'), SHOP), 'Kept');
        assert.equal(ownAt(next, scope('store:1'), key('sort_order')), undefined);
    });

    it('drops a kept edit the new snapshot already holds', () => {
        const draft = ok(setValue(createDraft(state), scope('store:1'), key('sort_order'), 'name'));
        const saved = snapshotOf(withSetting(multiScopeState, 'sort_order', { values: { 'store:1': 'name' } }));
        const next = rebase(draft, saved, () => true);
        assert.equal(next.settingEdits.size, 0);
        assert.equal(ownAt(next, scope('store:1'), key('sort_order')), 'name');
    });

    it('drops a kept edit the new snapshot locks', () => {
        const draft = ok(setValue(createDraft(state), scope('store:1'), key('sort_order'), 'name'));
        const locked = snapshotOf(withSetting(multiScopeState, 'sort_order', { locks: { 'store:1': LOCK_MESSAGE } }));
        assert.equal(rebase(draft, locked, () => true).settingEdits.size, 0);
    });
});
