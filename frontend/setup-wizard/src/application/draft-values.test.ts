/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDraft, setValue, type Draft } from '../domain/draft.ts';
import { viewOf } from '../domain/view.ts';
import { key, scope, snapshotOf } from '../test/fixtures/ids.ts';
import { multiScopeState } from '../test/fixtures/wire-state.ts';
import { draftValues } from './draft-values.ts';

const stored = createDraft(snapshotOf(multiScopeState));

function replaced(draft: Draft): Draft {
    const result = setValue(draft, scope('website:2'), key('api_secret'), { replace: 'new-secret' });
    assert.ok(result.ok);
    return result.value;
}

describe('draft values', () => {
    it('sends the value that applies at the scope, edits included', () => {
        const edited = setValue(stored, scope('store:3'), key('layout'), 'wide');
        assert.ok(edited.ok);
        const values = draftValues(viewOf(edited.value, scope('store:3')), [key('layout'), key('sort_order'), key('notify_admin')]);

        assert.deepEqual(values, { layout: 'wide', sort_order: 'name', notify_admin: true });
    });

    it('sends a secret only when the draft replaces it', () => {
        const keys = [key('api_secret')];

        assert.deepEqual(draftValues(viewOf(stored, scope('website:2')), keys), {}, 'stored and set: the server uses its own');
        assert.deepEqual(draftValues(viewOf(replaced(stored), scope('website:2')), keys), { api_secret: 'new-secret' });
        assert.deepEqual(draftValues(viewOf(replaced(stored), scope('store:3')), keys), { api_secret: 'new-secret' }, 'inherited replacement');
    });

    it('leaves out a key the state does not hold', () => {
        assert.deepEqual(draftValues(viewOf(stored, scope('default')), [key('no_such_setting'), key('shop_name')]), { shop_name: 'Main shop' });
    });
});
