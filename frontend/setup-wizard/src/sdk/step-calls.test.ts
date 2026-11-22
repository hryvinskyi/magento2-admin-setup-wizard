/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDraft } from '../domain/draft.ts';
import { createRequirementRegistry } from '../domain/validation.ts';
import { viewOf } from '../domain/view.ts';
import { recordingLogger } from '../test/fakes.ts';
import { scope, snapshotOf } from '../test/fixtures/ids.ts';
import { multiScopeState } from '../test/fixtures/wire-state.ts';
import { stepNamed } from '../test/wizard-harness.tsx';
import { createTranslator } from './i18n/translator.ts';
import { createStepCalls } from './step-calls.ts';
import type { StepContribution, StepSummaryContext } from './steps.ts';

const draft = createDraft(snapshotOf(multiScopeState));
const view = viewOf(draft, scope('website:2'));
const context: StepSummaryContext = {
    view,
    t: createTranslator({ locale: 'en_US', phrases: new Map(), onMissing: () => undefined }),
    itemState: () => {
        throw new Error('no item in this test');
    },
};
const requirements = createRequirementRegistry();

const broken: StepContribution = {
    ...stepNamed('remote'),
    summary: () => {
        throw new Error('summary bug');
    },
    attention: () => {
        throw new Error('attention bug');
    },
    issues: () => {
        throw new Error('issues bug');
    },
};

describe('step calls', () => {
    it('answers what a step says, and the issues of its settings when it has no check of its own', () => {
        const calls = createStepCalls(recordingLogger());
        const remote: StepContribution = { ...stepNamed('remote'), summary: () => 'remote.summary', attention: () => true };

        assert.equal(calls.summary(remote, context), 'remote.summary');
        assert.equal(calls.attention(remote, context), true);
        assert.equal(calls.summary(stepNamed('basics'), context), null);
        assert.equal(calls.attention(stepNamed('basics'), context), false);
        assert.deepEqual(calls.issues(remote, viewOf(draft, scope('default')), requirements), []);
    });

    it('answers nothing for a broken step, and logs each question once', () => {
        const logger = recordingLogger();
        const calls = createStepCalls(logger);
        for (let round = 0; round < 2; round++) {
            assert.equal(calls.summary(broken, context), null);
            assert.equal(calls.attention(broken, context), false);
            assert.deepEqual(calls.issues(broken, view, requirements), []);
        }

        assert.deepEqual(logger.errors.map((entry) => entry.message), [
            'The wizard step remote summary failed',
            'The wizard step remote attention check failed',
            'The wizard step remote issues failed',
        ]);
    });
});
