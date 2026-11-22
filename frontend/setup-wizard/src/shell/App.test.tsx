/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The frame around the steps, rendered with its review as the closing step: what it shows, how a person moves
 * through the steps, where focus goes, how leaving asks first, how a broken step is contained, and how the wizard
 * holds still while a save is in flight.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/preact';
import type { JSX } from 'preact';
import {
    requireDraftItemId,
    requireSettingKey,
    requireStepId,
    SettingField,
    textOf,
    TextInput,
    useDraftItem,
    useSetting,
    type SaveResponse,
    type StepContribution,
    type WirePageConfig,
} from '@hryvinskyi/admin-setup-wizard';
import { rowsItem } from '../test/fake-items.ts';
import { deferred, recordingNavigator, recordingSettings, settle } from '../test/fakes.ts';
import { address, multiScopePageConfig, pageConfigOf } from '../test/fixtures/page-config.ts';
import { defaultOnlyState, withSetting } from '../test/fixtures/wire-state.ts';
import { renderShell } from '../test/render-shell.tsx';
import { installResizeObserver } from '../test/resize-observer.ts';
import { stepNamed } from '../test/wizard-harness.tsx';

afterEach(cleanup);

/** A step showing one setting as a text field drawn with the kit. */
function fieldStep(id: string, setting: string, extra: Partial<StepContribution> = {}): StepContribution {
    const key = requireSettingKey(setting);
    function FieldStep(): JSX.Element {
        const binding = useSetting(key);
        return (
            <SettingField setting={binding}>
                {(control) => (
                    <TextInput
                        id={control.id}
                        value={textOf(binding.value)}
                        onInput={binding.set}
                        onBlur={control.onBlur}
                        disabled={control.disabled}
                        invalid={control.invalid}
                        describedBy={control.describedBy}
                    />
                )}
            </SettingField>
        );
    }
    return { ...stepNamed(id), component: FieldStep, ...extra };
}

const STEPS: readonly StepContribution[] = [
    fieldStep('basics', 'shop_name'),
    stepNamed('display'),
    fieldStep('remote', 'retention_days'),
];

const heading = (): string => screen.getByRole('heading', { level: 2 }).textContent ?? '';

const stepper = (): HTMLElement => screen.getByRole('navigation', { name: 'frame.stepper.label' });

const stepButton = (title: string): HTMLElement =>
    within(stepper()).getByRole('button', { name: new RegExp(`^${title.replaceAll('.', '\\.')}`) });

const stepTitles = (): (string | null | undefined)[] => within(stepper())
    .getAllByRole('button')
    .map((button) => button.querySelector('.admin-setup-wizard-step__title')?.textContent);

const button = (name: string): HTMLElement => screen.getByRole('button', { name });

