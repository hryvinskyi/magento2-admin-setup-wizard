/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDraft, editItem, setValue, type Draft, type DraftItemEntry } from '../domain/draft.ts';
import type { ItemIssue } from '../domain/draft-item.ts';
import { flagOf } from '../domain/setting.ts';
import { createRequirementRegistry, stepIssues } from '../domain/validation.ts';
import type { SettingsView } from '../domain/view.ts';
import { rowsItem, type RowsState } from '../test/fake-items.ts';
import { itemId, key, scope, snapshotOf, step } from '../test/fixtures/ids.ts';
import { multiScopeState } from '../test/fixtures/wire-state.ts';
import { itemBlockers, saveBlockers, type StepCheck } from './save-readiness.ts';

const registry = createRequirementRegistry();
registry.register(key('reference_code'), (view) => flagOf(view.value(key('notify_admin'))) && view.scope.type !== 'default');

const checkOf = (id: string): StepCheck => ({
    id: step(id),
    issuesAt: (view: SettingsView) => stepIssues(step(id), view, registry),
});
const STEPS = [checkOf('basics'), checkOf('display'), checkOf('remote')];

function edit(draft: Draft, at: string, name: string, value: string | boolean): Draft {
    const result = setValue(draft, scope(at), key(name), value);
    assert.ok(result.ok, `${name} at ${at}`);
    return result.value;
}

describe('save readiness', () => {
    const draft = createDraft(snapshotOf(multiScopeState));

    it('lets a clean draft through', () => {
        assert.deepEqual(saveBlockers(draft, STEPS), []);
        assert.deepEqual(saveBlockers(edit(draft, 'website:2', 'retention_days', '60'), STEPS), []);
    });

    it('names each step with issues at a scope with pending changes, with that scope', () => {
        const broken = edit(edit(draft, 'website:2', 'retention_days', '9999'), 'default', 'reference_code', 'nope');
        assert.deepEqual(saveBlockers(broken, STEPS), [
            { step: step('basics'), scope: scope('default'), issues: [{ key: key('reference_code'), code: 'format' }] },
            { step: step('remote'), scope: scope('website:2'), issues: [{ key: key('retention_days'), code: 'range' }] },
        ]);
    });

    it('does not check a scope the save would not write', () => {
        const brokenElsewhere = edit(draft, 'website:2', 'retention_days', '9999');
        const blockers = saveBlockers(edit(brokenElsewhere, 'store:1', 'sort_order', 'name'), STEPS);
        assert.deepEqual(blockers.map((blocker) => blocker.scope), [scope('website:2')]);
    });
});

describe('item readiness', () => {
    const offIssue = (state: RowsState): readonly ItemIssue[] => [...state.edits]
        .filter(([, enabled]) => !enabled)
        .map(([code]) => ({ step: step('display'), row: code, message: `${code}.off` }));
    const item = rowsItem(itemId('test_item'), offIssue);
    const issuesOf = (entry: DraftItemEntry): readonly ItemIssue[] => entry.item.issues(entry.cell);
    const draft = createDraft(snapshotOf(multiScopeState), [item]);

    it('holds Save all back by the issues of a pending item, grouped by step', () => {
        const switched = editItem(draft, item, { code: 'alpha', enabled: false });
        assert.ok(switched.ok);

        assert.deepEqual(itemBlockers(switched.value, issuesOf), [{
            item: 'test_item',
            step: step('display'),
            issues: [{ step: step('display'), row: 'alpha', message: 'alpha.off' }],
        }]);
    });

    it('never by an untouched item, whatever it reports', () => {
        const alwaysBroken = rowsItem(itemId('test_item'), () => [{ step: step('basics'), row: null, message: 'x' }]);
        const untouched = createDraft(snapshotOf(multiScopeState), [alwaysBroken]);

        assert.deepEqual(itemBlockers(untouched, issuesOf), []);
        assert.deepEqual(itemBlockers(draft, issuesOf), []);
    });
});
