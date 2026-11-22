/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * An item's own endpoints through the real JSON client over a fake network: the address of each call is the one the
 * session holds at that moment, so a renewal reaches even an endpoints object a component took before it.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { act, cleanup, renderHook } from '@testing-library/preact';
import { isMissingEndpointError, useItemEndpoints, useSession } from '@hryvinskyi/admin-setup-wizard';
import { rowsItem } from '../../test/fake-items.ts';
import { recordingFetch, settle, type FetchCall } from '../../test/fakes.ts';
import { itemId } from '../../test/fixtures/ids.ts';
import { address, FORM_KEY, multiScopePageConfig, sessionValues } from '../../test/fixtures/page-config.ts';
import { createTestRuntime, providerFor } from '../../test/wizard-harness.tsx';

afterEach(cleanup);

const TEST_ITEM = rowsItem(itemId('test_item'));

function bind() {
    const network = recordingFetch();
    const runtime = createTestRuntime(multiScopePageConfig, { fetch: network.fetch });
    const rendered = renderHook(
        () => ({ endpoints: useItemEndpoints(TEST_ITEM), session: useSession() }),
        { wrapper: providerFor(runtime) },
    );
    return { ...rendered, network };
}

const lastCall = (calls: readonly FetchCall[]): FetchCall => {
    const call = calls.at(-1);
    assert.ok(call !== undefined, 'a request went out');
    return call;
};

const target = (call: FetchCall): string => `${call.url.origin}${call.url.pathname}`;

describe('useItemEndpoints', () => {
    it('sends a GET or a POST to an endpoint by name, by the wizard\'s request rules', async () => {
        const { result, network } = bind();
        const signal = new AbortController().signal;

        const read = result.current.endpoints.get('lookup', { signal, query: { term: 'alp' } });
        const get = lastCall(network.calls);
        assert.equal(target(get), address('item/lookup'));
        const query = get.url.searchParams;
        assert.deepEqual([get.init.method, query.get('term'), query.get('isAjax')], ['GET', 'alp', 'true']);
        get.answer(200, { found: ['alpha'] });
        assert.deepEqual(await read, { found: ['alpha'] });

        const write = result.current.endpoints.post('lookup', { code: 'alpha' }, { signal });
        const post = lastCall(network.calls);
        assert.deepEqual([post.init.method, post.url.searchParams.get('form_key')], ['POST', FORM_KEY]);
        assert.deepEqual(JSON.parse(String(post.init.body)), { code: 'alpha' });
        post.answer(200, { ok: true });
        assert.deepEqual(await write, { ok: true });
    });

    it('reads the address from the session renewed since, never from one it kept', async () => {
        const { result, network } = bind();
        const endpoints = result.current.endpoints;
        const renewed = act(async () => {
            await result.current.session.renew();
        });
        await act(settle);
        lastCall(network.calls).answer(200, sessionValues('second', 'renewed-key'));
        await renewed;

        const write = endpoints.post('lookup', {}, { signal: new AbortController().signal });
        const post = lastCall(network.calls);
        assert.equal(target(post), address('item/lookup', 'second'));
        assert.equal(post.url.searchParams.get('form_key'), 'renewed-key');
        post.answer(200, {});
        await write;
    });

    it('rejects a name the item\'s provider gave no endpoint, and sends nothing', async () => {
        const { result, network } = bind();

        await assert.rejects(
            result.current.endpoints.get('nowhere', { signal: new AbortController().signal }),
            (error: unknown) => isMissingEndpointError(error)
                && error.item === 'test_item'
                && error.endpoint === 'nowhere',
        );
        assert.equal(network.calls.length, 0);
    });
});
