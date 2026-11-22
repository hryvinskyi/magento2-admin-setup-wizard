/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The frame's parts the shell composes — header, scope bar, stepper, step heading, footer — rendered inside the
 * wizard's provider the way the shell renders them.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import type { JSX } from 'preact';
import {
    FALLBACK_ICON,
    Footer,
    FrameHeader,
    Icon,
    ScopeBar,
    StepHeading,
    Stepper,
    useWizard,
    type LeaveGuard,
    type WirePageConfig,
} from '@hryvinskyi/admin-setup-wizard';
import { address, multiScopePageConfig, pageConfigOf } from '../../test/fixtures/page-config.ts';
import { defaultOnlyState } from '../../test/fixtures/wire-state.ts';
import { createTestRuntime, providerFor } from '../../test/wizard-harness.tsx';

afterEach(cleanup);

const at = (scope: string, config: WirePageConfig = multiScopePageConfig): WirePageConfig =>
    ({ ...config, initialScope: scope });

const withPhrases = (config: WirePageConfig, phrases: Readonly<Record<string, string>>): WirePageConfig =>
    ({ ...config, phrases: { ...config.phrases, ...phrases } });

function renderWithin(ui: JSX.Element, config: WirePageConfig = multiScopePageConfig): { container: Element } {
    return render(ui, { wrapper: providerFor(createTestRuntime(config)) });
}

/** Starts a save in the store, as Save all does, so the wizard holds still. */
function StartSave(): JSX.Element {
    const { dispatch } = useWizard();
    return <button type="button" onClick={() => dispatch({ type: 'saveStarted' })}>start save</button>;
}

interface RecordingGuard extends LeaveGuard {
    readonly left: string[];
}

function recordingGuard(): RecordingGuard {
    const left: string[] = [];
    return { left, confirmLeave: () => true, leave: (url) => void left.push(url) };
}

describe('frame header', () => {
    it('prints the wizard\'s own title, and both ways out ask the leave guard it is given', () => {
        const guard = recordingGuard();
        renderWithin(<FrameHeader guard={guard} />);

        assert.equal(screen.getByRole('heading', { level: 1 }).textContent, 'wizard.title');
        const advanced = screen.getByRole('link', { name: 'frame.action.advanced' });
        assert.equal(advanced.getAttribute('href'), address('config'));

        fireEvent.click(advanced);
        fireEvent.click(screen.getByRole('button', { name: 'frame.action.close' }));

        assert.deepEqual(guard.left, [address('config'), address('dashboard')]);
    });

    it('names the trail of the admin menu above the title, and no trail for a wizard that declares none', () => {
        const declared = renderWithin(<FrameHeader guard={recordingGuard()} />);
        const trail = declared.container.querySelector('.admin-setup-wizard-header__trail');
        assert.equal(trail?.textContent, 'Stores › Test feature › Setup');
        assert.ok(trail.nextElementSibling === screen.getByRole('heading', { level: 1 }), 'the trail comes before the title');
        cleanup();

        const config = { ...multiScopePageConfig, wizard: { ...multiScopePageConfig.wizard, breadcrumbs: [] } };
        const none = renderWithin(<FrameHeader guard={recordingGuard()} />, config);
        assert.ok(none.container.querySelector('.admin-setup-wizard-header__trail') === null);
        assert.equal(screen.getByRole('heading', { level: 1 }).textContent, 'wizard.title');
    });

    it('leaves a click that opens the advanced settings elsewhere to the browser', () => {
        const guard = recordingGuard();
        renderWithin(<FrameHeader guard={guard} />);

        fireEvent.click(screen.getByRole('link', { name: 'frame.action.advanced' }), { ctrlKey: true });

        assert.deepEqual(guard.left, []);
    });

    it('shows no way out the server sent no address for at the current scope', () => {
        renderWithin(<FrameHeader guard={recordingGuard()} />, at('store:1'));

        assert.equal(screen.queryByRole('link'), null);
        assert.equal(screen.queryByRole('button'), null);
        assert.ok(screen.getByRole('heading', { name: 'wizard.title' }));
    });

    it('draws the wizard\'s glyph, the fallback for a name the build lacks, and none for an empty name', () => {
        const fallback = render(<Icon name={FALLBACK_ICON} />).container.querySelector('path')?.getAttribute('d');
        const unknown = renderWithin(<FrameHeader guard={recordingGuard()} />);
        const tile = unknown.container.querySelector('.admin-setup-wizard-header__tile path');
        assert.equal(tile?.getAttribute('d'), fallback, 'the fixture names a glyph the set does not hold');
        cleanup();

        const config = { ...multiScopePageConfig, wizard: { ...multiScopePageConfig.wizard, icon: '' } };
        const none = renderWithin(<FrameHeader guard={recordingGuard()} />, config);
        assert.equal(none.container.querySelector('.admin-setup-wizard-header__tile'), null);
    });
});

