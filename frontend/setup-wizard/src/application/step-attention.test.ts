/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ItemIssue } from '../domain/draft-item.ts';
import { key, step } from '../test/fixtures/ids.ts';
import { needsAttention, type AttentionFacts } from './step-attention.ts';

const issue = { key: key('shop_name'), code: 'required' } as const;
const itemIssue: ItemIssue = { step: step('basics'), row: null, message: 'item.issue' };

const facts = (patch: Partial<AttentionFacts>): AttentionFacts =>
    ({ progress: 'todo', issues: [], touched: new Set(), flagged: false, itemIssues: [], ...patch });

describe('step attention', () => {
    it('leaves a step nobody reached yet alone, even with empty required fields', () => {
        assert.equal(needsAttention(facts({ issues: [issue] })), false);
    });

    it('marks a step whose touched field has a problem', () => {
        assert.equal(needsAttention(facts({ issues: [issue], touched: new Set([key('shop_name')]) })), true);
        assert.equal(
            needsAttention(facts({ issues: [issue], touched: new Set([key('reference_code')]) })),
            false,
            'a touched field without a problem does not count',
        );
    });

    it('marks a completed or skipped step that has problems now', () => {
        assert.equal(needsAttention(facts({ progress: 'done', issues: [issue] })), true);
        assert.equal(needsAttention(facts({ progress: 'skipped', issues: [issue] })), true);
        assert.equal(needsAttention(facts({ progress: 'done' })), false);
    });

    it('marks a step one of whose draft items reports an issue on it, wherever the step stands', () => {
        assert.equal(needsAttention(facts({ itemIssues: [itemIssue] })), true);
        assert.equal(needsAttention(facts({ progress: 'done', itemIssues: [itemIssue] })), true);
    });

    it('marks a step whose own check flags it', () => {
        assert.equal(needsAttention(facts({ flagged: true })), true);
    });
});
