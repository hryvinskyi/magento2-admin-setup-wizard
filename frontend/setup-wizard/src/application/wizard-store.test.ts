/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseState } from '../adapters/contract.ts';
import { changes, hasPendingChanges } from '../domain/diff.ts';
import { itemState, ownAt, pendingItems, reset } from '../domain/draft.ts';
import { itemRowId, settingRowId } from '../domain/review.ts';
import { rowsItem } from '../test/fake-items.ts';
import { itemId, key, scope, snapshotOf, step } from '../test/fixtures/ids.ts';
import { multiScopeState } from '../test/fixtures/wire-state.ts';
import type { RowOutcome } from './save-all.ts';
import {
    createWizardState,
    itemEdit,
    reduceWizard,
    type SettledSave,
    type WizardAction,
    type WizardState,
} from './wizard-store.ts';

const stored = snapshotOf(multiScopeState);
const TEST_ITEM = rowsItem(itemId('test_item'));
const STEPS = [step('basics'), step('display'), step('remote')];
const start = (): WizardState => createWizardState({ snapshot: stored, items: [TEST_ITEM], scope: scope('default'), steps: STEPS });
const run = (state: WizardState, ...actions: WizardAction[]): WizardState => actions.reduce(reduceWizard, state);

const settled = (state: WizardState, rows: ReadonlyMap<string, RowOutcome>, draft = reset(state.draft)): SettledSave => ({
    kind: 'settled',
    draft,
    report: { rows, session: 'not_needed' },
    aborted: false,
    causes: [],
});

