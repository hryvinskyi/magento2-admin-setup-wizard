/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { key, scope, snapshotOf, step } from '../test/fixtures/ids.ts';
import { multiScopeState, withSetting } from '../test/fixtures/wire-state.ts';
import { createDraft, setValue, type Draft, type DraftRefusal } from './draft.ts';
import type { Result } from './result.ts';
import { flagOf, type EditValue, type SettingDefinition } from './setting.ts';
import {
    checkFormat,
    checkRange,
    createRequirementRegistry,
    settingIssues,
    stepIssues,
    type RequirementRegistry,
} from './validation.ts';
import { viewOf } from './view.ts';

const multi = snapshotOf(multiScopeState);

function ok(result: Result<Draft, DraftRefusal>): Draft {
    if (!result.ok) {
        throw new assert.AssertionError({ message: `Refused: ${result.error}` });
    }
    return result.value;
}

function definition(name: string): SettingDefinition {
    const found = multi.settings.get(key(name))?.definition;
    assert.ok(found, name);
    return found;
}

/** A step plug-in's rule: the reference code is needed while the admin is notified. */
function pluginRegistry(): RequirementRegistry {
    const registry = createRequirementRegistry();
    registry.register(key('reference_code'), (view) => flagOf(view.value(key('notify_admin'))));
    return registry;
}

const set = (draft: Draft, at: string, name: string, value: EditValue): Draft => ok(setValue(draft, scope(at), key(name), value));

describe('format and range', () => {
    const formats: readonly [string, EditValue, 'format' | null][] = [
        ['reference_code', 'REF-AB12CD3', null],
        ['reference_code', ' REF-AB12CD3 ', null],
        ['reference_code', 'ref-ab12cd3', null],
        ['reference_code', 'REF AB12', 'format'],
        ['reference_code', 'XYZ-12345', 'format'],
        ['reference_code', '', null],
        ['contact_host', 'help.example.com', null],
        ['contact_host', 'Help.Example.com', null],
        ['contact_host', 'https://help.example.com', 'format'],
        ['contact_host', 'localhost', 'format'],
        ['retention_days', '30', null],
        ['retention_days', 'thirty', 'format'],
        ['retention_days', '', 'format'],
        ['retention_days', ' 30 ', null],
        ['retention_days', '-5', 'format'],
        ['retention_days', '1.5', 'format'],
        ['retention_days', '30.0', 'format'],
        ['retention_days', '+30', 'format'],
        ['api_secret', { replace: 'k8Xq-2Lm9' }, null],
        ['api_secret', { replace: '******' }, 'format'],
        ['notify_admin', true, null],
        ['sort_order', 'anything', null],
    ];
    for (const [name, value, expected] of formats) {
        it(`${name} ${JSON.stringify(value)} → ${String(expected)}`, () => {
            assert.equal(checkFormat(definition(name), value), expected);
        });
    }

    it('compares numbers with the server\'s minimum and maximum', () => {
        const days = definition('retention_days');
        assert.equal(checkRange(days, '0'), 'range');
        assert.equal(checkRange(days, '731'), 'range');
        assert.equal(checkRange(days, '1'), null);
        assert.equal(checkRange(days, '730'), null);
        assert.equal(checkRange(days, 'thirty'), null);
        assert.equal(checkRange(days, '-5'), null, 'a malformed number is a format problem, not a range one');
        assert.equal(checkRange(days, '0.5'), null);
        assert.equal(checkRange(definition('shop_name'), '5'), null);
    });
});

