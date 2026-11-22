/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The wizard's endpoints over the JSON client, with the deadline each call class gets. A settings save writes one
 * configuration save per scope and an item's save may write many rows, so both may take a while; reading the
 * session is quick.
 *
 * Addresses are read from the current session for every request, so addresses renewed with the session apply to
 * the next request.
 */
import type {
    ItemEndpoints,
    ItemRequestOptions,
    ItemTransport,
    ItemTransports,
    SettingsGateway,
} from '../application/ports.ts';
import type { SaveResponse } from '../application/responses.ts';
import type { Session, SessionEndpoints, SessionReader } from '../application/session.ts';
import type { SaveRequest } from '../domain/diff.ts';
import type { DraftItemId } from '../domain/draft-item.ts';
import { parseSaveResponse, parseSession } from './contract.ts';
import { DEFAULT_DEADLINE_MS, type JsonClient, type JsonRequestOptions } from '@hryvinskyi/admin-ui';

export const SAVE_DEADLINE_MS = 60_000;
export const READ_DEADLINE_MS = DEFAULT_DEADLINE_MS;

/** An item asked for an endpoint the session does not list for it: its provider gave none the server could use. */
export class MissingEndpointError extends Error {
    readonly item: string;
    readonly endpoint: string;

    constructor(item: string, endpoint: string) {
        super(`The draft item ${item} has no endpoint named ${endpoint}`);
        this.name = 'MissingEndpointError';
        this.item = item;
        this.endpoint = endpoint;
    }
}

/**
 * Whether a thrown value is a missing endpoint. Matched by name and shape rather than `instanceof`: the frame and each
 * step plug-in are separate bundles, so a class from one is not the class another sees.
 */
export function isMissingEndpointError(error: unknown): error is MissingEndpointError {
    return error instanceof Error
        && error.name === 'MissingEndpointError'
        && typeof Reflect.get(error, 'item') === 'string'
        && typeof Reflect.get(error, 'endpoint') === 'string';
}

/** The address of one item endpoint in the session valid now. @throws MissingEndpointError */
function addressOf(endpoints: SessionEndpoints, item: DraftItemId, endpoint: string): string {
    const address = endpoints.items.get(item)?.get(endpoint);
    if (address === undefined) {
        throw new MissingEndpointError(item, endpoint);
    }
    return address;
}

export function createSettingsGateway(endpoints: () => SessionEndpoints, client: JsonClient): SettingsGateway {
    return Object.freeze({
        save: async (request: SaveRequest, signal: AbortSignal): Promise<SaveResponse> => parseSaveResponse(
            await client.post(endpoints().save, request, { signal, timeoutMs: SAVE_DEADLINE_MS }),
            request,
        ),
    });
}

/** Each item's endpoints, addressed by the names its provider gave them. A POST to an item is a save. */
export function createItemTransports(endpoints: () => SessionEndpoints, client: JsonClient): ItemTransports {
    return (item: DraftItemId): ItemTransport => Object.freeze({
        post: async (endpoint: string, body: unknown, signal: AbortSignal): Promise<unknown> => {
            const address = addressOf(endpoints(), item, endpoint);
            return client.post(address, body, { signal, timeoutMs: SAVE_DEADLINE_MS });
        },
    });
}

/**
 * Each item's other endpoints, for its step's own calls: a read deadline, the caller's signal, the address read from
 * the session at the moment of each call. An unknown name rejects with `MissingEndpointError` and sends nothing.
 */
export function createItemEndpoints(
    endpoints: () => SessionEndpoints,
    client: JsonClient,
): (item: DraftItemId) => ItemEndpoints {
    const request = (options: ItemRequestOptions): JsonRequestOptions => ({
        signal: options.signal,
        timeoutMs: READ_DEADLINE_MS,
        ...(options.query === undefined ? {} : { query: options.query }),
    });
    return (item: DraftItemId): ItemEndpoints => Object.freeze({
        get: async (endpoint: string, options: ItemRequestOptions): Promise<unknown> =>
            client.get(addressOf(endpoints(), item, endpoint), request(options)),
        post: async (endpoint: string, body: unknown, options: ItemRequestOptions): Promise<unknown> =>
            client.post(addressOf(endpoints(), item, endpoint), body, request(options)),
    });
}

/** Reads the session values valid now from the session endpoint, which needs no secret key. */
export function createSessionReader(client: JsonClient): SessionReader {
    return async (current: Session, signal: AbortSignal): Promise<Session> =>
        parseSession(await client.get(current.endpoints.session, { signal, timeoutMs: READ_DEADLINE_MS }));
}
