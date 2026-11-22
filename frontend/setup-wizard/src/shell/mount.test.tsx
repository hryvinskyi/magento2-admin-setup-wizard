/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The shell started from the markup the server prints for the fixture wizard, wired as the entry module wires it —
 * the frame's app, no built-in step, the review as the one closing step — with a fake network and a loader that hands
 * over a plug-in for the fixture wizard: its step shows the store name with the kit and reads the draft item the
 * page holds. Then a person's walk: one setting changed on the plug-in's step, reviewed, saved.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { act, fireEvent, waitFor, within } from '@testing-library/preact';
import type { JSX } from 'preact';
import {
    requireSettingKey,
    requireStepId,
    SettingField,
    textOf,
    TextInput,
    useDraftItem,
    useSetting,
    type PluginRegister,
} from '@hryvinskyi/admin-setup-wizard';
import { startWizard } from '../boot.tsx';
import { rowsItem } from '../test/fake-items.ts';
import { recordingFetch, recordingLogger, recordingNavigator, settle } from '../test/fakes.ts';
import { itemId } from '../test/fixtures/ids.ts';
import { withField } from '../test/fixtures/wire-state.ts';
import { FRAME_PHRASES, placeWizardPage, printedConfig } from '../test/wizard-page.ts';
import { App } from './App.tsx';
import { REVIEW_STEP } from './review/ReviewStep.tsx';

afterEach(() => {
    document.body.replaceChildren();
});

const PLUGIN = '@test/wizard-plugin';
const STORE_NAME = requireSettingKey('store_name');
const TEST_ITEM = rowsItem(itemId('test_item'));

/** The plug-in's step: the store name as a field of the kit, and how many rows the draft item holds. */
function IdentityStep(): JSX.Element {
    const name = useSetting(STORE_NAME);
    const rows = useDraftItem(TEST_ITEM);
    return (
        <div>
            <SettingField setting={name}>
                {(control) => (
                    <TextInput
                        id={control.id}
                        value={textOf(name.value)}
                        onInput={name.set}
                        onBlur={control.onBlur}
                        disabled={control.disabled}
                        invalid={control.invalid}
                        describedBy={control.describedBy}
                    />
                )}
            </SettingField>
            <p>{`rows: ${rows.state.stored.size}`}</p>
        </div>
    );
}

const register: PluginRegister = (sdk) => {
    sdk.registerDraftItem(TEST_ITEM);
    sdk.registerStep({
        id: requireStepId('identity'),
        icon: 'store',
        title: 'test.step.title',
        component: IdentityStep,
    });
};

/** Starts the shell on the printed page, the plug-in's specifier loading the fixture plug-in. */
async function start() {
    const root = placeWizardPage(document, FRAME_PHRASES);
    const network = recordingFetch();
    const logger = recordingLogger();
    const loaded: string[] = [];
    startWizard({
        App,
        builtIns: [],
        closing: [REVIEW_STEP],
        importModule: (specifier) => {
            loaded.push(specifier);
            return specifier === PLUGIN ? Promise.resolve({ default: register }) : Promise.reject(new Error(specifier));
        },
        fetch: network.fetch,
        navigator: recordingNavigator(),
        logger,
    });
    await waitFor(() => assert.ok(root.querySelector('.admin-setup-wizard-frame')));
    return { root, network, logger, loaded };
}

const stepTitles = (root: HTMLElement): (string | null | undefined)[] =>
    [...root.querySelectorAll('.admin-setup-wizard-step__title')].map((title) => title.textContent);

/** What the printed configuration says the save endpoint and the form key are. */
function printedSession(): { readonly save: string; readonly formKey: string } {
    const config = printedConfig();
    const save: unknown = Reflect.get(Reflect.get(Object(config), 'endpoints') ?? {}, 'save');
    const formKey: unknown = Reflect.get(Object(config), 'formKey');
    assert.ok(typeof save === 'string' && typeof formKey === 'string');
    return { save, formKey };
}

