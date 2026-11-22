/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The admin UI kit's parts bound to a setting — its field, where its value comes from, its secret — rendered inside
 * the wizard's provider and the kit's, reading the wizard's state and worded in the frame's phrases.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import type { JSX } from 'preact';
import {
    flagOf,
    OriginNotice,
    SecretInput,
    SelectInput,
    SettingField,
    Switch,
    textOf,
    TextInput,
    useSetting,
    useWizard,
    type SettingKey,
    type WirePageConfig,
} from '@hryvinskyi/admin-setup-wizard';
import { key } from '../../test/fixtures/ids.ts';
import { multiScopePageConfig, pageConfigOf } from '../../test/fixtures/page-config.ts';
import { defaultOnlyState, LOCK_MESSAGE, multiScopeState, withSetting } from '../../test/fixtures/wire-state.ts';
import { createTestRuntime, providerFor } from '../../test/wizard-harness.tsx';

afterEach(cleanup);

const at = (scope: string, config: WirePageConfig = multiScopePageConfig): WirePageConfig =>
    ({ ...config, initialScope: scope });

const withPhrases = (config: WirePageConfig, phrases: Readonly<Record<string, string>>): WirePageConfig =>
    ({ ...config, phrases: { ...config.phrases, ...phrases } });

function renderWithin(ui: JSX.Element, config: WirePageConfig = multiScopePageConfig): void {
    render(ui, { wrapper: providerFor(createTestRuntime(config)) });
}

/** A text field bound to a setting, the way a step renders one. */
function TextField({ setting: settingKey }: { readonly setting: SettingKey }): JSX.Element {
    const setting = useSetting(settingKey);
    return (
        <SettingField setting={setting} help="help line">
            {(control) => (
                <TextInput
                    id={control.id}
                    value={textOf(setting.value)}
                    onInput={setting.set}
                    onBlur={control.onBlur}
                    disabled={control.disabled}
                    invalid={control.invalid}
                    describedBy={control.describedBy}
                    mono
                />
            )}
        </SettingField>
    );
}

function ChoiceField({ setting: settingKey }: { readonly setting: SettingKey }): JSX.Element {
    const setting = useSetting(settingKey);
    return (
        <SettingField setting={setting}>
            {(control) => (
                <SelectInput
                    id={control.id}
                    value={textOf(setting.value)}
                    options={setting.definition.options}
                    onChange={setting.set}
                    disabled={control.disabled}
                    describedBy={control.describedBy}
                />
            )}
        </SettingField>
    );
}

function SecretField(): JSX.Element {
    const setting = useSetting(key('api_secret'));
    return (
        <SettingField setting={setting}>
            {(control) => (
                <SecretInput
                    id={control.id}
                    value={setting.value}
                    onReplace={(text) => setting.set({ replace: text })}
                    onKeep={setting.replacing ? setting.discard : undefined}
                    onBlur={control.onBlur}
                    disabled={control.disabled}
                    invalid={control.invalid}
                    describedBy={control.describedBy}
                />
            )}
        </SettingField>
    );
}

function Pending(): JSX.Element {
    return <output data-testid="pending">{useWizard().pending.length}</output>;
}

describe('origin notice', () => {
    /** The notice for one setting, the way a step puts it above the controls it disables. */
    function SettingNotice({ setting: settingKey }: { readonly setting: SettingKey }): JSX.Element | null {
        const setting = useSetting(settingKey);
        return <OriginNotice origin={setting.origin} onOverride={setting.override} />;
    }

    it('explains an inherited value with the scope it comes from and the scope being edited, and overrides it', () => {
        const config = withPhrases(at('store:1'), { 'frame.origin.explain.inherited': 'From %1, read-only in %2' });
        renderWithin(<SettingNotice setting={key('shop_name')} />, config);
        assert.ok(screen.getByText('From scope.default, read-only in scope.main_en'));

        fireEvent.click(screen.getByRole('button', { name: 'frame.action.override' }));

        assert.equal(screen.queryByText(/^From /), null, 'an own value needs no explanation');
    });

    it('shows the lock message without an action where the deployment fixes the value', () => {
        renderWithin(<SettingNotice setting={key('rounding')} />, at('website:1'));
        assert.ok(screen.getByText(LOCK_MESSAGE));
        assert.equal(screen.queryByRole('button'), null);
    });

    it('points at the scope where a setting of a wider reach is set', () => {
        const config = withPhrases(at('store:3'), { 'frame.origin.reach.website': 'Website setting — switch to %1' });
        renderWithin(<SettingNotice setting={key('retention_days')} />, config);
        assert.ok(screen.getByText('Website setting — switch to scope.second'));
        assert.equal(screen.queryByRole('button'), null);
    });

    it('shows nothing at the default scope, where every value can be changed', () => {
        renderWithin(<SettingNotice setting={key('shop_name')} />);
        assert.equal(screen.queryByText(/./), null);
    });
});

