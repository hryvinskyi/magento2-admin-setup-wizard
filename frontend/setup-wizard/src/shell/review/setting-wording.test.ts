/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createTranslator, type SettingDefinition } from '@hryvinskyi/admin-setup-wizard';
import { key, scope, snapshotOf } from '../../test/fixtures/ids.ts';
import { PHRASE_KEYS, phrasesOf } from '../../test/fixtures/page-config.ts';
import { multiScopeState } from '../../test/fixtures/wire-state.ts';
import { scopeName, settingValueText } from './setting-wording.ts';

const translator = createTranslator({
    locale: 'en_US',
    phrases: new Map(Object.entries(phrasesOf(PHRASE_KEYS))),
    onMissing: (missing) => {
        throw new Error(`Missing phrase: ${missing}`);
    },
});

const snapshot = snapshotOf(multiScopeState);

function definition(setting: string): SettingDefinition {
    const found = snapshot.settings.get(key(setting))?.definition;
    assert.ok(found !== undefined, `the fixture holds ${setting}`);
    return found;
}

describe('a setting value in the review', () => {
    it('reads a flag as Yes or No', () => {
        assert.equal(settingValueText(definition('notify_admin'), true, translator), 'frame.review.flag.yes');
        assert.equal(settingValueText(definition('notify_admin'), false, translator), 'frame.review.flag.no');
    });

    it('reads a choice as its option\'s label, a value with no option as it is, and a blank one as Empty', () => {
        assert.equal(settingValueText(definition('layout'), 'wide', translator), 'layout.wide');
        assert.equal(settingValueText(definition('layout'), 'retired', translator), 'retired');
        assert.equal(settingValueText(definition('layout'), ' ', translator), 'frame.review.empty');
        const blankOption = settingValueText(definition('sort_order'), '', translator);
        assert.equal(blankOption, 'sort_order.', 'a blank option of its own');
    });

    it('reads text and numbers as typed, and blank ones as Empty', () => {
        assert.equal(settingValueText(definition('shop_name'), 'Main shop', translator), 'Main shop');
        assert.equal(settingValueText(definition('shop_name'), '', translator), 'frame.review.empty');
        assert.equal(settingValueText(definition('retention_days'), '30', translator), '30');
        assert.equal(settingValueText(definition('retention_days'), '  ', translator), 'frame.review.empty');
    });

    it('never shows a secret: only whether one is stored, or that the one typed will replace it', () => {
        const secret = definition('api_secret');
        assert.equal(settingValueText(secret, { set: true }, translator), 'frame.review.secret');
        assert.equal(settingValueText(secret, { set: false }, translator), 'frame.review.empty');
        assert.equal(settingValueText(secret, { replace: 'hunter2' }, translator), 'frame.review.secret.replace');
        assert.equal(settingValueText(secret, { replace: '' }, translator), 'frame.review.empty');
    });
});

describe('a scope in the review', () => {
    it('is the default scope by a short word and any other scope by its name', () => {
        assert.equal(scopeName(snapshot.tree.get(scope('default')), translator), 'frame.field.reach.default');
        assert.equal(scopeName(snapshot.tree.get(scope('store:1')), translator), 'scope.main_en');
    });
});
