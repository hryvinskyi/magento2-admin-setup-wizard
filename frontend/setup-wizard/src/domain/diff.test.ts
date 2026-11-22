/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { rowsItem } from '../test/fake-items.ts';
import { itemId, key, scope, snapshotOf } from '../test/fixtures/ids.ts';
import { multiScopeState } from '../test/fixtures/wire-state.ts';
import { changes, hasPendingChanges, toSaveRequest } from './diff.ts';
import { createDraft, editItem, inheritValue, setValue, type Draft } from './draft.ts';
import type { Result } from './result.ts';

const state = snapshotOf(multiScopeState);

function ok<E>(result: Result<Draft, E>): Draft {
    if (!result.ok) {
        throw new assert.AssertionError({ message: `Refused: ${JSON.stringify(result.error)}` });
    }
    return result.value;
}

describe('pending changes', () => {
    it('are none for the stored snapshot', () => {
        assert.deepEqual(changes(createDraft(state)), []);
        assert.deepEqual(toSaveRequest(changes(createDraft(state))), { changes: [] });
        assert.equal(hasPendingChanges(createDraft(state)), false);
    });

    it('list a value change as a set', () => {
        const draft = ok(setValue(createDraft(state), scope('website:1'), key('shop_name'), 'Main website shop'));
        assert.deepEqual(toSaveRequest(changes(draft)), {
            changes: [{ scope: 'website:1', key: 'shop_name', op: 'set', value: 'Main website shop' }],
        });
    });

    it('list an inheritance-only change as an inherit', () => {
        const draft = ok(inheritValue(createDraft(state), scope('website:2'), key('sort_order')));
        assert.deepEqual(toSaveRequest(changes(draft)), {
            changes: [{ scope: 'website:2', key: 'sort_order', op: 'inherit' }],
        });
    });

    it('vanish when a value is changed and changed back', () => {
        const there = ok(setValue(createDraft(state), scope('store:3'), key('density'), 'normal'));
        const back = ok(setValue(there, scope('store:3'), key('density'), 'tight'));
        assert.deepEqual(changes(back), []);
    });

    it('carry a flag as a boolean and a replacement secret as plain text', () => {
        let draft = ok(setValue(createDraft(state), scope('website:2'), key('api_secret'), { replace: 's3cret' }));
        draft = ok(setValue(draft, scope('website:2'), key('remote_enabled'), true));
        assert.deepEqual(toSaveRequest(changes(draft)).changes, [
            { scope: 'website:2', key: 'remote_enabled', op: 'set', value: true },
            { scope: 'website:2', key: 'api_secret', op: 'set', value: 's3cret' },
        ]);
    });

    it('are ordered by scope, then by the order given, then by the server\'s order', () => {
        let draft = createDraft(state);
        draft = ok(setValue(draft, scope('store:3'), key('sort_order'), ''));
        draft = ok(inheritValue(draft, scope('website:2'), key('shop_name')));
        draft = ok(setValue(draft, scope('website:2'), key('layout'), 'wide'));
        draft = ok(setValue(draft, scope('default'), key('sort_order'), 'name'));
        draft = ok(setValue(draft, scope('default'), key('notify_admin'), false));
        const ordered = (list: ReturnType<typeof changes>) => list.map((change) => `${change.scope} ${change.key}`);

        assert.deepEqual(ordered(changes(draft, [key('sort_order'), key('layout')])), [
            'default sort_order',
            'default notify_admin',
            'website:2 layout',
            'website:2 shop_name',
            'store:3 sort_order',
        ]);
        assert.deepEqual(ordered(changes(draft)), [
            'default notify_admin',
            'default sort_order',
            'website:2 shop_name',
            'website:2 layout',
            'store:3 sort_order',
        ]);
    });

    it('leave item changes to the items, while counting them as something to save', () => {
        const item = rowsItem(itemId('test_item'));
        const draft = ok(editItem(createDraft(state, [item]), item, { code: 'alpha', enabled: false }));
        assert.deepEqual(changes(draft), []);
        assert.equal(hasPendingChanges(draft), true);
    });
});
