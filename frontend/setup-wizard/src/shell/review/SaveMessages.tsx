/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * What the last save came to, above the table of what is still pending: each way a request failed as a whole, once
 * (an ended session with Retry), and whether the save was partial or stored nothing. Each message is announced the
 * moment it appears.
 */
import type { JSX } from 'preact';
import { MessageStrip, type SaveReport, type Translator } from '@hryvinskyi/admin-setup-wizard';
import { requestFailures, requestFailureText, saveSummary } from './save-wording.ts';
import type { RetryBinding } from './use-retry-after-sign-in.ts';

export interface SaveMessagesProps {
    readonly report: SaveReport;
    readonly retry: RetryBinding;
    readonly translator: Translator;
}

export function SaveMessages({ report, retry, translator }: SaveMessagesProps): JSX.Element {
    const { t } = translator;
    const summary = saveSummary(report, translator);
    const retryAction = {
        label: t(retry.busy ? 'frame.action.retrying' : 'frame.action.retry'),
        onClick: retry.retry,
        busy: retry.busy,
    };
    return (
        <>
            {requestFailures(report).map((kind) => (
                <MessageStrip key={kind} tone="error" action={kind === 'expired' ? retryAction : undefined}>
                    {requestFailureText(kind, translator)}
                </MessageStrip>
            ))}
            {summary === null ? null : <MessageStrip tone="error">{summary}</MessageStrip>}
        </>
    );
}