describe('the shell on the page the server prints', () => {
    it('starts with the wizard\'s title, the plug-in\'s step, the review last, and no loading line', async () => {
        const { root, logger, loaded } = await start();

        assert.deepEqual(loaded, [PLUGIN]);
        assert.equal(within(root).getByRole('heading', { level: 1 }).textContent, 'Set up the test feature');
        assert.deepEqual(stepTitles(root), ['Store identity', 'frame.step.review.title']);
        assert.equal(within(root).getByRole('heading', { level: 2 }).textContent, 'Store identity');
        assert.ok(within(root).getByText('rows: 1'), 'the plug-in reads the draft item the page holds');
        assert.equal(root.querySelector('[data-role="admin-setup-wizard-loading"]'), null, 'the loading line is gone');
        assert.equal(root.querySelector('script'), null);
        const scopes = within(root).getByRole<HTMLSelectElement>('combobox', { name: 'frame.scope.label' });
        assert.equal(scopes.value, 'website:1');
        assert.deepEqual(logger.errors, []);
    });

    it('walks one change from the plug-in\'s step through the review into the store', async () => {
        const { root, network, logger } = await start();
        const name = (): HTMLInputElement => within(root).getByLabelText<HTMLInputElement>('Store Name');
        assert.equal(name().disabled, true, 'the website inherits the store name');

        fireEvent.click(within(root).getByRole('button', { name: 'frame.action.override' }));
        fireEvent.input(name(), { target: { value: 'Renamed' } });
        fireEvent.click(within(root).getByRole('button', { name: 'frame.action.continue' }));
        assert.equal(within(root).getByRole('heading', { level: 2 }).textContent, 'frame.step.review.title');

        const table = within(root).getByRole('table', { name: 'frame.review.changes' });
        const rows = within(table).getAllByRole('row').filter((row) => within(row).queryAllByRole('cell').length > 0);
        assert.equal(rows.length, 1);
        const [row] = rows;
        assert.ok(row);
        assert.equal(within(row).getByRole('rowheader').textContent, 'Store Name');
        const cells = within(row).getAllByRole('cell').map((cell) => cell.textContent);
        assert.equal(cells[0], 'Test Shopframe.origin.inherited', 'the value the website takes now, and from where');
        assert.equal(cells[1], 'Renamed');

        fireEvent.click(within(root).getByRole('button', { name: 'frame.action.save_all' }));
        await act(settle);
        const [call, ...others] = network.calls;
        assert.deepEqual(others, []);
        assert.ok(call);
        const session = printedSession();
        assert.equal(`${call.url.origin}${call.url.pathname}`, session.save, 'the address the session holds');
        assert.equal(call.url.searchParams.get('form_key'), session.formKey);
        assert.equal(call.url.searchParams.get('isAjax'), 'true');
        assert.equal(call.init.method, 'POST');
        assert.deepEqual(JSON.parse(String(call.init.body)), {
            changes: [{ scope: 'website:1', key: 'store_name', op: 'set', value: 'Renamed' }],
        });

        const printed: unknown = Reflect.get(Object(printedConfig()), 'state');
        const state = withField(printed, ['settings', 0, 'values', 'website:1'], 'Renamed');
        await act(async () => {
            call.answer(200, { results: [{ scope: 'website:1', key: 'store_name', status: 'saved' }], state });
            await settle();
            await settle();
        });

        assert.equal(root.querySelector('table'), null, 'the saved row left the list');
        assert.ok(within(root).getByRole('heading', { level: 3, name: 'frame.success.count.one' }));
        const advanced = within(root).getByRole('link', { name: 'frame.action.advanced' });
        const atWebsite = /\/system_config\/edit\/section\/test_section\/website\/1\//;
        assert.match(advanced.getAttribute('href') ?? '', atWebsite, 'the header\'s way out at the scope edited');
        assert.deepEqual(logger.errors, []);
    });
});
