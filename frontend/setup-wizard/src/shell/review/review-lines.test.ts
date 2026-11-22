/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    createDraft,
    createTranslator,
    editItem,
    inheritValue,
    reviewRows,
    setValue,
    type Draft,
    type EditValue,
    type Result,
} from '@hryvinskyi/admin-setup-wizard';
import { rowsItem } from '../../test/fake-items.ts';
import { itemId, key, scope, snapshotOf, step } from '../../test/fixtures/ids.ts';
import { PHRASE_KEYS, phrasesOf } from '../../test/fixtures/page-config.ts';
import { multiScopeState, withSetting } from '../../test/fixtures/wire-state.ts';
import { groupLines, reviewLines, scopeCount, type ReviewLine } from './review-lines.ts';

const translator = createTranslator({
    locale: 'en_US',
    phrases: new Map(Object.entries({
        ...phrasesOf(PHRASE_KEYS),
        'frame.origin.inherited': 'from %1',
        'frame.review.inherited_value': '%1: %2',
    })),
    onMissing: (missing) => {
        throw new Error(`Missing phrase: ${missing}`);
    },
});

const TEST_ITEM = rowsItem(itemId('test_item'));

const ok = (result: Result<Draft, unknown>): Draft => {
    assert.ok(result.ok, 'the edit applies');
    return result.value;
};

const start = (state = multiScopeState): Draft => createDraft(snapshotOf(state), [TEST_ITEM]);
const set = (draft: Draft, at: string, setting: string, value: EditValue): Draft =>
    ok(setValue(draft, scope(at), key(setting), value));

function linesOf(draft: Draft): readonly ReviewLine[] {
    return reviewLines(draft, reviewRows(draft), translator);
}

type Sides = Pick<ReviewLine, 'current' | 'currentNote' | 'next' | 'nextNote'>;
const sides = (line: ReviewLine | undefined): Sides | undefined => (line === undefined ? undefined : {
    current: line.current,
    currentNote: line.currentNote,
    next: line.next,
    nextNote: line.nextNote,
});