describe('the wizard frame', () => {
    it('renders the header, the scope bar, the steps with the review last, and the footer', () => {
        const shell = renderShell(multiScopePageConfig, { steps: STEPS });

        assert.equal(screen.getByRole('heading', { level: 1 }).textContent, 'wizard.title');
        assert.equal(heading(), 'step.basics.title');
        assert.ok(screen.getByText('frame.step.counter'));
        assert.equal(screen.getByRole<HTMLSelectElement>('combobox', { name: 'frame.scope.label' }).value, 'default');
        assert.deepEqual(stepTitles(), [
            'step.basics.title',
            'step.display.title',
            'step.remote.title',
            'frame.step.review.title',
        ]);
        assert.equal(stepButton('step.basics.title').getAttribute('aria-current'), 'step');
        assert.equal(screen.getByRole('progressbar').getAttribute('aria-valuenow'), '0');
        assert.equal(button('frame.action.back').hasAttribute('disabled'), true);
        assert.ok(button('frame.action.continue'));
        assert.equal(screen.getByRole('status').textContent, 'frame.footer.none');
        assert.deepEqual(shell.logger.errors, []);
    });

    it('moves through the steps with the stepper, Continue and Back, and saves from the last', () => {
        renderShell(multiScopePageConfig, { steps: STEPS });

        fireEvent.click(stepButton('step.display.title'));
        assert.equal(heading(), 'step.display.title');
        fireEvent.click(button('frame.action.continue'));
        assert.equal(heading(), 'step.remote.title');
        assert.match(stepButton('step.display.title').textContent ?? '', /frame\.step\.status\.done/);
        assert.equal(screen.getByRole('progressbar').getAttribute('aria-valuenow'), '1');

        fireEvent.click(button('frame.action.back'));
        assert.equal(heading(), 'step.display.title');

        fireEvent.click(stepButton('frame.step.review.title'));
        assert.equal(heading(), 'frame.step.review.title');
        assert.ok(screen.getByText('frame.step.review.intro'));
        assert.equal(screen.queryByRole('button', { name: 'frame.action.continue' }), null, 'the last step saves');
        assert.equal(button('frame.action.save_all').hasAttribute('disabled'), true, 'nothing to save');
    });

    it('keeps Continue back while the step has problems, shows them on their fields and focuses the first', () => {
        const config = { ...multiScopePageConfig, state: withSetting(multiScopePageConfig.state, 'retention_days', {
            values: { default: '9999' },
        }) };
        renderShell(config, { steps: STEPS, step: requireStepId('remote') });
        assert.equal(screen.queryByRole('alert'), null);

        fireEvent.click(button('frame.action.continue'));
        assert.equal(heading(), 'step.remote.title', 'Continue was refused');
        assert.equal(screen.getByRole('alert').textContent, 'frame.error.range');
        assert.equal(document.activeElement, screen.getByLabelText('retention_days'));

        fireEvent.input(screen.getByLabelText('retention_days'), { target: { value: '30' } });
        fireEvent.click(button('frame.action.continue'));
        assert.equal(heading(), 'frame.step.review.title');
    });

    it('keeps Continue back on a draft item\'s issue and focuses the step\'s title', () => {
        const item = rowsItem(requireDraftItemId('test_item'), () => [
            { step: requireStepId('basics'), row: null, message: 'item.problem' },
        ]);
        renderShell(multiScopePageConfig, { steps: STEPS, plugins: [(sdk) => sdk.registerDraftItem(item)] });

        fireEvent.click(button('frame.action.continue'));
        assert.equal(heading(), 'step.basics.title');
        assert.equal(document.activeElement, screen.getByRole('heading', { level: 2 }));
    });

    it('offers Skip on an optional step that is not the last, and records the step as skipped', () => {
        renderShell(multiScopePageConfig, {
            steps: [stepNamed('basics'), { ...stepNamed('display'), skippable: true }],
            step: requireStepId('display'),
        });
        fireEvent.click(button('frame.action.skip'));
        assert.equal(heading(), 'frame.step.review.title');
        assert.match(stepButton('step.display.title').textContent ?? '', /frame\.step\.status\.skipped/);
        assert.equal(screen.queryByRole('button', { name: 'frame.action.skip' }), null);
    });

    it('turns the side stepper into chips when its own box is narrow', () => {
        const observer = installResizeObserver();
        try {
            renderShell(multiScopePageConfig, { steps: STEPS });
            act(() => observer.resize(900));
            assert.equal(document.querySelector('.admin-setup-wizard-frame')?.getAttribute('data-layout'), 'narrow');
            assert.equal(screen.queryByRole('progressbar'), null);
            const chips = within(stepper()).getAllByRole('button');
            assert.equal(chips.length, 4);
            const status = /frame\.step\.status\.current/;
            assert.match(chips[0]?.textContent ?? '', status, 'the status is said, not only drawn');

            fireEvent.click(chips[2] ?? document.body);
            assert.equal(heading(), 'step.remote.title');

            act(() => observer.resize(1280));
            assert.equal(document.querySelector('.admin-setup-wizard-frame')?.getAttribute('data-layout'), 'wide');
            assert.ok(screen.getByRole('progressbar'));
        } finally {
            observer.restore();
        }
    });
});

describe('focus', () => {
    it('moves to the title of the step that opens, and stays put on the first render', () => {
        renderShell(multiScopePageConfig, { steps: STEPS });
        assert.notEqual(document.activeElement, screen.getByRole('heading', { level: 2 }));

        fireEvent.click(button('frame.action.continue'));
        const title = screen.getByRole('heading', { level: 2 });
        assert.equal(title.textContent, 'step.display.title');
        assert.equal(document.activeElement, title);
        assert.equal(title.getAttribute('tabindex'), '-1', 'reachable from script, not from the Tab key');
    });
});

describe('leaving', () => {
    it('leaves at once without unsaved changes, to the page of the current scope', () => {
        const shell = renderShell(multiScopePageConfig, { steps: STEPS });
        const scopes = screen.getByRole('combobox', { name: 'frame.scope.label' });
        fireEvent.change(scopes, { target: { value: 'website:1' } });
        fireEvent.click(screen.getByRole('link', { name: 'frame.action.advanced' }));
        fireEvent.click(button('frame.action.close'));

        assert.deepEqual(shell.navigator.asked, []);
        assert.deepEqual(shell.navigator.visited, [address('config/website/1'), address('dashboard/website/1')]);
    });

    it('asks only while something is unsaved, and stays when the answer is no', () => {
        const navigator = recordingNavigator(false);
        renderShell(multiScopePageConfig, { steps: STEPS, navigator });
        fireEvent.input(screen.getByLabelText('shop_name'), { target: { value: 'Renamed' } });
        assert.equal(screen.getByRole('status').textContent, 'frame.footer.unsaved.oneframe.footer.unsaved_note');

        fireEvent.click(button('frame.action.close'));
        assert.deepEqual(navigator.asked, ['frame.leave.confirm']);
        assert.deepEqual(navigator.visited, []);

        fireEvent.input(screen.getByLabelText('shop_name'), { target: { value: 'Main shop' } });
        fireEvent.click(button('frame.action.close'));
        assert.deepEqual(navigator.asked, ['frame.leave.confirm'], 'nothing unsaved any more: no question');
        assert.deepEqual(navigator.visited, [address('dashboard')]);
    });
});

