/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import type { Logger } from '../../application/ports.ts';
import { type RequestFailure } from '@hryvinskyi/admin-ui';
export type Remote<T> = {
    readonly status: 'idle';
} | {
    readonly status: 'loading';
} | {
    readonly status: 'loaded';
    readonly data: T;
} | {
    readonly status: 'failed';
    readonly failure: RequestFailure;
};
export interface LatestRequest<I, T> {
    /** What to ask; null asks nothing. */
    readonly input: I | null;
    /** Identifies the input: a new key starts a new request. */
    readonly key: string | null;
    readonly run: (input: I, signal: AbortSignal) => Promise<T>;
    readonly debounceMs: number;
    readonly logger: Logger;
    /** Names the request in the log. */
    readonly label: string;
}
export declare function useLatestRequest<I, T>(request: LatestRequest<I, T>): Remote<T>;
