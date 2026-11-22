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
import type { ItemEndpoints, ItemTransports, SettingsGateway } from '../application/ports.ts';
import type { SessionEndpoints, SessionReader } from '../application/session.ts';
import type { DraftItemId } from '../domain/draft-item.ts';
import { type JsonClient } from '@hryvinskyi/admin-ui';
export declare const SAVE_DEADLINE_MS = 60000;
export declare const READ_DEADLINE_MS = 10000;
/** An item asked for an endpoint the session does not list for it: its provider gave none the server could use. */
export declare class MissingEndpointError extends Error {
    readonly item: string;
    readonly endpoint: string;
    constructor(item: string, endpoint: string);
}
/**
 * Whether a thrown value is a missing endpoint. Matched by name and shape rather than `instanceof`: the frame and each
 * step plug-in are separate bundles, so a class from one is not the class another sees.
 */
export declare function isMissingEndpointError(error: unknown): error is MissingEndpointError;
export declare function createSettingsGateway(endpoints: () => SessionEndpoints, client: JsonClient): SettingsGateway;
/** Each item's endpoints, addressed by the names its provider gave them. A POST to an item is a save. */
export declare function createItemTransports(endpoints: () => SessionEndpoints, client: JsonClient): ItemTransports;
/**
 * Each item's other endpoints, for its step's own calls: a read deadline, the caller's signal, the address read from
 * the session at the moment of each call. An unknown name rejects with `MissingEndpointError` and sends nothing.
 */
export declare function createItemEndpoints(endpoints: () => SessionEndpoints, client: JsonClient): (item: DraftItemId) => ItemEndpoints;
/** Reads the session values valid now from the session endpoint, which needs no secret key. */
export declare function createSessionReader(client: JsonClient): SessionReader;
