/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { act, cleanup, renderHook } from '@testing-library/preact';
import {
    BUILT_IN,
    useExtensionData,
    useScope,
    useSetting,
    useSteps,
    useT,
    useWizard,
    type SettingKey,
    type WizardRuntime,
} from '@hryvinskyi/admin-setup-wizard';
import { key, scope } from '../../test/fixtures/ids.ts';
import { pageConfigOf } from '../../test/fixtures/page-config.ts';
import { LOCK_MESSAGE, multiScopeState } from '../../test/fixtures/wire-state.ts';
import { createTestRuntime, DEFAULT_STEPS, providerFor, stepNamed } from '../../test/wizard-harness.tsx';

afterEach(cleanup);

function bindSetting(setting: SettingKey, runtime: WizardRuntime = createTestRuntime()) {
    return renderHook(
        () => ({ setting: useSetting(setting), scope: useScope(), wizard: useWizard() }),
        { wrapper: providerFor(runtime) },
    );
}

describe('useSetting', () => {
    it('reads the value, where it comes from and whether it can be changed here', () => {
        const { result } = bindSetting(key('shop_name'));

        assert.equal(result.current.setting.value, 'Main shop');
        assert.equal(result.current.setting.own, true);
        assert.equal(result.current.setting.inheritedFrom, BUILT_IN);
        assert.equal(result.current.setting.editable, true);
        assert.equal(result.current.setting.definition.kind, 'text');

        act(() => result.current.scope.select(scope('store:1')));
        assert.deepEqual(
            [result.current.setting.own, result.current.setting.inheritedFrom, result.current.setting.editable],
            [false, 'default', false],
            'a store view inherits until it overrides',
        );
    });

    it('sets, overrides and inherits at the current scope', () => {
        const { result } = bindSetting(key('shop_name'));
        act(() => result.current.scope.select(scope('store:1')));

        act(() => result.current.setting.override());
        assert.deepEqual([result.current.setting.own, result.current.setting.editable], [true, true]);
        act(() => result.current.setting.set('Store shop'));
        assert.equal(result.current.setting.value, 'Store shop');
        assert.deepEqual([result.current.setting.changed, result.current.wizard.dirty], [true, true]);

        act(() => result.current.setting.inherit());
        assert.deepEqual([result.current.setting.value, result.current.wizard.dirty], ['Main shop', false]);
    });

    it('drops its pending change at the scope', () => {
        const { result } = bindSetting(key('shop_name'));
        act(() => result.current.setting.set('Renamed'));
        act(() => result.current.setting.discard());

        assert.deepEqual([result.current.setting.value, result.current.wizard.dirty], ['Main shop', false]);
    });

    it('reports the lock and the reach of the scope', () => {
        const rounding = bindSetting(key('rounding')).result;
        act(() => rounding.current.scope.select(scope('website:1')));
        assert.deepEqual([rounding.current.setting.lock, rounding.current.setting.editable], [LOCK_MESSAGE, false]);

        const days = bindSetting(key('retention_days')).result;
        act(() => days.current.scope.select(scope('store:3')));
        assert.deepEqual([days.current.setting.withinReach, days.current.setting.editable], [false, false]);
    });

    it('shows a problem only once the field was touched, and forgets the touch on another scope', () => {
        const { result } = bindSetting(key('contact_host'));
        act(() => result.current.setting.set('not a host'));
        assert.equal(result.current.setting.error, null);

        act(() => result.current.setting.touch());
        assert.equal(result.current.setting.error, 'format');

        act(() => result.current.scope.select(scope('website:1')));
        assert.equal(result.current.setting.touched, false);
    });

    it('fails loudly for a key the page does not hold', () => {
        assert.throws(() => bindSetting(key('no_such_setting')), { name: 'UnknownSettingError' });
    });
});

describe('page-wide hooks', () => {
    it('give the wording, a plug-in\'s data and the steps with what holds each back', () => {
        const config = pageConfigOf(multiScopeState, { extensions: { sample: { limit: 3 } } });
        const runtime = createTestRuntime(config, {
            steps: [...DEFAULT_STEPS, {
                ...stepNamed('sample'),
                issues: () => [{ key: key('retention_days'), code: 'range' }],
            }],
        });
        const { result } = renderHook(
            () => ({ t: useT(), data: useExtensionData('sample'), none: useExtensionData('other'), steps: useSteps() }),
            { wrapper: providerFor(runtime) },
        );

        assert.equal(result.current.t.t('frame.leave.confirm'), 'frame.leave.confirm');
        assert.deepEqual([result.current.data, result.current.none], [{ limit: 3 }, undefined]);
        assert.deepEqual(result.current.steps.steps.map((item) => item.id), ['basics', 'display', 'remote', 'sample']);

        const [basics, , , sample] = result.current.steps.steps;
        assert.ok(basics && sample);
        assert.deepEqual(result.current.steps.issuesOf(sample), [{ key: 'retention_days', code: 'range' }]);
        assert.deepEqual(result.current.steps.issuesOf(basics), [], 'by default the issues of its editable settings');
    });
});