describe('setting field', () => {
    it('shows an inherited value disabled with its origin, and Override here makes it the scope\'s own', () => {
        const config = withPhrases(at('store:1'), { 'frame.origin.inherited': 'Inherited from %1' });
        renderWithin(<TextField setting={key('shop_name')} />, config);
        const input = screen.getByLabelText('shop_name');
        assert.equal(input.hasAttribute('disabled'), true);
        assert.ok(screen.getByText('Inherited from scope.default'));
        assert.ok(screen.getByText('frame.field.reach.store'), 'the scope tag names the reach');

        fireEvent.click(screen.getByRole('button', { name: 'frame.action.override' }));
        assert.equal(screen.getByLabelText('shop_name').hasAttribute('disabled'), false);
        assert.ok(screen.getByText('frame.origin.store'));

        fireEvent.click(screen.getByRole('button', { name: 'frame.action.inherit' }));
        assert.equal(screen.getByLabelText('shop_name').hasAttribute('disabled'), true);
        assert.ok(screen.getByText('Inherited from scope.default'));
    });

    it('says which scopes override the default value, without an action', () => {
        const config = withPhrases(multiScopePageConfig, { 'frame.origin.overridden.one': 'Default · %2 overrides' });
        renderWithin(<TextField setting={key('shop_name')} />, config);
        assert.ok(screen.getByText('Default · scope.second overrides'));
        assert.equal(screen.queryByRole('button', { name: 'frame.action.override' }), null);
        assert.equal(screen.queryByRole('button', { name: 'frame.action.inherit' }), null);
    });

    it('disables a locked field and shows the lock message instead of an action', () => {
        renderWithin(<ChoiceField setting={key('rounding')} />, at('website:1'));
        assert.equal(screen.getByLabelText('rounding').hasAttribute('disabled'), true);
        assert.ok(screen.getByText(LOCK_MESSAGE));
        assert.equal(screen.queryByRole('button', { name: /frame\.action\./ }), null);
    });

    it('points a store view at the website for a website-only setting', () => {
        renderWithin(<TextField setting={key('retention_days')} />, at('store:3'));
        assert.equal(screen.getByLabelText('retention_days').hasAttribute('disabled'), true);
        assert.ok(screen.getByText('frame.origin.reach.website'));
        assert.equal(screen.queryByRole('button', { name: 'frame.action.override' }), null);
    });

    it('shows a problem in the frame\'s words only once the field was left, linked to the control', () => {
        const config = withPhrases(multiScopePageConfig, { 'frame.error.format': 'Wrong format' });
        renderWithin(<TextField setting={key('contact_host')} />, config);
        const input = screen.getByLabelText('contact_host');
        fireEvent.input(input, { target: { value: 'not a host' } });
        assert.equal(screen.queryByRole('alert'), null, 'nothing while typing');
        assert.equal(input.getAttribute('aria-invalid'), 'false');

        fireEvent.blur(input);
        const alert = screen.getByRole('alert');
        assert.equal(alert.textContent, 'Wrong format');
        assert.equal(input.getAttribute('aria-invalid'), 'true');
        assert.deepEqual(
            input.getAttribute('aria-describedby')?.split(' '),
            ['admin-setup-wizard-field-contact_host-help', alert.id],
        );
    });

    it('words a problem with the setting\'s own phrase when a plug-in sent one', () => {
        const config = withPhrases(multiScopePageConfig, { 'error.contact_host.format': 'Enter a host name' });
        renderWithin(<TextField setting={key('contact_host')} />, config);
        const input = screen.getByLabelText('contact_host');
        fireEvent.input(input, { target: { value: 'not a host' } });
        fireEvent.blur(input);

        assert.equal(screen.getByRole('alert').textContent, 'Enter a host name');
    });

    it('takes its name from the field label inside a setting field', () => {
        function NotifyField(): JSX.Element {
            const setting = useSetting(key('notify_admin'));
            return (
                <SettingField setting={setting}>
                    {(control) => (
                        <Switch
                            id={control.id}
                            checked={flagOf(setting.value)}
                            onChange={setting.set}
                            disabled={control.disabled}
                        />
                    )}
                </SettingField>
            );
        }
        renderWithin(<NotifyField />);
        const control = screen.getByRole('switch', { name: 'notify_admin' });
        fireEvent.click(control);
        assert.equal(control.getAttribute('aria-checked'), 'false', 'the stored yes was switched off');
    });
});