describe('a wizard that offers the default scope alone', () => {
    it('shows no scope bar and leads to the pages of the default scope', () => {
        const config: WirePageConfig = pageConfigOf(defaultOnlyState, {
            wizard: { id: 'test_wizard', title: 'wizard.title', icon: 'sliders', reach: 'default' },
        });
        const shell = renderShell(config, { steps: [fieldStep('basics', 'shop_name')] });

        assert.equal(screen.queryByRole('combobox', { name: 'frame.scope.label' }), null);
        const advanced = screen.getByRole('link', { name: 'frame.action.advanced' });
        assert.equal(advanced.getAttribute('href'), address('config'));
        fireEvent.click(button('frame.action.close'));
        assert.deepEqual(shell.navigator.visited, [address('dashboard')]);
    });
});

describe('a step that breaks', () => {
    const Throwing = (): JSX.Element => {
        throw new Error('render bug');
    };
    const unknownItem = rowsItem(requireDraftItemId('missing_item'));
    function UnknownItem(): JSX.Element {
        const rows = useDraftItem(unknownItem);
        return <p>{rows.state.stored.size}</p>;
    }

    it('says so in its own place, logs why, and the stepper still opens the next step', () => {
        const shell = renderShell(multiScopePageConfig, {
            steps: [{ ...stepNamed('basics'), component: Throwing }, fieldStep('display', 'layout')],
        });

        assert.equal(heading(), 'step.basics.title');
        assert.equal(screen.getByRole('alert').textContent, 'frame.step.failed');
        const messages = shell.logger.errors.map((entry) => entry.message);
        assert.deepEqual(messages, ['The wizard step basics failed to render']);

        fireEvent.click(stepButton('step.display.title'));
        assert.equal(heading(), 'step.display.title');
        assert.ok(screen.getByLabelText('layout'), 'another step renders as usual');
        fireEvent.click(button('frame.action.continue'));
        assert.equal(heading(), 'frame.step.review.title');
    });

    it('contains a step that asks for a draft item the page does not hold', () => {
        const shell = renderShell(multiScopePageConfig, {
            steps: [{ ...stepNamed('basics'), component: UnknownItem }, stepNamed('display')],
        });

        assert.equal(screen.getByRole('alert').textContent, 'frame.step.failed');
        assert.equal(shell.logger.errors[0]?.message, 'The wizard step basics failed to render');
        const detail = shell.logger.errors[0]?.detail;
        assert.ok(detail instanceof Error);
        assert.equal(detail.name, 'UnknownDraftItemError');
        fireEvent.click(button('frame.action.continue'));
        assert.equal(heading(), 'step.display.title');
    });
});

describe('the wizard while a save is in flight', () => {
    it('cannot be edited or moved, says it is saving, and is released once the save settles', async () => {
        const answer = deferred<SaveResponse>();
        const settings = recordingSettings(() => answer.promise);
        renderShell(multiScopePageConfig, { steps: STEPS, settings });
        fireEvent.input(screen.getByLabelText('shop_name'), { target: { value: 'Renamed' } });
        fireEvent.click(stepButton('frame.step.review.title'));
        fireEvent.click(button('frame.action.save_all'));

        const frame = document.querySelector('.admin-setup-wizard-frame');
        assert.equal(frame?.getAttribute('aria-busy'), 'true');
        assert.equal(document.querySelector('.admin-setup-wizard-content')?.hasAttribute('inert'), true);
        assert.equal(screen.getByRole('combobox', { name: 'frame.scope.label' }).hasAttribute('disabled'), true);
        assert.ok(within(stepper()).getAllByRole('button').every((step) => step.hasAttribute('disabled')));
        assert.equal(button('frame.action.back').hasAttribute('disabled'), true);
        assert.equal(screen.getByRole('status').textContent, 'frame.action.saving', 'the save is announced');
        const saving = button('frame.action.saving');
        assert.equal(saving.getAttribute('aria-busy'), 'true');
        assert.equal(saving.hasAttribute('disabled'), false, 'a busy button keeps its focus');
        fireEvent.click(saving);
        assert.equal(settings.calls.length, 1, 'a second click sends nothing');

        await act(async () => {
            answer.reject(new Error('the store went away'));
            await settle();
        });
        assert.equal(frame?.hasAttribute('aria-busy'), false);
        assert.equal(document.querySelector('.admin-setup-wizard-content')?.hasAttribute('inert'), false);
        assert.equal(screen.getByRole('combobox', { name: 'frame.scope.label' }).hasAttribute('disabled'), false);
        assert.equal(screen.getByRole('status').textContent, 'frame.footer.unsaved.one', 'every edit is kept');
    });
});