describe('the lines of the pending setting changes', () => {
    it('show a scope that takes its value from an ancestor against that ancestor, at the scope it applies to', () => {
        const [line] = linesOf(set(start(), 'store:1', 'shop_name', 'English shop'));
        assert.deepEqual(sides(line), {
            current: 'Main shop',
            currentNote: 'from frame.field.reach.default',
            next: 'English shop',
            nextNote: null,
        });
        assert.deepEqual(line?.scope, { id: 'store:1', type: 'store', name: 'scope.main_en' });
        assert.equal(line?.id, 'setting store:1 shop_name', 'the review row\'s id, which outcomes are keyed by');
        assert.equal(line?.step, 'basics');
        assert.deepEqual(line?.ref, { kind: 'setting', scope: 'store:1', key: 'shop_name' });
    });

    it('show a scope with a value of its own against that value, with no note', () => {
        const [line] = linesOf(set(start(), 'website:2', 'shop_name', 'Other'));
        assert.deepEqual(sides(line), { current: 'Second shop', currentNote: null, next: 'Other', nextNote: null });
    });

    it('say where the built-in default applies, to the default scope and to those below it', () => {
        const atDefault = set(start(), 'default', 'contact_host', 'example.com');
        const draft = set(atDefault, 'website:1', 'contact_host', 'b.example');
        const [first, below] = linesOf(draft);
        assert.equal(first?.currentNote, 'frame.review.built_in');
        assert.equal(below?.currentNote, 'frame.origin.inherited_built_in');
    });

    it('show the value an inheriting scope will take, and from where', () => {
        const [line] = linesOf(ok(inheritValue(start(), scope('website:2'), key('shop_name'))));
        assert.deepEqual(sides(line), {
            current: 'Second shop',
            currentNote: null,
            next: 'frame.action.inherit',
            nextNote: 'frame.field.reach.default: Main shop',
        });
    });

    it('name the built-in default as the source an inheriting scope will take its value from', () => {
        const [line] = linesOf(ok(inheritValue(start(), scope('store:3'), key('density'))));
        assert.equal(line?.nextNote, 'frame.review.built_in: density.normal');
    });

    it('never show a secret\'s text', () => {
        const [line] = linesOf(set(start(), 'default', 'api_secret', { replace: 'hunter2' }));
        assert.deepEqual(sides(line), {
            current: 'frame.review.secret',
            currentNote: null,
            next: 'frame.review.secret.replace',
            nextNote: null,
        });
    });

    it('come scope by scope, then the items\' rows as the item words them, with no scope', () => {
        let draft = set(set(start(), 'store:1', 'notify_admin', false), 'default', 'layout', 'wide');
        draft = ok(editItem(draft, TEST_ITEM, { code: 'beta', enabled: true }));
        const lines = linesOf(draft);

        assert.deepEqual(lines.map((line) => line.label), ['layout', 'notify_admin', 'beta']);
        const item = lines[2];
        assert.deepEqual(sides(item), { current: 'false', currentNote: null, next: 'true', nextNote: null });
        assert.equal(item?.scope, null);
        assert.equal(item?.id, 'item test_item beta');
        assert.deepEqual(item?.ref, { kind: 'item', item: 'test_item', row: 'beta' });
        assert.equal(scopeCount(lines), 2, 'an item\'s row belongs to no scope');
    });

    it('put an item\'s row at the scope it names, and tell of a scope the wizard does not hold', () => {
        const scoped = rowsItem(itemId('test_item'), undefined, {
            scopeOf: (code) => (code === 'alpha' ? scope('store:2') : scope('store:99')),
        });
        let draft = createDraft(snapshotOf(multiScopeState), [scoped]);
        draft = ok(editItem(draft, scoped, { code: 'alpha', enabled: false }));
        draft = ok(editItem(draft, scoped, { code: 'beta', enabled: true }));
        const told: string[] = [];
        const lines = reviewLines(draft, reviewRows(draft), translator, (item, row, at) => told.push(`${item} ${row} ${at}`));

        assert.deepEqual(lines.map((line) => [line.label, line.scope]), [
            ['alpha', { id: 'store:2', type: 'store', name: 'scope.main_fr' }],
            ['beta', null],
        ]);
        assert.deepEqual(told, ['test_item beta store:99']);
        assert.equal(scopeCount(lines), 1);
    });

    it('are none without changes', () => {
        assert.deepEqual(linesOf(start()), []);
    });

    it('leave out a change whose setting the snapshot no longer holds', () => {
        const draft = set(start(), 'default', 'shop_name', 'Renamed');
        const rows = reviewRows(draft);
        const without = createDraft(snapshotOf(withSetting(multiScopeState, 'shop_name', { key: 'shop_title' })));
        assert.deepEqual(reviewLines(without, rows, translator), []);
    });
});

describe('lines grouped by step', () => {
    const settings = set(set(set(start(), 'default', 'retention_days', '30'), 'default', 'layout', 'wide'), 'default',
        'notify_admin', false);
    const draft = ok(editItem(settings, TEST_ITEM, { code: 'beta', enabled: true }));

    it('follow the order of the steps, settings before items, leaving out steps with no changes', () => {
        const groups = groupLines(linesOf(draft), [step('remote'), step('sample'), step('basics'), step('display')]);
        assert.deepEqual(groups.map((group) => [group.step, group.lines.map((line) => line.label)]), [
            ['remote', ['retention_days']],
            ['basics', ['notify_admin', 'beta']],
            ['display', ['layout']],
        ]);
    });

    it('put lines of a step that is not on the page last, in a group of their own', () => {
        const groups = groupLines(linesOf(draft), [step('basics')]);
        assert.deepEqual(groups.map((group) => [group.step, group.lines.map((line) => line.label)]), [
            ['basics', ['notify_admin', 'beta']],
            [null, ['layout', 'retention_days']],
        ]);
    });
});
