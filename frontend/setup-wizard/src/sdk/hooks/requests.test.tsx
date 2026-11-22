/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { act, cleanup, renderHook } from '@testing-library/preact';
import {
    ContractError,
    itemRowId,
    RequestError,
    settingRowId,
    useDraftItem,
    useLatestRequest,
    useLeaveGuard,
    useSave,
    useSetting,
    useWizard,
    type Remote,
    type SaveResponse,
} from '@hryvinskyi/admin-setup-wizard';
import { rowsItem } from '../../test/fake-items.ts';
import {
    deferred,
    recordingLogger,
    recordingNavigator,
    recordingSettings,
    recordingTransports,
    settle,
    type Deferred,
} from '../../test/fakes.ts';
import { itemId, key, scope, snapshotOf } from '../../test/fixtures/ids.ts';
import { multiScopePageConfig } from '../../test/fixtures/page-config.ts';
import { multiScopeState, withChanges } from '../../test/fixtures/wire-state.ts';
import { createTestRuntime, providerFor } from '../../test/wizard-harness.tsx';

afterEach(cleanup);

const TEST_ITEM = rowsItem(itemId('test_item'));

describe('useSave', () => {
    function bindSave() {
        const answers: Deferred<SaveResponse>[] = [];
        const settings = recordingSettings((_request, signal) => {
            const answer = deferred<SaveResponse>();
            answers.push(answer);
            signal.addEventListener('abort', () => answer.reject(signal.reason));
            return answer.promise;
        });
        const transports = recordingTransports(() => Promise.resolve({
            rows: [{ code: 'alpha', enabled: false }, { code: 'beta', enabled: false }],
            refused: [],
        }));
        const logger = recordingLogger();
        const runtime = createTestRuntime(multiScopePageConfig, {
            settings,
            itemTransports: transports.transports,
            logger,
            plugins: [(sdk) => sdk.registerDraftItem(TEST_ITEM)],
        });
        const rendered = renderHook(
            () => ({
                save: useSave(),
                shop: useSetting(key('shop_name')),
                item: useDraftItem(TEST_ITEM),
                wizard: useWizard(),
            }),
            { wrapper: providerFor(runtime) },
        );
        return { ...rendered, settings, transports, answers, logger };
    }

    const renamed = withChanges(multiScopeState, [{ scope: 'default', key: 'shop_name', op: 'set', value: 'Renamed' }]);
    const savedShop = (): SaveResponse => ({
        results: [{ scope: scope('default'), key: key('shop_name'), status: 'saved' }],
        snapshot: snapshotOf(renamed),
    });

    it('sends one request for a double click, then each pending item, and reports every row', async () => {
        const { result, settings, transports, answers } = bindSave();
        act(() => result.current.shop.set('Renamed'));
        act(() => void result.current.item.edit({ code: 'alpha', enabled: false }));
        act(() => {
            result.current.save.save();
            result.current.save.save();
        });
        await act(settle);

        assert.equal(settings.calls.length, 1);
        assert.deepEqual(result.current.save.status, { status: 'saving' });
        await act(async () => {
            answers[0]?.resolve(savedShop());
            await settle();
            await settle();
        });

        assert.equal(transports.calls.length, 1, 'the item went out after the settings');
        assert.equal(result.current.save.status.status, 'saved');
        const shopRow = settingRowId(scope('default'), key('shop_name'));
        assert.deepEqual(result.current.save.outcomeOf(shopRow), { kind: 'saved' });
        assert.deepEqual(result.current.save.outcomeOf(itemRowId(itemId('test_item'), 'alpha')), { kind: 'saved' });
        assert.equal(result.current.save.outcomeOf('nothing'), null);
        assert.equal(result.current.wizard.dirty, false);
    });

    it('sends nothing when nothing is pending', async () => {
        const { result, settings } = bindSave();
        act(() => result.current.save.save());
        await act(settle);

        assert.deepEqual([settings.calls.length, result.current.save.status], [0, { status: 'idle' }]);
    });

    it('keeps every change when the request fails, never repeats it, and sends it again on request', async () => {
        const { result, settings, answers, logger } = bindSave();
        act(() => result.current.shop.set('Renamed'));
        act(() => result.current.save.save());
        await act(async () => {
            await settle();
            answers[0]?.reject(new RequestError('timeout'));
            await settle();
        });

        assert.equal(result.current.save.status.status, 'failed');
        assert.deepEqual(
            result.current.save.outcomeOf(settingRowId(scope('default'), key('shop_name'))),
            { kind: 'failed', failure: { kind: 'timeout', reason: null } },
        );
        assert.equal(result.current.wizard.dirty, true);
        assert.equal(settings.calls.length, 1, 'never repeated on its own');
        assert.deepEqual(logger.errors, [], 'a request failure is shown, not logged');

        act(() => result.current.save.save());
        await act(settle);
        assert.equal(settings.calls.length, 2, 'sent again on request');
    });

    it('logs an answer of the wrong shape, and shows it as a failure', async () => {
        const { result, answers, logger } = bindSave();
        act(() => result.current.shop.set('Renamed'));
        act(() => result.current.save.save());
        await act(async () => {
            await settle();
            answers[0]?.reject(new ContractError('$.results', 'an array'));
            await settle();
        });

        assert.equal(result.current.save.status.status, 'failed');
        assert.deepEqual(logger.errors.map((entry) => entry.message), ['Saving the wizard failed']);
    });

    it('aborts the save in flight when the page goes away', async () => {
        const { result, answers, unmount } = bindSave();
        act(() => result.current.shop.set('Renamed'));
        act(() => result.current.save.save());
        await act(settle);
        const answer = answers[0];
        unmount();

        await assert.rejects(answer?.promise ?? Promise.resolve(), { name: 'AbortError' });
    });
});

