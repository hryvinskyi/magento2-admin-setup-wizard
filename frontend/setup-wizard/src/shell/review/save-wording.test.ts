/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    createTranslator,
    type RequestErrorKind,
    type RowOutcome,
    type SaveReport,
} from '@hryvinskyi/admin-setup-wizard';
import { PHRASE_KEYS, phrasesOf } from '../../test/fixtures/page-config.ts';
import { outcomeMark, requestFailures, requestFailureText, saveSummary, tallyOf } from './save-wording.ts';

const translator = createTranslator({
    locale: 'en_US',
    phrases: new Map(Object.entries({
        ...phrasesOf(PHRASE_KEYS),
        'frame.save.partial': '%1 of %2 saved, %3 not',
    })),
    onMissing: (missing) => {
        throw new Error(`Missing phrase: ${missing}`);
    },
});

const SAVED: RowOutcome = { kind: 'saved' };
const failed = (kind: RequestErrorKind): RowOutcome => ({ kind: 'failed', failure: { kind, reason: null } });
const refused = (reason: string, message: string | null = null): RowOutcome => ({ kind: 'refused', reason, message });

const report = (rows: readonly (readonly [string, RowOutcome])[]): SaveReport =>
    ({ rows: new Map(rows), session: 'not_needed' });

describe('what a row says about its change', () => {
    it('says it was saved', () => {
        assert.deepEqual(outcomeMark(SAVED, translator), { tone: 'saved', text: 'frame.review.saved' });
    });

    it('gives the server\'s own sentence for a refusal, as it was written', () => {
        assert.deepEqual(outcomeMark(refused('refused', '<i>Too long</i>'), translator), {
            tone: 'not_saved',
            text: '<i>Too long</i>',
        });
    });

    it('says what a refusal without a sentence means: locked, a store error, or plainly not saved', () => {
        const texts = [refused('locked'), refused('error'), refused('refused', '  '), refused('item_own_reason')]
            .map((outcome) => outcomeMark(outcome, translator).text);
        assert.deepEqual(texts, [
            'frame.review.outcome.locked',
            'frame.review.outcome.error',
            'frame.review.failed',
            'frame.review.failed',
        ]);
    });

    it('says how the request carrying it failed, for every way a request fails', () => {
        const kinds: readonly RequestErrorKind[] = ['network', 'timeout', 'rejected', 'forbidden', 'expired', 'server'];
        assert.deepEqual(kinds.map((kind) => outcomeMark(failed(kind), translator)), kinds.map((kind) => ({
            tone: 'not_saved',
            text: `frame.review.outcome.${kind}`,
        })));
    });
});

describe('what a save came to', () => {
    it('counts the rows it reached, stored and did not store', () => {
        const mixed = report([['a', SAVED], ['b', refused('locked')], ['c', failed('timeout')]]);
        assert.deepEqual(tallyOf(mixed), { total: 3, saved: 1, notSaved: 2 });
    });

    it('names each way its requests failed once, in the order the rows met them', () => {
        const rows = report([
            ['a', failed('expired')],
            ['b', SAVED],
            ['c', failed('timeout')],
            ['d', failed('expired')],
        ]);
        assert.deepEqual(requestFailures(rows), ['expired', 'timeout']);
        assert.equal(requestFailureText('expired', translator), 'frame.request.expired');
    });

    it('is partial when some rows were stored and others not — never failed, never saved', () => {
        const mixed = report([['a', SAVED], ['b', refused('locked')], ['c', failed('timeout')]]);
        assert.equal(saveSummary(mixed, translator), '1 of 3 saved, 2 not');
    });

    it('says nothing was stored when the server refused rows, and leaves request failures to their own message', () => {
        const refusedAndFailed = report([['a', refused('locked')], ['b', failed('network')]]);
        assert.equal(saveSummary(refusedAndFailed, translator), 'frame.save.none');
        assert.equal(saveSummary(report([['a', failed('network')]]), translator), null);
        assert.equal(saveSummary(report([['a', SAVED]]), translator), null);
    });

    it('counts a held row as not stored, and has no request failure of its own', () => {
        const held = report([['a', SAVED], ['b', { kind: 'held' }]]);
        assert.deepEqual(outcomeMark({ kind: 'held' }, translator), { tone: 'not_saved', text: 'frame.review.outcome.held' });
        assert.deepEqual(tallyOf(held), { total: 2, saved: 1, notSaved: 1 });
        assert.deepEqual(requestFailures(held), []);
        assert.equal(saveSummary(held, translator), '1 of 2 saved, 1 not');
    });
});