describe('scope bar', () => {
    const named = withPhrases(multiScopePageConfig, {
        'frame.scope.website': 'Website · %1',
        'frame.scope.store': 'Store view · %1',
        'frame.scope.store.applies': 'Only %1',
    });

    it('renders nothing, and takes no space, for a wizard whose state holds one scope', () => {
        const { container } = renderWithin(<ScopeBar />, pageConfigOf(defaultOnlyState));

        assert.equal(container.childElementCount, 0);
    });

    it('lists every scope of the state in tree order, store views indented, the current one selected', () => {
        renderWithin(<ScopeBar />, at('store:1', named));
        const select = screen.getByRole<HTMLSelectElement>('combobox', { name: 'frame.scope.label' });
        const options = within(select).getAllByRole<HTMLOptionElement>('option');

        assert.deepEqual(
            options.map((option) => option.value),
            ['default', 'website:1', 'store:1', 'store:2', 'website:2', 'store:3'],
        );
        assert.deepEqual(options.map((option) => option.textContent), [
            'frame.scope.default',
            'Website · scope.main',
            '    Store view · scope.main_en',
            '    Store view · scope.main_fr',
            'Website · scope.second',
            '    Store view · scope.second_en',
        ]);
        assert.equal(select.value, 'store:1');
        assert.deepEqual(options.filter((option) => option.selected).map((option) => option.value), ['store:1']);
        assert.ok(screen.getByText('Only scope.main_en'), 'says what the scope\'s values apply to');
    });

    it('switches the scope being edited', () => {
        renderWithin(<ScopeBar />, named);
        const select = screen.getByRole<HTMLSelectElement>('combobox', { name: 'frame.scope.label' });

        fireEvent.change(select, { target: { value: 'store:3' } });

        assert.equal(screen.getByRole<HTMLSelectElement>('combobox').value, 'store:3');
        assert.ok(screen.getByText('Only scope.second_en'));
    });

    it('holds the scope still while a save is in flight', () => {
        renderWithin(<><ScopeBar /><StartSave /></>);
        fireEvent.click(screen.getByRole('button', { name: 'start save' }));

        assert.equal(screen.getByRole('combobox', { name: 'frame.scope.label' }).hasAttribute('disabled'), true);
    });
});