describe('useLeaveGuard', () => {
    function bindGuard(dirty: boolean, answer: boolean) {
        const navigator = recordingNavigator(answer);
        const rendered = renderHook(({ unsaved }: { unsaved: boolean }) => useLeaveGuard(unsaved), {
            wrapper: providerFor(createTestRuntime(multiScopePageConfig, { navigator })),
            initialProps: { unsaved: dirty },
        });
        return { ...rendered, navigator };
    }

    const unload = (): Event => {
        const event = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(event);
        return event;
    };

    it('lets the browser ask before unloading only while there are unsaved changes', () => {
        const { rerender } = bindGuard(true, true);
        assert.equal(unload().defaultPrevented, true);

        rerender({ unsaved: false });
        assert.equal(unload().defaultPrevented, false);
    });

    it('asks before an in-app link leaves unsaved changes, and goes only when the person agrees', () => {
        const refused = bindGuard(true, false);
        act(() => refused.result.current.leave('https://admin.test/close/'));
        assert.deepEqual([refused.navigator.asked, refused.navigator.visited], [['frame.leave.confirm'], []]);
        cleanup();

        const agreed = bindGuard(true, true);
        act(() => agreed.result.current.leave('https://admin.test/close/'));
        assert.deepEqual(agreed.navigator.visited, ['https://admin.test/close/']);
        assert.equal(unload().defaultPrevented, false, 'the browser does not ask a second time');
    });

    it('leaves without asking when nothing is unsaved', () => {
        const { result, navigator } = bindGuard(false, false);
        act(() => result.current.leave('https://admin.test/advanced/'));

        assert.deepEqual([navigator.asked, navigator.visited], [[], ['https://admin.test/advanced/']]);
    });
});

describe('useLatestRequest', () => {
    interface Call {
        readonly input: number;
        readonly signal: AbortSignal;
        readonly answer: Deferred<string>;
    }

    function bindLatest(logger = recordingLogger()) {
        const calls: Call[] = [];
        const run = (input: number, signal: AbortSignal): Promise<string> => {
            const answer = deferred<string>();
            calls.push({ input, signal, answer });
            return answer.promise;
        };
        const rendered = renderHook<Remote<string>, { input: number | null }>(
            ({ input }) => useLatestRequest({
                input,
                key: input === null ? null : String(input),
                run,
                debounceMs: 0,
                logger,
                label: 'lookup',
            }),
            { initialProps: { input: 1 } },
        );
        return { ...rendered, calls, logger };
    }

    it('shows only the newest answer when two requests overlap, aborting the older', async () => {
        const { result, rerender, calls } = bindLatest();
        await act(settle);
        rerender({ input: 2 });
        await act(settle);
        const [older, newer] = calls;
        assert.ok(older && newer);
        assert.equal(older.signal.aborted, true);

        await act(async () => {
            newer.answer.resolve('two');
            await settle();
            older.answer.resolve('one');
            await settle();
        });

        assert.deepEqual(result.current, { status: 'loaded', data: 'two' });
    });

    it('asks nothing without an input, and logs only what is not a request failure', async () => {
        const { result, rerender, calls, logger } = bindLatest();
        await act(settle);
        await act(async () => {
            calls[0]?.answer.reject(new RequestError('network'));
            await settle();
        });
        assert.deepEqual(result.current, { status: 'failed', failure: { kind: 'network', reason: null } });
        assert.equal(logger.errors.length, 0);

        rerender({ input: 3 });
        await act(settle);
        await act(async () => {
            calls[1]?.answer.reject(new TypeError('bug'));
            await settle();
        });
        assert.deepEqual(logger.errors.map((entry) => entry.message), ['lookup failed']);

        rerender({ input: null });
        await act(settle);
        assert.deepEqual([result.current, calls.length], [{ status: 'idle' }, 2]);
    });
});
