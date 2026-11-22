/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createSessionSource, type Session } from '../application/session.ts';
import type { SaveRequest } from '../domain/diff.ts';
import { itemId, scope } from '../test/fixtures/ids.ts';
import { multiScopeState } from '../test/fixtures/wire-state.ts';
import { ContractError } from '@hryvinskyi/admin-ui';
import {
    createItemTransports,
    createSessionReader,
    createSettingsGateway,
    MissingEndpointError,
    READ_DEADLINE_MS,
    SAVE_DEADLINE_MS,
} from './http-gateway.ts';
import { createJsonClient, type HttpResponse, type JsonClient, type JsonRequestOptions } from '@hryvinskyi/admin-ui';

interface ClientCall {
    readonly method: 'GET' | 'POST';
    readonly url: string;
    readonly body: unknown;
    readonly options: JsonRequestOptions;
}

function recordingClient(answer: unknown): { client: JsonClient; calls: ClientCall[] } {
    const calls: ClientCall[] = [];
    return {
        calls,
        client: {
            get: (url, options) => {
                calls.push({ method: 'GET', url, body: null, options });
                return Promise.resolve(answer);
            },
            post: (url, body, options) => {
                calls.push({ method: 'POST', url, body, options });
                return Promise.resolve(answer);
            },
        },
    };
}

const sessionWith = (formKey: string, suffix: string): Session => ({
    formKey,
    endpoints: {
        save: `https://admin.test/wizard/save/id/test/key/${suffix}/`,
        session: 'https://admin.test/wizard/session/id/test/',
        items: new Map([[itemId('test_item'), new Map([['save', `https://admin.test/rows/save/key/${suffix}/`]])]]),
    },
    links: { advanced: new Map(), close: new Map() },
});

const wireSession = (formKey: string, suffix: string): unknown => ({
    formKey,
    endpoints: {
        save: `https://admin.test/wizard/save/id/test/key/${suffix}/`,
        session: 'https://admin.test/wizard/session/id/test/',
        items: { test_item: { save: `https://admin.test/rows/save/key/${suffix}/` } },
    },
    links: { advanced: { default: 'https://admin.test/config/' }, close: { default: 'https://admin.test/close/' } },
});

const signal = new AbortController().signal;
const request: SaveRequest = { changes: [{ scope: 'default', key: 'notify_admin', op: 'set', value: false }] };

describe('settings gateway', () => {
    it('saves through the save endpoint with the long deadline, and parses the answer against the request', async () => {
        const session = sessionWith('fk', 'one');
        const { client, calls } = recordingClient({
            results: [{ scope: 'default', key: 'notify_admin', status: 'saved' }],
            state: multiScopeState,
        });
        const response = await createSettingsGateway(() => session.endpoints, client).save(request, signal);

        assert.deepEqual(calls.map((call) => [call.method, call.url, call.body, call.options.timeoutMs]), [
            ['POST', session.endpoints.save, request, SAVE_DEADLINE_MS],
        ]);
        assert.equal(calls[0]?.options.signal, signal);
        assert.deepEqual(response.results, [{ scope: 'default', key: 'notify_admin', status: 'saved' }]);
        assert.ok(response.snapshot.tree.has(scope('store:3')));
    });

    it('reads the endpoint for every request, so a renewed address applies to the next one', async () => {
        let session = sessionWith('fk', 'old');
        const { client, calls } = recordingClient({ results: [{ scope: 'default', key: 'notify_admin', status: 'saved' }], state: multiScopeState });
        const gateway = createSettingsGateway(() => session.endpoints, client);
        await gateway.save(request, signal);
        session = sessionWith('fk', 'new');
        await gateway.save(request, signal);

        assert.deepEqual(calls.map((call) => call.url), [
            'https://admin.test/wizard/save/id/test/key/old/',
            'https://admin.test/wizard/save/id/test/key/new/',
        ]);
    });

    it('refuses an answer of the wrong shape with a contract error naming the path', async () => {
        const { client } = recordingClient({ results: [], state: multiScopeState });

        await assert.rejects(
            createSettingsGateway(() => sessionWith('fk', 'one').endpoints, client).save(request, signal),
            (error: unknown) => error instanceof ContractError && error.path === '$.results',
        );
    });
});

describe('item transports', () => {
    it('posts to the item\'s own endpoint by name, with the long deadline, and hands back the answer unparsed', async () => {
        const session = sessionWith('fk', 'one');
        const { client, calls } = recordingClient({ anything: true });
        const answer = await createItemTransports(() => session.endpoints, client)(itemId('test_item'))
            .post('save', { rows: [] }, signal);

        assert.deepEqual(answer, { anything: true });
        assert.deepEqual(calls.map((call) => [call.method, call.url, call.body, call.options.timeoutMs]), [
            ['POST', 'https://admin.test/rows/save/key/one/', { rows: [] }, SAVE_DEADLINE_MS],
        ]);
    });

    it('refuses an endpoint the session does not list, sending nothing', async () => {
        const { client, calls } = recordingClient({});
        const transports = createItemTransports(() => sessionWith('fk', 'one').endpoints, client);

        await assert.rejects(transports(itemId('test_item')).post('delete', {}, signal), MissingEndpointError);
        await assert.rejects(transports(itemId('other_item')).post('save', {}, signal), MissingEndpointError);
        assert.equal(calls.length, 0);
    });
});

describe('session reader', () => {
    it('reads the session endpoint with the short deadline and parses its answer', async () => {
        const { client, calls } = recordingClient(wireSession('renewed', 'two'));
        const renewed = await createSessionReader(client)(sessionWith('fk', 'one'), signal);

        assert.deepEqual(calls.map((call) => [call.method, call.url, call.options.timeoutMs]), [
            ['GET', 'https://admin.test/wizard/session/id/test/', READ_DEADLINE_MS],
        ]);
        assert.equal(renewed.formKey, 'renewed');
        assert.equal(renewed.endpoints.items.get(itemId('test_item'))?.get('save'), 'https://admin.test/rows/save/key/two/');
    });
});

describe('a renewed session over the real client', () => {
    it('signs the next item save with the new form key and sends it to the new address', async () => {
        const urls: string[] = [];
        const respond = (body: unknown): HttpResponse => ({ status: 200, redirected: false, text: () => Promise.resolve(JSON.stringify(body)) });
        // The client signs every request with the session's form key, and the session is renewed through the client.
        const client = createJsonClient({
            formKey: () => source.current().formKey,
            baseUrl: 'https://admin.test/',
            fetch: (url) => {
                urls.push(url);
                return Promise.resolve(respond(url.includes('/session/') ? wireSession('new-key', 'new') : { stored: true }));
            },
        });
        const source = createSessionSource(sessionWith('old-key', 'old'), createSessionReader(client));
        const transport = createItemTransports(() => source.current().endpoints, client)(itemId('test_item'));

        await transport.post('save', {}, signal);
        await source.refresh(signal);
        await transport.post('save', {}, signal);

        assert.deepEqual(urls, [
            'https://admin.test/rows/save/key/old/?isAjax=true&form_key=old-key',
            'https://admin.test/wizard/session/id/test/?isAjax=true',
            'https://admin.test/rows/save/key/new/?isAjax=true&form_key=new-key',
        ]);
    });
});
