/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * Recovering from an ended admin session, through the real JSON client and gateways over a fake network: the save is
 * answered as expired, the page asks the session endpoint once for fresh values, and the person's next save goes out
 * with the renewed form key to the renewed address; the page's links follow.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { act, cleanup, renderHook } from '@testing-library/preact';
import { usePageLinks, useSave, useSession, useSetting, useWizard } from '@hryvinskyi/admin-setup-wizard';
import { recordingFetch, settle, type FetchCall } from '../test/fakes.ts';
import { key } from '../test/fixtures/ids.ts';
import { address, FORM_KEY, multiScopePageConfig, sessionValues } from '../test/fixtures/page-config.ts';
import { multiScopeState } from '../test/fixtures/wire-state.ts';
import { createTestRuntime, providerFor } from '../test/wizard-harness.tsx';

afterEach(cleanup);

const EXPIRED = { ajaxExpired: 1, ajaxRedirect: 'https://admin.test/admin/' };

function mount() {
    const network = recordingFetch();
    const runtime = createTestRuntime(multiScopePageConfig, { fetch: network.fetch });
    const rendered = renderHook(
        () => ({
            save: useSave(),
            shop: useSetting(key('shop_name')),
            session: useSession(),
            links: usePageLinks(),
            wizard: useWizard(),
        }),
        { wrapper: providerFor(runtime) },
    );
    return { ...rendered, network };
}

async function answer(call: FetchCall | undefined, status: number, body: unknown): Promise<void> {
    assert.ok(call !== undefined, 'a request is waiting for its answer');
    await act(async () => {
        call.answer(status, body);
        await settle();
        await settle();
    });
}

const target = (call: FetchCall | undefined): string =>
    (call === undefined ? '' : `${call.url.origin}${call.url.pathname}`);

describe('an ended admin session', () => {
    it('is renewed once by the save that found it, and the next save goes out with the renewed values', async () => {
        const { result, network } = mount();
        act(() => result.current.shop.set('Renamed'));
        act(() => result.current.save.save());
        await act(settle);
        const first = network.calls[0];
        assert.equal(first?.url.searchParams.get('form_key'), FORM_KEY);
        await answer(first, 200, EXPIRED);

        const renewal = network.calls[1];
        assert.equal(target(renewal), 'https://admin.test/admin/wizard/session/id/test_wizard/');
        assert.equal(renewal?.init.method, 'GET');
        await answer(renewal, 200, sessionValues('second', 'renewed-key'));

        assert.equal(network.calls.length, 2, 'the expired save is not repeated on its own');
        const status = result.current.save.status;
        assert.ok(status.status === 'failed');
        assert.equal(status.report.session, 'renewed');
        assert.deepEqual([result.current.wizard.dirty, result.current.session.revision], [true, 1]);
        assert.equal(result.current.links.close, address('dashboard', 'second'), 'the links are the renewed ones');

        act(() => result.current.save.save());
        await act(settle);
        const retried = network.calls[2];
        assert.equal(target(retried), address('wizard/save', 'second'));
        assert.equal(retried?.url.searchParams.get('form_key'), 'renewed-key');
        assert.deepEqual(JSON.parse(String(retried?.init.body)), {
            changes: [{ scope: 'default', key: 'shop_name', op: 'set', value: 'Renamed' }],
        });
        await answer(retried, 200, {
            results: [{ scope: 'default', key: 'shop_name', status: 'saved' }],
            state: multiScopeState,
        });
        assert.equal(result.current.save.status.status, 'saved');
        assert.equal(result.current.wizard.dirty, false);
    });

    it('keeps every change and the old values while the session is still not valid', async () => {
        const { result, network } = mount();
        act(() => result.current.shop.set('Renamed'));
        act(() => result.current.save.save());
        await act(settle);
        await answer(network.calls[0], 200, EXPIRED);
        await answer(network.calls[1], 200, EXPIRED);

        const status = result.current.save.status;
        assert.ok(status.status === 'failed');
        assert.equal(status.report.session, 'failed');
        assert.equal(network.calls.length, 2, 'nothing more is sent with a session that is still not valid');
        assert.deepEqual([result.current.wizard.dirty, result.current.session.revision], [true, 0]);

        let renewed: boolean | undefined;
        const asked = act(async () => {
            renewed = await result.current.session.renew();
        });
        await act(settle);
        await answer(network.calls[2], 200, sessionValues('third', 'third-key'));
        await asked;
        assert.equal(renewed, true, 'the person can renew it from the page');
        assert.equal(result.current.links.close, address('dashboard', 'third'));
    });
});