describe('stepper', () => {
    it('lists the steps as a navigation landmark with progress, the current one marked, each one visitable', () => {
        renderWithin(<Stepper narrow={false} />);
        const nav = screen.getByRole('navigation', { name: 'frame.stepper.label' });
        // Each step is named by its title and its status in words; the marker is hidden from assistive technology.
        const steps = [
            'step.basics.title frame.step.status.current',
            'step.display.title frame.step.status.todo',
            'step.remote.title frame.step.status.todo',
        ].map((name) => within(nav).getByRole('button', { name }));
        assert.equal(within(nav).getAllByRole('button').length, 3);
        assert.equal(steps[0]?.getAttribute('aria-current'), 'step');
        const progress = within(nav).getByRole('progressbar', { name: 'frame.stepper.progress' });
        assert.deepEqual(
            [progress.getAttribute('aria-valuenow'), progress.getAttribute('aria-valuemax')],
            ['0', '3'],
        );

        fireEvent.click(screen.getByRole('button', { name: /step\.remote\.title/ }));

        assert.equal(screen.getByRole('button', { name: /step\.remote\.title/ }).getAttribute('aria-current'), 'step');
        assert.equal(screen.getByRole('button', { name: /step\.basics\.title/ }).hasAttribute('aria-current'), false);
    });

    it('draws chips when narrow, the status said to assistive technology alone', () => {
        renderWithin(<Stepper narrow />);
        const nav = screen.getByRole('navigation', { name: 'frame.stepper.label' });
        const current = within(nav).getByRole('button', { name: /step\.basics\.title/ });

        assert.equal(current.getAttribute('aria-current'), 'step');
        assert.equal(current.querySelector('.hui-sr-only')?.textContent, 'frame.step.status.current');
        assert.equal(within(nav).queryByRole('progressbar'), null);
    });

    it('lets no step be visited while a save is in flight', () => {
        renderWithin(<><Stepper narrow={false} /><StartSave /></>);
        fireEvent.click(screen.getByRole('button', { name: 'start save' }));

        const nav = screen.getByRole('navigation', { name: 'frame.stepper.label' });
        assert.ok(within(nav).getAllByRole('button').every((step) => step.hasAttribute('disabled')));
    });
});

describe('step heading', () => {
    it('names the step as a heading that script can focus, with its place, intro and the way to skip it', () => {
        let skipped = 0;
        renderWithin(
            <StepHeading
                id="step-title"
                icon="tune"
                counter="Step 2 of 3"
                title="Display"
                intro="How the list looks."
                skip={{ label: 'Skip this step', onSkip: () => void skipped++ }}
            />,
        );
        const heading = screen.getByRole('heading', { level: 2, name: 'Display' });
        assert.equal(heading.id, 'step-title');
        assert.equal(heading.getAttribute('tabindex'), '-1');
        assert.ok(screen.getByText('Step 2 of 3'));
        assert.ok(screen.getByText('How the list looks.'));

        fireEvent.click(screen.getByRole('button', { name: 'Skip this step' }));
        assert.equal(skipped, 1);
    });

    it('offers no skip for a step that cannot be skipped', () => {
        renderWithin(<StepHeading id="step-title" icon="tune" counter="Step 1 of 3" title="Basics" />);

        assert.equal(screen.queryByRole('button'), null);
    });
});

describe('footer', () => {
    it('goes back, announces what is unsaved, and keeps a busy primary action focusable but inert', () => {
        let back = 0;
        let forward = 0;
        renderWithin(
            <Footer
                back={{ label: 'Back', onClick: () => void back++, disabled: false }}
                status={{ text: '2 unsaved changes', note: 'saved with Save all in the last step', dirty: true }}
                primary={{ label: 'Saving…', icon: 'save', onClick: () => void forward++, disabled: true, busy: true }}
            />,
        );
        const status = screen.getByRole('status');
        assert.equal(status.textContent, '2 unsaved changessaved with Save all in the last step');
        assert.equal(status.getAttribute('data-dirty'), 'true');

        fireEvent.click(screen.getByRole('button', { name: 'Back' }));
        const primary = screen.getByRole('button', { name: 'Saving…' });
        fireEvent.click(primary);

        assert.deepEqual([back, forward], [1, 0]);
        assert.equal(primary.hasAttribute('disabled'), false);
        assert.deepEqual([primary.getAttribute('aria-busy'), primary.getAttribute('aria-disabled')], ['true', 'true']);
    });

    it('disables Back on the first step and the primary action while it cannot run', () => {
        renderWithin(
            <Footer
                back={{ label: 'Back', onClick: () => undefined, disabled: true }}
                status={{ text: 'No unsaved changes', dirty: false }}
                primary={{
                    label: 'Continue',
                    icon: 'arrow_forward',
                    onClick: () => undefined,
                    disabled: true,
                    busy: false,
                }}
            />,
        );

        assert.equal(screen.getByRole('button', { name: 'Back' }).hasAttribute('disabled'), true);
        assert.equal(screen.getByRole('button', { name: 'Continue' }).hasAttribute('disabled'), true);
        assert.equal(screen.getByRole('status').getAttribute('data-dirty'), 'false');
    });
});