describe('required rules', () => {
    const at = (draft: Draft) => viewOf(draft, scope('default'));
    const registry = pluginRegistry();

    it('need a value while the rule a step plug-in registered says so', () => {
        const draft = createDraft(multi);
        assert.deepEqual(registry.issuesFor(key('reference_code'), at(draft)), ['required']);
        assert.equal(registry.isRequired(key('reference_code'), at(draft)), true);
        assert.deepEqual(registry.issuesFor(key('reference_code'), at(set(draft, 'default', 'reference_code', 'REF-1'))), []);
    });

    it('need nothing while the rule says no', () => {
        const off = set(createDraft(multi), 'default', 'notify_admin', false);
        assert.deepEqual(registry.issuesFor(key('reference_code'), at(off)), []);
    });

    it('live in the registry instance they were registered in, which starts empty', () => {
        assert.deepEqual(createRequirementRegistry().issuesFor(key('reference_code'), at(createDraft(multi))), []);
    });

    it('can be added for any setting, several per setting', () => {
        const own = createRequirementRegistry();
        own.register(key('api_secret'), (view) => view.value(key('remote_enabled')) === true);
        own.register(key('api_secret'), () => false);
        const unset = snapshotOf(withSetting(multiScopeState, 'api_secret', { values: {} }));
        const enabled = set(createDraft(unset), 'website:1', 'remote_enabled', true);
        assert.deepEqual(own.issuesFor(key('api_secret'), viewOf(enabled, scope('website:1'))), ['required']);
        assert.deepEqual(own.issuesFor(key('api_secret'), viewOf(createDraft(unset), scope('website:1'))), []);
    });
});

describe('issues of a setting and of a step', () => {
    const registry = createRequirementRegistry();

    it('report required before format, and a blank replacement secret as required', () => {
        const draft = set(set(createDraft(multi), 'website:2', 'retention_days', '0'), 'website:1', 'api_secret', { replace: ' ' });
        assert.deepEqual(settingIssues(key('retention_days'), viewOf(draft, scope('website:2')), registry), ['range']);
        assert.deepEqual(settingIssues(key('api_secret'), viewOf(draft, scope('website:1')), registry), ['required']);
        assert.deepEqual(settingIssues(key('missing'), viewOf(draft, scope('website:1')), registry), []);
        assert.deepEqual(settingIssues(key('reference_code'), viewOf(createDraft(multi), scope('default')), pluginRegistry()), ['required']);
    });

    it('block a step on the settings a person can change at the scope', () => {
        const draft = set(set(createDraft(multi), 'default', 'reference_code', 'REF 1'), 'default', 'contact_host', 'https://x');
        assert.deepEqual(stepIssues(step('basics'), viewOf(draft, scope('default')), registry), [
            { key: 'reference_code', code: 'format' },
            { key: 'contact_host', code: 'format' },
        ]);
        assert.deepEqual(stepIssues(step('display'), viewOf(draft, scope('default')), registry), []);
    });

    it('do not block a store view on a value it inherits and did not set', () => {
        const draft = set(createDraft(multi), 'website:1', 'reference_code', 'REF 1');
        assert.equal(stepIssues(step('basics'), viewOf(draft, scope('website:1')), registry).length, 1);
        assert.deepEqual(stepIssues(step('basics'), viewOf(draft, scope('store:1')), registry), []);
    });

    it('do not block a store view on a website-only setting', () => {
        const draft = set(createDraft(multi), 'website:1', 'retention_days', '0');
        assert.equal(stepIssues(step('remote'), viewOf(draft, scope('website:1')), registry).length, 1);
        assert.deepEqual(stepIssues(step('remote'), viewOf(draft, scope('store:1')), registry), []);
    });

    it('do not block on a locked setting', () => {
        const strict = createRequirementRegistry();
        strict.register(key('rounding'), () => true);
        const locked = snapshotOf(withSetting(multiScopeState, 'rounding', { values: { 'website:1': '' } }));
        assert.deepEqual(stepIssues(step('display'), viewOf(createDraft(locked), scope('website:1')), strict), []);
        assert.equal(stepIssues(step('display'), viewOf(set(createDraft(locked), 'website:2', 'rounding', ''), scope('website:2')), strict).length, 1);
    });
});
