/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * Fakes of the wizard's ports for tests at every level. Each records its calls and answers through a function the
 * test gives it, so a test decides what the server says to each call, in which order, and what it throws.
 */
import type { HttpResponse } from '@hryvinskyi/admin-ui';
import type { ItemTransports, Logger, Navigator, SessionRenewal, SettingsGateway } from '../application/ports.ts';
import type { SaveResponse } from '../application/responses.ts';
import type { SaveRequest } from '../domain/diff.ts';
import type { DraftItemId } from '../domain/draft-item.ts';

export interface Deferred<T> {
    readonly promise: Promise<T>;
    resolve(value: T): void;
    reject(error: unknown): void;
}

export function deferred<T>(): Deferred<T> {
    let resolve: (value: T) => void = () => undefined;
    let reject: (error: unknown) => void = () => undefined;
    const promise = new Promise<T>((onResolve, onReject) => {
        resolve = onResolve;
        reject = onReject;
    });
    return { promise, resolve, reject };
}

/** One call a fake received, in the order calls arrived across every fake sharing the same log. */
export type CallRecord =
    | { readonly to: 'settings'; readonly request: SaveRequest }
    | { readonly to: 'item'; readonly item: DraftItemId; readonly endpoint: string; readonly body: unknown }
    | { readonly to: 'session' };

export interface RecordingSettings extends SettingsGateway {
    readonly calls: SaveRequest[];
}

export function recordingSettings(
    answer: (request: SaveRequest, signal: AbortSignal) => Promise<SaveResponse>,
    log: CallRecord[] = [],
): RecordingSettings {
    const calls: SaveRequest[] = [];
    return {
        calls,
        save: (request, signal) => {
            calls.push(request);
            log.push({ to: 'settings', request });
            return answer(request, signal);
        },
    };
}

export interface ItemCall {
    readonly item: DraftItemId;
    readonly endpoint: string;
    readonly body: unknown;
}

export interface RecordingTransports {
    readonly calls: ItemCall[];
    readonly transports: ItemTransports;
}

export function recordingTransports(
    answer: (call: ItemCall, signal: AbortSignal) => Promise<unknown>,
    log: CallRecord[] = [],
): RecordingTransports {
    const calls: ItemCall[] = [];
    return {
        calls,
        transports: (item) => ({
            post: (endpoint, body, signal) => {
                const call = { item, endpoint, body };
                calls.push(call);
                log.push({ to: 'item', ...call });
                return answer(call, signal);
            },
        }),
    };
}

export interface RecordingSession extends SessionRenewal {
    readonly refreshes: number;
}

export function recordingSession(
    answer: () => Promise<void> = () => Promise.resolve(),
    log: CallRecord[] = [],
): RecordingSession {
    let refreshes = 0;
    return {
        get refreshes(): number {
            return refreshes;
        },
        refresh: () => {
            refreshes++;
            log.push({ to: 'session' });
            return answer();
        },
    };
}

export interface RecordingNavigator extends Navigator {
    readonly visited: string[];
    readonly asked: string[];
    /** What the next confirmations answer. */
    answer: boolean;
}

export function recordingNavigator(answer = true): RecordingNavigator {
    const navigator: RecordingNavigator = {
        visited: [],
        asked: [],
        answer,
        go: (url) => void navigator.visited.push(url),
        confirmLeave: (text) => {
            navigator.asked.push(text);
            return navigator.answer;
        },
    };
    return navigator;
}

export interface LoggedError {
    readonly message: string;
    readonly detail: unknown;
}

export interface RecordingLogger extends Logger {
    readonly errors: LoggedError[];
}

export function recordingLogger(): RecordingLogger {
    const errors: LoggedError[] = [];
    return { errors, error: (message, detail) => void errors.push({ message, detail }) };
}

/** One request a fake network received; it waits until the test answers it. */
export interface FetchCall {
    readonly url: URL;
    readonly init: RequestInit;
    answer(status: number, body: unknown): void;
}

export interface RecordingFetch {
    readonly calls: FetchCall[];
    fetch(url: string, init: RequestInit): Promise<HttpResponse>;
}

/** A network that records every request and answers each only when the test does. */
export function recordingFetch(): RecordingFetch {
    const calls: FetchCall[] = [];
    return {
        calls,
        fetch: (url, init) => new Promise((resolve) => {
            calls.push({
                url: new URL(url),
                init,
                answer: (status, body) => resolve({
                    status,
                    redirected: false,
                    text: () => Promise.resolve(JSON.stringify(body)),
                }),
            });
        }),
    };
}

/** Waits until queued promise callbacks have run. */
export const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
