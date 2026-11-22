/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * A wizard that offers the default scope alone: nothing below may assume a website or a store view exists.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { rowsItem } from '../test/fake-items.ts';
import { itemId, key, scope, snapshotOf, step } from '../test/fixtures/ids.ts';
import { defaultOnlyState } from '../test/fixtures/wire-state.ts';
import { changes, hasPendingChanges, toSaveRequest } from './diff.ts';
import {
    createDraft,
    editItem,
    effectiveAt,
    inheritValue,
    isWithinReach,
    lockAt,
    ownAt,
    rebase,
    reset,
    setValue,
    type Draft,
} from './draft.ts';
import { BUILT_IN, effectiveValue, inheritedFrom, isEditableAt, overriders, sourceOf } from './inheritance.ts';
import { settingOrigin } from './origin.ts';
import type { Result } from './result.ts';
import { reviewRows } from './review.ts';
import { DEFAULT_SCOPE } from './scope.ts';
import { continueStep, createStepMachine } from './steps.ts';
import { createRequirementRegistry, stepIssues } from './validation.ts';
import { viewOf } from './view.ts';

const snapshot = snapshotOf(defaultOnlyState);
const TEST_ITEM = rowsItem(itemId('test_item'));
const SHOP = key('shop_name');

function ok<E>(result: Result<Draft, E>): Draft {
    if (!result.ok) {
        throw new assert.AssertionError({ message: `Refused: ${JSON.stringify(result.error)}` });
    }
    return result.value;
}

describe('a wizard that offers the default scope only', () => {
    it('has a tree of one scope, with no parent, no child and no website', () => {
        const tree = snapshot.tree;
        assert.deepEqual(tree.scopes.map((item) => item.id), ['default']);
        assert.deepEqual(tree.chain(DEFAULT_SCOPE), ['default']);
        assert.deepEqual(tree.childrenOf(DEFAULT_SCOPE), []);
        assert.equal(tree.parentOf(DEFAULT_SCOPE), null);
        assert.equal(tree.websiteOf(DEFAULT_SCOPE), null);
        assert.equal(tree.has(scope('website:1')), false);
    });

    it('takes values from the default scope or the built-in default', () => {
        const own = new Map([[DEFAULT_SCOPE, 'D']]);
        assert.equal(effectiveValue(snapshot.tree, own, 'B', DEFAULT_SCOPE), 'D');
        assert.equal(sourceOf(snapshot.tree, new Map<typeof DEFAULT_SCOPE, string>(), DEFAULT_SCOPE), BUILT_IN);
        assert.equal(inheritedFrom(snapshot.tree, own, DEFAULT_SCOPE), BUILT_IN);
        assert.deepEqual(overriders(snapshot.tree, own), []);
        assert.equal(isEditableAt({ reach: 'default' }, snapshot.tree.get(DEFAULT_SCOPE)), true);
    });

    it('edits, refuses inheriting, and lists the changes of the one scope', () => {
        const draft = ok(setValue(createDraft(snapshot), DEFAULT_SCOPE, SHOP, 'Renamed'));
        assert.equal(effectiveAt(draft, DEFAULT_SCOPE, SHOP), 'Renamed');
        assert.equal(ownAt(draft, DEFAULT_SCOPE, SHOP), 'Renamed');
        assert.equal(lockAt(draft, DEFAULT_SCOPE, SHOP), undefined);
        assert.equal(isWithinReach(draft, DEFAULT_SCOPE, key('retention_days')), true);
        assert.deepEqual(inheritValue(draft, DEFAULT_SCOPE, SHOP), { ok: false, error: 'default_scope' });
        assert.deepEqual(toSaveRequest(changes(draft)), { changes: [{ scope: 'default', key: 'shop_name', op: 'set', value: 'Renamed' }] });
        assert.equal(reset(draft).settingEdits.size, 0);
        assert.equal(rebase(draft, snapshot, () => true).settingEdits.size, 1);
    });

    it('says where each value comes from', () => {
        const draft = createDraft(snapshot);
        assert.deepEqual(settingOrigin(draft, DEFAULT_SCOPE, SHOP), { kind: 'default', own: true, overriders: [] });
        assert.deepEqual(settingOrigin(draft, DEFAULT_SCOPE, key('notify_admin')), { kind: 'default', own: false, overriders: [] });
    });

    it('validates, and holds a step back, at the one scope', () => {
        const registry = createRequirementRegistry();
        registry.register(key('api_secret'), () => true);
        const draft = ok(setValue(createDraft(snapshot), DEFAULT_SCOPE, key('retention_days'), '0'));
        const view = viewOf(draft, DEFAULT_SCOPE);
        assert.equal(view.isEditable(SHOP), true);
        assert.deepEqual(stepIssues(step('remote'), view, registry), [
            { key: 'retention_days', code: 'range' },
            { key: 'api_secret', code: 'required' },
        ]);
        const machine = createStepMachine([step('basics'), step('remote')]);
        assert.ok(machine.ok);
        assert.equal(continueStep(machine.value, stepIssues(step('basics'), view, registry)).ok, true);
    });

    it('carries its items beside the settings and reviews both', () => {
        let draft = createDraft(snapshot, [TEST_ITEM]);
        draft = ok(editItem(draft, TEST_ITEM, { code: 'beta', enabled: true }));
        draft = ok(setValue(draft, DEFAULT_SCOPE, key('notify_admin'), true));
        assert.equal(hasPendingChanges(draft), true);
        assert.deepEqual(reviewRows(draft).map((row) => row.id), ['setting default notify_admin', 'item test_item beta']);
    });
});
