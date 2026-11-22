/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { key, scope, snapshotOf } from '../test/fixtures/ids.ts';
import { LOCK_MESSAGE, multiScopeState } from '../test/fixtures/wire-state.ts';
import { createDraft, inheritValue, setValue, type Draft } from './draft.ts';
import { BUILT_IN } from './inheritance.ts';
import { settingOrigin } from './origin.ts';

const draft = createDraft(snapshotOf(multiScopeState));

function applied(result: { readonly ok: true; readonly value: Draft } | { readonly ok: false; readonly error: unknown }): Draft {
    assert.equal(result.ok, true, 'the edit applies');
    return result.ok ? result.value : draft;
}

describe('field origin', () => {
    it('names the lock first, whatever the scope holds', () => {
        assert.deepEqual(settingOrigin(draft, scope('website:1'), key('rounding')), { kind: 'locked', message: LOCK_MESSAGE });
    });

    it('points a scope below the reach at the scope where the setting is set', () => {
        assert.deepEqual(
            settingOrigin(draft, scope('store:3'), key('retention_days')),
            { kind: 'outOfReach', reach: 'website', target: 'website:2' },
        );
    });

    it('lists the scopes that override the default value, and says whether the default scope has its own', () => {
        assert.deepEqual(
            settingOrigin(draft, scope('default'), key('shop_name')),
            { kind: 'default', own: true, overriders: ['website:2'] },
        );
        assert.deepEqual(
            settingOrigin(draft, scope('default'), key('contact_host')),
            { kind: 'default', own: false, overriders: [] },
            'the built-in value applies everywhere',
        );
    });

    it('tells a scope with its own value from one that inherits, and from where', () => {
        assert.deepEqual(settingOrigin(draft, scope('website:2'), key('shop_name')), { kind: 'own', scopeType: 'website' });
        assert.deepEqual(settingOrigin(draft, scope('store:1'), key('layout')), { kind: 'own', scopeType: 'store' });
        assert.deepEqual(settingOrigin(draft, scope('store:3'), key('shop_name')), { kind: 'inherited', from: 'website:2' });
        assert.deepEqual(settingOrigin(draft, scope('store:2'), key('contact_host')), { kind: 'inherited', from: BUILT_IN });
    });

    it('follows the edits: an override makes the value own, inheriting again removes it', () => {
        const overridden = applied(setValue(draft, scope('store:2'), key('shop_name'), 'French shop'));
        assert.deepEqual(settingOrigin(overridden, scope('store:2'), key('shop_name')), { kind: 'own', scopeType: 'store' });
        assert.deepEqual(
            settingOrigin(overridden, scope('default'), key('shop_name')),
            { kind: 'default', own: true, overriders: ['store:2', 'website:2'] },
        );

        const inherited = applied(inheritValue(draft, scope('website:2'), key('shop_name')));
        assert.deepEqual(settingOrigin(inherited, scope('website:2'), key('shop_name')), { kind: 'inherited', from: 'default' });
    });
});
