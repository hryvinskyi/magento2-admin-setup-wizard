/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * What the wizard's use cases need from the outside world. Adapters implement these; the composition root wires
 * them; tests pass fakes.
 *
 * Every request method takes the caller's signal and rejects with the signal's reason once it is aborted; any other
 * failure is a `RequestError` (or a contract error when the answer has the wrong shape). Nothing behind a port
 * retries: a request is sent once.
 */
import type { SaveRequest } from '../domain/diff.ts';
import type { DraftItemId } from '../domain/draft-item.ts';
import type { SaveResponse } from './responses.ts';

/** The wizard's own settings endpoint. */
export interface SettingsGateway {
    save(request: SaveRequest, signal: AbortSignal): Promise<SaveResponse>;
}

/**
 * One item's own endpoints, named as the item's provider named them on the server (`save`, …). The answer is
 * `unknown`: the item parses it.
 */
export interface ItemTransport {
    post(endpoint: string, body: unknown, signal: AbortSignal): Promise<unknown>;
}

/** The transport of each item. */
export type ItemTransports = (item: DraftItemId) => ItemTransport;

/** What a request to one of an item's endpoints carries besides its body. */
export interface ItemRequestOptions {
    readonly signal: AbortSignal;
    /** Query parameters added to the address. */
    readonly query?: Readonly<Record<string, string>>;
}

/**
 * The endpoints of one item besides its save (a test, a lookup), called by the item's step while the person works,
 * by the names its provider gave them on the server. Each address is the one the session holds at the moment of the
 * call. The answer is `unknown`: the step parses it.
 */
export interface ItemEndpoints {
    get(endpoint: string, options: ItemRequestOptions): Promise<unknown>;
    post(endpoint: string, body: unknown, options: ItemRequestOptions): Promise<unknown>;
}

/** Asks the server for a fresh form key and fresh addresses once the session has expired. */
export interface SessionRenewal {
    refresh(signal: AbortSignal): Promise<unknown>;
}

/** Leaving the page. */
export interface Navigator {
    go(url: string): void;
    /** Asks the person to confirm leaving with unsaved changes; true to leave. */
    confirmLeave(text: string): boolean;
}

/** Where details for developers go; a person never reads them. */
export interface Logger {
    error(message: string, detail?: unknown): void;
}