describe('wizard store', () => {
    it('starts at the given scope on the first step, idle, nothing touched or pending, with its items read', () => {
        const state = start();

        assert.equal(state.scope, 'default');
        assert.equal(state.steps.current, 'basics');
        assert.deepEqual(state.save, { status: 'idle' });
        assert.equal(state.touched.size, 0);
        assert.equal(hasPendingChanges(state.draft), false);
        assert.deepEqual([...state.draft.items.keys()], ['test_item']);
    });

    it('refuses to start without steps, on an unknown step, or at a scope the tree does not hold', () => {
        assert.throws(() => createWizardState({ snapshot: stored, scope: scope('default'), steps: [] }), RangeError);
        assert.throws(() => createWizardState({ snapshot: stored, scope: scope('store:99'), steps: STEPS }), RangeError);
        assert.throws(() => createWizardState({ snapshot: stored, scope: scope('default'), steps: STEPS, step: step('review') }), RangeError);
    });

    it('starts on a given step when asked to', () => {
        const state = createWizardState({ snapshot: stored, scope: scope('default'), steps: STEPS, step: step('display') });
        assert.equal(state.steps.current, 'display');
        assert.equal(state.steps.progress.get(step('basics')), 'todo', 'the steps before it are not done');
    });

    it('sets and inherits values through the draft', () => {
        const set = run(start(), { type: 'set', scope: scope('store:1'), key: key('shop_name'), value: 'English shop' });
        assert.equal(ownAt(set.draft, scope('store:1'), key('shop_name')), 'English shop');

        const inherited = run(set, { type: 'inherit', scope: scope('store:1'), key: key('layout') });
        assert.equal(ownAt(inherited.draft, scope('store:1'), key('layout')), undefined);
        assert.equal(changes(inherited.draft).length, 2);
    });

    it('leaves the state as it is when the draft refuses a change', () => {
        const state = start();

        assert.equal(run(state, { type: 'set', scope: scope('website:1'), key: key('rounding'), value: 'up' }), state, 'locked');
        assert.equal(run(state, { type: 'set', scope: scope('store:1'), key: key('retention_days'), value: '9' }), state, 'out of reach');
        assert.equal(run(state, { type: 'inherit', scope: scope('default'), key: key('notify_admin') }), state, 'default scope');
        assert.equal(run(state, { type: 'override', scope: scope('store:1'), key: key('retention_days') }), state, 'out of reach');
        assert.equal(run(state, { type: 'editItem', edit: itemEdit(TEST_ITEM, { code: 'zeta', enabled: true }) }), state, 'the item refuses');
    });

    it('overrides with the inherited value, and a secret with a blank replacement', () => {
        const state = run(
            start(),
            { type: 'override', scope: scope('store:2'), key: key('shop_name') },
            { type: 'override', scope: scope('website:1'), key: key('api_secret') },
        );

        assert.equal(ownAt(state.draft, scope('store:2'), key('shop_name')), 'Main shop');
        assert.deepEqual(ownAt(state.draft, scope('website:1'), key('api_secret')), { replace: '' });
    });

    it('edits an item through the item', () => {
        const state = run(start(), { type: 'editItem', edit: itemEdit(TEST_ITEM, { code: 'beta', enabled: true }) });
        assert.deepEqual([...(itemState(state.draft, TEST_ITEM)?.edits ?? [])], [['beta', true]]);
    });

    it('switches scope keeping the draft and forgetting what was touched', () => {
        const touched = run(
            start(),
            { type: 'set', scope: scope('default'), key: key('contact_host'), value: 'bad host' },
            { type: 'touch', key: key('contact_host') },
        );
        const switched = run(touched, { type: 'setScope', scope: scope('website:2') });

        assert.equal(switched.scope, 'website:2');
        assert.equal(switched.touched.size, 0);
        assert.equal(switched.draft, touched.draft);
        assert.equal(run(touched, { type: 'setScope', scope: scope('default') }), touched, 'the same scope changes nothing');
        assert.equal(run(touched, { type: 'setScope', scope: scope('store:99') }), touched, 'an unknown scope changes nothing');
    });

    it('holds Continue back while issues remain, marking their fields touched', () => {
        const blocked = run(start(), {
            type: 'continueStep',
            issues: [{ key: key('reference_code'), code: 'required' }],
            itemIssues: [],
        });
        assert.equal(blocked.steps.current, 'basics');
        assert.deepEqual([...blocked.touched], ['reference_code']);

        const next = run(blocked, { type: 'continueStep', issues: [], itemIssues: [] });
        assert.equal(next.steps.current, 'display');
        assert.equal(next.steps.progress.get(step('basics')), 'done');
    });

    it('holds Continue back while a draft item reports an issue on the step, touching no field', () => {
        const itemIssues = [{ step: step('basics'), row: 'alpha', message: 'alpha.issue' }];
        const blocked = run(start(), { type: 'continueStep', issues: [], itemIssues });

        assert.equal(blocked.steps.current, 'basics');
        assert.equal(blocked.touched.size, 0);
    });

    it('skips, visits, and stays put past the last step', () => {
        const skipped = run(start(), { type: 'skipStep' });
        assert.deepEqual([skipped.steps.current, skipped.steps.progress.get(step('basics'))], ['display', 'skipped']);

        const last = run(skipped, { type: 'visitStep', step: step('remote') });
        assert.equal(last.steps.current, 'remote');
        assert.equal(run(last, { type: 'skipStep' }), last);
        assert.equal(run(last, { type: 'continueStep', issues: [], itemIssues: [] }), last);
        assert.equal(run(last, { type: 'visitStep', step: step('missing') }), last);
    });

    it('marks a field touched once', () => {
        const once = run(start(), { type: 'touch', key: key('shop_name') });
        assert.equal(run(once, { type: 'touch', key: key('shop_name') }), once);
    });

    it('discards one change by its review row, a setting\'s or an item\'s, or all of them', () => {
        const edited = run(
            start(),
            { type: 'set', scope: scope('default'), key: key('notify_admin'), value: false },
            { type: 'set', scope: scope('store:2'), key: key('sort_order'), value: 'name' },
            { type: 'editItem', edit: itemEdit(TEST_ITEM, { code: 'beta', enabled: true }) },
        );
        const one = run(edited, { type: 'discardChange', ref: { kind: 'setting', scope: scope('default'), key: key('notify_admin') } });
        assert.deepEqual(changes(one.draft).map((change) => change.key), ['sort_order']);
        const row = run(edited, { type: 'discardChange', ref: { kind: 'item', item: itemId('test_item'), row: 'beta' } });
        assert.deepEqual(pendingItems(row.draft), []);
        assert.equal(hasPendingChanges(run(edited, { type: 'discardAll' }).draft), false);
    });

    describe('saving', () => {
        const edited = run(
            start(),
            { type: 'set', scope: scope('default'), key: key('notify_admin'), value: false },
            { type: 'editItem', edit: itemEdit(TEST_ITEM, { code: 'beta', enabled: true }) },
        );
        const ROWS = [settingRowId(scope('default'), key('notify_admin')), itemRowId(itemId('test_item'), 'beta')];

        it('is saving once started, and back to idle when cancelled', () => {
            const saving = run(edited, { type: 'saveStarted' });
            assert.deepEqual(saving.save, { status: 'saving' });
            assert.deepEqual(run(saving, { type: 'saveCancelled' }).save, { status: 'idle' });
            assert.equal(run(edited, { type: 'saveCancelled' }), edited, 'nothing to cancel');
        });

        it('holds the draft, the scope and the step still while the save is in flight', () => {
            const saving = run(edited, { type: 'saveStarted' });
            const attempts: WizardAction[] = [
                { type: 'set', scope: scope('default'), key: key('notify_admin'), value: true },
                { type: 'inherit', scope: scope('website:2'), key: key('sort_order') },
                { type: 'override', scope: scope('website:1'), key: key('shop_name') },
                { type: 'editItem', edit: itemEdit(TEST_ITEM, { code: 'alpha', enabled: false }) },
                { type: 'setScope', scope: scope('website:1') },
                { type: 'visitStep', step: step('remote') },
                { type: 'continueStep', issues: [], itemIssues: [] },
                { type: 'skipStep' },
                { type: 'discardChange', ref: { kind: 'setting', scope: scope('default'), key: key('notify_admin') } },
                { type: 'discardAll' },
                { type: 'saveStarted' },
            ];
            for (const action of attempts) {
                assert.equal(reduceWizard(saving, action), saving, `${action.type} waits for the save`);
            }
            assert.ok(run(saving, { type: 'touch', key: key('shop_name') }).touched.has(key('shop_name')), 'touching shows problems only');

            const done = run(saving, { type: 'saveSettled', outcome: settled(saving, new Map(ROWS.map((id) => [id, { kind: 'saved' }]))) });
            assert.equal(run(done, { type: 'setScope', scope: scope('website:1') }).scope, 'website:1', 'editable again once settled');
        });

        it('is saved, on the settled draft, when every row was saved', () => {
            const saving = run(edited, { type: 'saveStarted' });
            const outcome = settled(saving, new Map(ROWS.map((id) => [id, { kind: 'saved' }])));
            const state = run(saving, { type: 'saveSettled', outcome });

            assert.deepEqual(state.save, { status: 'saved', report: outcome.report });
            assert.equal(state.draft, outcome.draft);
        });

        it('has failed, keeping each row\'s outcome, when some rows were not saved', () => {
            const saving = run(edited, { type: 'saveStarted' });
            const rows = new Map<string, RowOutcome>([
                [ROWS[0] ?? '', { kind: 'saved' }],
                [ROWS[1] ?? '', { kind: 'failed', failure: { kind: 'timeout', reason: null } }],
            ]);
            const state = run(saving, { type: 'saveSettled', outcome: settled(saving, rows, saving.draft) });

            assert.deepEqual(state.save, { status: 'failed', report: { rows, session: 'not_needed' } });
        });

        it('goes back to idle when the save was aborted before anything answered', () => {
            const saving = run(edited, { type: 'saveStarted' });
            const state = run(saving, { type: 'saveSettled', outcome: { ...settled(saving, new Map(), saving.draft), aborted: true } });

            assert.deepEqual(state.save, { status: 'idle' });
        });

        it('falls back to the default scope when the settled draft no longer holds the current one', () => {
            const onStore = run(edited, { type: 'setScope', scope: scope('store:3') }, { type: 'saveStarted' });
            const withoutStore = parseState({
                ...multiScopeState,
                scopes: multiScopeState.scopes.filter((item) => item.id !== 'store:3'),
                settings: multiScopeState.settings.map((item) => (item.key === 'density' ? { ...item, values: {} } : item)),
            });
            const draft = { ...onStore.draft, snapshot: withoutStore };
            const state = run(onStore, { type: 'saveSettled', outcome: settled(onStore, new Map(ROWS.map((id) => [id, { kind: 'saved' }])), draft) });

            assert.equal(state.scope, 'default');
        });
    });
});
