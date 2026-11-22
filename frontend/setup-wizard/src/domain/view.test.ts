/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { key, scope, snapshotOf } from '../test/fixtures/ids.ts';
import { multiScopeState } from '../test/fixtures/wire-state.ts';
import { createDraft, setValue } from './draft.ts';
import { UnknownScopeError } from './scope.ts';
import { viewOf } from './view.ts';

const draft = createDraft(snapshotOf(multiScopeState));

describe('settings view', () => {
    it('reads effective values at its scope and at others', () => {
        const view = viewOf(draft, scope('store:3'));
        assert.equal(view.value(key('shop_name')), 'Second shop');
        assert.equal(view.valueAt(key('shop_name'), scope('store:1')), 'Main shop');
        assert.equal(view.value(key('missing')), undefined);
        assert.equal(view.definition(key('sort_order'))?.step, 'display');
        assert.equal(view.definitions().length, multiScopeState.settings.length);
    });

    it('says what a person can change here', () => {
        const store = viewOf(draft, scope('store:1'));
        assert.equal(store.isOwn(key('layout')), true);
        assert.equal(store.isEditable(key('layout')), true);
        assert.equal(store.isOwn(key('shop_name')), false);
        assert.equal(store.isEditable(key('shop_name')), false, 'inherited until overridden');
        assert.equal(store.isWithinReach(key('retention_days')), false);
        assert.equal(store.isEditable(key('retention_days')), false, 'website-only');

        const website = viewOf(draft, scope('website:1'));
        assert.equal(website.isLocked(key('rounding')), true);
        assert.equal(website.isEditable(key('rounding')), false, 'locked');

        const root = viewOf(draft, scope('default'));
        assert.equal(root.isOwn(key('sort_order')), false);
        assert.equal(root.isEditable(key('sort_order')), true, 'the default scope edits the built-in directly');
    });

    it('follows the draft it was built from', () => {
        const edited = setValue(draft, scope('website:2'), key('shop_name'), '');
        assert.ok(edited.ok);
        assert.equal(viewOf(edited.value, scope('store:3')).value(key('shop_name')), '');
        assert.equal(viewOf(draft, scope('store:3')).value(key('shop_name')), 'Second shop');
    });

    it('fails loudly on a scope the tree does not hold', () => {
        assert.throws(() => viewOf(draft, scope('store:9')), UnknownScopeError);
    });
});
