/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * A draft item through the hooks, as its step uses it: the fixture's rows item reports an issue on the `display` step
 * for every row that is switched off, so its stored state (`beta` off) already has one.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { act, cleanup, renderHook } from '@testing-library/preact';
import {
    useDraftItem,
    useSave,
    useSetting,
    useStepNavigation,
    type ItemIssue,
    type SaveResponse,
    type StepBlocker,
    type WizardRuntime,
} from '@hryvinskyi/admin-setup-wizard';
import { rowsItem, type RowsState } from '../../test/fake-items.ts';
import { deferred, recordingSettings, recordingTransports, settle } from '../../test/fakes.ts';
import { itemId, key, scope, snapshotOf, step } from '../../test/fixtures/ids.ts';
import { multiScopePageConfig } from '../../test/fixtures/page-config.ts';
import { multiScopeState } from '../../test/fixtures/wire-state.ts';
import { createTestRuntime, providerFor } from '../../test/wizard-harness.tsx';

afterEach(cleanup);

const offRows = (state: RowsState): readonly ItemIssue[] => [...new Map([...state.stored, ...state.edits])]
    .filter(([, enabled]) => !enabled)
    .map(([code]) => ({ step: step('display'), row: code, message: `${code}.off` }));

const TEST_ITEM = rowsItem(itemId('test_item'), offRows);

const savedAll = (): Promise<SaveResponse> => Promise.resolve({
    results: [{ scope: scope('default'), key: key('shop_name'), status: 'saved' }],
    snapshot: snapshotOf(multiScopeState),
});

function bind(runtime: WizardRuntime, at?: string) {
    return renderHook(
        () => ({
            item: useDraftItem(TEST_ITEM),
            navigation: useStepNavigation(),
            save: useSave(),
            shop: useSetting(key('shop_name')),
        }),
        { wrapper: providerFor(runtime, at === undefined ? undefined : step(at)) },
    );
}

const withItem = (options: Parameters<typeof createTestRuntime>[1] = {}): WizardRuntime =>
    createTestRuntime(multiScopePageConfig, { ...options, plugins: [(sdk) => sdk.registerDraftItem(TEST_ITEM)] });

describe('useDraftItem', () => {
    it('reads the item\'s typed state, applies an edit, and says it is pending', () => {
        const { result } = bind(withItem());
        assert.deepEqual([...result.current.item.state.stored], [['alpha', true], ['beta', false]]);
        assert.equal(result.current.item.pending, false);

        let answer: unknown;
        act(() => {
            answer = result.current.item.edit({ code: 'beta', enabled: true });
        });

        assert.deepEqual(answer, { status: 'applied' });
        assert.deepEqual([...result.current.item.state.edits], [['beta', true]]);
        assert.equal(result.current.item.pending, true);
    });

    it('answers a refused edit with the item\'s own code and changes nothing', () => {
        const { result } = bind(withItem());
        const before = result.current.item.state;

        let answer: unknown;
        act(() => {
            answer = result.current.item.edit({ code: 'zeta', enabled: true });
        });

        assert.deepEqual(answer, { status: 'refused', reason: 'unknown_row' });
        assert.equal(result.current.item.state, before);
    });

    it('answers each of two edits in one turn from the state the first left', () => {
        const { result } = bind(withItem());
        const answers: unknown[] = [];
        act(() => {
            answers.push(result.current.item.edit({ code: 'alpha', enabled: false }));
            answers.push(result.current.item.edit({ code: 'beta', enabled: true }));
        });

        assert.deepEqual(answers, [{ status: 'applied' }, { status: 'applied' }]);
        assert.deepEqual([...result.current.item.state.edits], [['alpha', false], ['beta', true]]);
    });

    it('reports the item\'s issues, pending or not', () => {
        const { result } = bind(withItem());
        assert.deepEqual(result.current.item.issues.map((issue) => issue.row), ['beta']);

        act(() => void result.current.item.edit({ code: 'alpha', enabled: false }));
        assert.deepEqual(result.current.item.issues.map((issue) => issue.row), ['alpha', 'beta']);
    });

    it('fails loudly at render for an item the page does not hold, naming it', () => {
        const absent = rowsItem(itemId('absent_item'));
        assert.throws(
            () => renderHook(() => useDraftItem(absent), { wrapper: providerFor(createTestRuntime()) }),
            (error: unknown) => error instanceof Error && error.name === 'UnknownDraftItemError'
                && error.message.includes('absent_item'),
        );
    });

    it('answers locked while a save is in flight, and changes nothing', async () => {
        const answer = deferred<SaveResponse>();
        const runtime = withItem({ settings: recordingSettings(() => answer.promise) });
        const { result } = bind(runtime);
        act(() => result.current.shop.set('Renamed'));
        act(() => result.current.save.save());
        await act(settle);

        let edit: unknown;
        act(() => {
            edit = result.current.item.edit({ code: 'beta', enabled: true });
        });
        assert.deepEqual(edit, { status: 'locked' });
        assert.equal(result.current.item.pending, false);
        await act(async () => {
            answer.resolve(await savedAll());
            await settle();
        });
    });
});

describe('an item issue on a step', () => {
    it('holds the step at Continue and marks it as needing attention, until the item is fixed', () => {
        const { result } = bind(withItem(), 'display');
        assert.deepEqual(result.current.navigation.itemIssues.map((issue) => issue.row), ['beta']);
        assert.equal(result.current.navigation.current.attention, true);

        act(() => result.current.navigation.continue());
        assert.equal(result.current.navigation.current.step.id, 'display', 'held back');
        assert.equal(result.current.navigation.steps[0]?.attention, false, 'another step is not concerned');

        act(() => void result.current.item.edit({ code: 'beta', enabled: true }));
        act(() => result.current.navigation.continue());
        assert.equal(result.current.navigation.current.step.id, 'remote');
    });

    it('blocks Save all only while the item is pending', async () => {
        const settings = recordingSettings(savedAll);
        const transports = recordingTransports(() => Promise.resolve({ rows: [], refused: [] }));
        const { result } = bind(withItem({ settings, itemTransports: transports.transports }));
        const blockers = (): readonly StepBlocker[] => result.current.save.blockers;
        act(() => result.current.shop.set('Renamed'));
        assert.deepEqual(blockers(), [], 'an untouched item never blocks');

        act(() => void result.current.item.edit({ code: 'alpha', enabled: false }));
        const [blocker] = blockers();
        assert.equal(blockers().length, 1);
        assert.ok(blocker !== undefined && blocker.kind === 'item');
        assert.deepEqual([blocker.item, blocker.step.id, blocker.number], ['test_item', 'display', 2]);
        assert.deepEqual(blocker.issues.map((issue) => issue.row), ['alpha', 'beta']);

        act(() => result.current.save.save());
        await act(settle);
        assert.deepEqual([settings.calls.length, transports.calls.length], [0, 0], 'nothing is sent while it blocks');

        act(() => void result.current.item.edit({ code: 'alpha', enabled: true }));
        act(() => void result.current.item.edit({ code: 'beta', enabled: true }));
        assert.deepEqual(blockers(), []);
        act(() => result.current.save.save());
        await act(settle);
        assert.deepEqual([settings.calls.length, transports.calls.length], [1, 1]);
    });
});
