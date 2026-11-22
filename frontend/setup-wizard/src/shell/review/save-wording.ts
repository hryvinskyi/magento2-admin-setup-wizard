/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * What a save's report says to the person, row by row and as a whole.
 *
 * - A row says what happened to its change: saved; not saved because the server refused it (the server's own
 *   sentence when it wrote one, else what its reason means: locked at that scope, an error of the store, or plainly
 *   not saved); not sent because the request carrying it failed as a whole, by the way it failed; or held back
 *   because a change that had to be stored first was not.
 * - Each way a request failed is said once, above the table, in the frame's sentence for it.
 * - A save that stored some rows and not others is partial: it is never said as failed, never as saved. A save that
 *   stored nothing while the server refused rows says so; one where every request failed says only how they failed.
 *
 * The server's sentences are text: whoever renders them prints them as text, never as markup.
 */
import type { RequestErrorKind, RowOutcome, SaveReport, Translator } from '@hryvinskyi/admin-setup-wizard';

/** How a row's mark is drawn: as stored, or as still pending. */
export type MarkTone = 'saved' | 'not_saved';

export interface OutcomeMark {
    readonly tone: MarkTone;
    readonly text: string;
}

/** A row whose request failed as a whole: why it was not stored. */
const NOT_SENT = {
    network: 'frame.review.outcome.network',
    timeout: 'frame.review.outcome.timeout',
    rejected: 'frame.review.outcome.rejected',
    forbidden: 'frame.review.outcome.forbidden',
    expired: 'frame.review.outcome.expired',
    server: 'frame.review.outcome.server',
} as const satisfies Record<RequestErrorKind, string>;

/** The sentence for a request that failed as a whole, said once above the table. */
const REQUEST_FAILED = {
    network: 'frame.request.network',
    timeout: 'frame.request.timeout',
    rejected: 'frame.request.rejected',
    forbidden: 'frame.request.forbidden',
    expired: 'frame.request.expired',
    server: 'frame.request.server',
} as const satisfies Record<RequestErrorKind, string>;

/** A refusal without a sentence of the server's, by its reason; a reason not listed reads as plainly not saved. */
const REFUSED: ReadonlyMap<string, string> = new Map([
    ['locked', 'frame.review.outcome.locked'],
    ['error', 'frame.review.outcome.error'],
]);

const hasText = (message: string | null): message is string => message !== null && message.trim() !== '';

type OutcomeOf<K extends RowOutcome['kind']> = Extract<RowOutcome, { readonly kind: K }>;

type Marker<K extends RowOutcome['kind']> = (outcome: OutcomeOf<K>, translator: Translator) => OutcomeMark;

const MARKS: { readonly [K in RowOutcome['kind']]: Marker<K> } = {
    saved: (_outcome, translator) => ({ tone: 'saved', text: translator.t('frame.review.saved') }),
    refused: (outcome, translator) => ({
        tone: 'not_saved',
        text: hasText(outcome.message)
            ? outcome.message
            : translator.t(REFUSED.get(outcome.reason) ?? 'frame.review.failed'),
    }),
    failed: (outcome, translator) => ({ tone: 'not_saved', text: translator.t(NOT_SENT[outcome.failure.kind]) }),
    held: (_outcome, translator) => ({ tone: 'not_saved', text: translator.t('frame.review.outcome.held') }),
};

/** What a row's mark says about its change. */
export function outcomeMark<K extends RowOutcome['kind']>(
    outcome: OutcomeOf<K> & { readonly kind: K },
    translator: Translator,
): OutcomeMark {
    const mark: Marker<K> = MARKS[outcome.kind];
    return mark(outcome, translator);
}

export interface SaveTally {
    readonly total: number;
    readonly saved: number;
    readonly notSaved: number;
}

/** How many rows a save reached, how many it stored and how many it did not. */
export function tallyOf(report: SaveReport): SaveTally {
    const outcomes = [...report.rows.values()];
    const saved = outcomes.filter((outcome) => outcome.kind === 'saved').length;
    return { total: outcomes.length, saved, notSaved: outcomes.length - saved };
}

/** The ways the save's requests failed as a whole, each once, in the order the rows met them. */
export function requestFailures(report: SaveReport): readonly RequestErrorKind[] {
    const kinds = [...report.rows.values()]
        .flatMap((outcome) => (outcome.kind === 'failed' ? [outcome.failure.kind] : []));
    return [...new Set(kinds)];
}

/** The sentence for a request that failed as a whole. */
export const requestFailureText = (kind: RequestErrorKind, translator: Translator): string =>
    translator.t(REQUEST_FAILED[kind]);

/**
 * What the save as a whole came to, when it is more than its request failures say: partial when some rows were
 * stored and others not, "nothing saved" when nothing was stored and the server refused rows; null otherwise.
 */
export function saveSummary(report: SaveReport, translator: Translator): string | null {
    const tally = tallyOf(report);
    if (tally.notSaved === 0) {
        return null;
    }
    if (tally.saved > 0) {
        return translator.t(
            'frame.save.partial',
            translator.n(tally.saved),
            translator.n(tally.total),
            translator.n(tally.notSaved),
        );
    }
    const refused = [...report.rows.values()].some((outcome) => outcome.kind === 'refused');
    return refused ? translator.t('frame.save.none') : null;
}