describe('secret input', () => {
    it('shows an empty password input where no secret is stored, with nothing to keep', () => {
        renderWithin(<><SecretField /><Pending /></>, pageConfigOf(defaultOnlyState));
        const input = screen.getByLabelText<HTMLInputElement>('api_secret');
        assert.equal(input.getAttribute('type'), 'password');
        assert.equal(input.value, '');
        assert.equal(screen.queryByRole('button', { name: 'kit.secret.replace' }), null);
        assert.equal(screen.queryByRole('button', { name: 'kit.secret.keep' }), null);

        fireEvent.input(input, { target: { value: 's3cret' } });
        assert.equal(screen.getByTestId('pending').textContent, '1');
        fireEvent.input(screen.getByLabelText('api_secret'), { target: { value: '' } });
        assert.equal(screen.getByTestId('pending').textContent, '0', 'clearing what was typed leaves nothing to save');
    });

    it('shows a stored secret masked, never its value, and Replace starts typing a new one', () => {
        renderWithin(<SecretField />);
        const masked = screen.getByLabelText<HTMLInputElement>('api_secret');
        assert.equal(masked.getAttribute('type'), 'text');
        assert.equal(masked.hasAttribute('readonly'), true);
        assert.equal(masked.value, 'kit.secret.masked');
        assert.ok(screen.getByText('kit.secret.stored'));

        fireEvent.click(screen.getByRole('button', { name: 'kit.secret.replace' }));
        const password = screen.getByLabelText<HTMLInputElement>('api_secret');
        assert.equal(password.getAttribute('type'), 'password');
        assert.equal(password.value, '', 'nothing of the stored secret is in the input');
        fireEvent.input(password, { target: { value: 's3cret' } });
        assert.equal(screen.getByLabelText('api_secret').getAttribute('value') ?? '', '');
        assert.equal(screen.getByLabelText<HTMLInputElement>('api_secret').value, 's3cret');
    });

    it('takes a replacement back with "Keep the stored secret", leaving no edit behind', () => {
        renderWithin(<><SecretField /><Pending /></>);
        assert.equal(screen.queryByRole('button', { name: 'kit.secret.keep' }), null, 'nothing is being replaced');

        fireEvent.click(screen.getByRole('button', { name: 'kit.secret.replace' }));
        fireEvent.input(screen.getByLabelText('api_secret'), { target: { value: 's3cret' } });
        assert.equal(screen.getByTestId('pending').textContent, '1');

        fireEvent.click(screen.getByRole('button', { name: 'kit.secret.keep' }));
        assert.equal(screen.getByLabelText('api_secret').hasAttribute('readonly'), true, 'masked again');
        assert.ok(screen.getByRole('button', { name: 'kit.secret.replace' }));
        assert.equal(screen.getByTestId('pending').textContent, '0');
    });

    it('offers no "Keep" where no secret is stored, even while one is typed', () => {
        const config = pageConfigOf(withSetting(multiScopeState, 'api_secret', { values: {} }));
        renderWithin(<SecretField />, config);
        fireEvent.input(screen.getByLabelText('api_secret'), { target: { value: 's3cret' } });
        assert.equal(screen.queryByRole('button', { name: 'kit.secret.keep' }), null);
    });
});

describe('the kit\'s parts', () => {
    const classesOf = (element: Element | null): string[] => [...(element?.classList ?? [])].sort();

    it('draws a setting field with the kit\'s field row, its tag, problem line and origin line', () => {
        renderWithin(<TextField setting={key('shop_name')} />, at('store:1'));

        const field = screen.getByLabelText('shop_name').closest('.hui-field');
        assert.ok(field instanceof HTMLElement, 'a setting field is a kit field');
        assert.equal(field.querySelector('.hui-field__tag')?.textContent, 'frame.field.reach.store');
        assert.ok(field.querySelector('.hui-origin-line .hui-origin'), 'the origin line under the control');
        assert.deepEqual(
            classesOf(screen.getByRole('button', { name: 'frame.action.override' })),
            ['hui-button', 'hui-button--link'],
            'the origin action is the kit\'s link button',
        );
    });
});
