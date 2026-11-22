/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The built files, run as the page runs them. The build script builds the workspace's own outputs — the shell's
 * entry module `wizard.js` and the SDK — and the fixture plug-in into a temporary directory; a resolve hook plays the
 * page's import map, sending the bare specifiers to the built files and to the admin UI kit's own (its module and the
 * UI library's three entry points, as the page host maps them); then `wizard.js` starts on the markup the host
 * prints for the fixture wizard, whose configuration names the plug-in.
 *
 * The plug-in's step reads a setting and its draft item through the SDK's hooks and draws them with the kit's parts
 * the SDK publishes, whose setting field and switches read the same hooks and the kit's printed wording; the shell's review lists the item's rows at their scope, with
 * the plug-in's section under them and its label on the primary button while they are pending; the header shows its
 * badge, and once a change is saved through the network the page holds, the saved panel shows the plug-in's title,
 * fact and way on. That only works
 * when the shell and the plug-in share one SDK, and so one context: a second copy anywhere would leave the plug-in's
 * hooks without a provider. Tests of the sources cannot see that, because there every import resolves to the same
 * file.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, it, mock } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { waitFor, within } from '@testing-library/preact';
import { withField } from '../src/test/fixtures/wire-state.ts';
import { FRAME_PHRASES, placeWizardPage, printedConfig } from '../src/test/wizard-page.ts';

const WORKSPACE = fileURLToPath(new URL('..', import.meta.url));
const PLUGIN = '@test/wizard-plugin';

let built = '';

function build(entries: string): void {
    execFileSync(
        process.execPath,
        [join(WORKSPACE, 'scripts/build.mjs'), '--entries', join(WORKSPACE, entries), '--out', built],
        { stdio: 'pipe' },
    );
}

before(async () => {
    // The real path: module URLs name it, and a temporary directory is often reached through a symbolic link.
    built = await realpath(await mkdtemp(join(tmpdir(), 'admin-setup-wizard-built-')));
    build('scripts/entries.mjs');
    build('test/fixtures/plugin/entries.mjs');
    // The browser runs every file as an ES module; so does Node, once the directory says so.
    await writeFile(join(built, 'package.json'), '{"type":"module"}');

    // The kit's built module, where the test processes' own resolve hook finds it.
    const kit = await realpath(fileURLToPath(import.meta.resolve('@hryvinskyi/admin-ui')));
    const kitFiles = dirname(kit);
    const importMap: Readonly<Record<string, string>> = {
        preact: pathToFileURL(join(kitFiles, 'vendor/preact.js')).href,
        'preact/hooks': pathToFileURL(join(kitFiles, 'vendor/preact-hooks.js')).href,
        'preact/jsx-runtime': pathToFileURL(join(kitFiles, 'vendor/preact-jsx-runtime.js')).href,
        // A module of its own: the sources this test file imports have loaded the kit already, with the workspace's
        // UI library; the page's kit runs on the UI library the page host maps.
        '@hryvinskyi/admin-ui': `${pathToFileURL(kit).href}?page`,
        '@hryvinskyi/admin-setup-wizard': pathToFileURL(join(built, 'sdk.js')).href,
        [PLUGIN]: pathToFileURL(join(built, 'wizard-plugin.js')).href,
    };
    /** The files the page loads: what this test built, and the kit's. */
    const pageFiles = [pathToFileURL(built).href, pathToFileURL(kitFiles).href].map((url) => `${url}/`);
    registerHooks({
        resolve: (specifier, context, nextResolve) => {
            const url = importMap[specifier];
            const parent = context.parentURL ?? '';
            return url !== undefined && pageFiles.some((files) => parent.startsWith(files))
                ? { url, shortCircuit: true, format: 'module' }
                : nextResolve(specifier, context);
        },
    });
});

after(async () => {
    await rm(built, { recursive: true, force: true });
});

/**
 * The frame's phrases, with readable text where this test reads it, and the plug-in's item issue. The switches' own
 * wording is the kit's, printed in the document's kit part.
 */
const PHRASES: Readonly<Record<string, string>> = {
    ...FRAME_PHRASES,
    'frame.review.flag.yes': 'Yes',
    'frame.review.flag.no': 'No',
    'frame.field.reach.store': 'Store view',
    'frame.origin.inherited': 'Inherited from %1',
    'frame.action.override': 'Override here',
    'frame.step.review.title': 'Review and save',
    'test.rows.none': 'Switch one row on.',
    'frame.field.reach.default': 'Default',
    'test.save.label': 'Save and switch on',
    'test.section.title': 'Rows',
    'test.section.text': '%1 rows switched',
    'test.section.go': 'Back to the rows',
    'test.saved.title': 'Rows saved.',
    'test.saved.rows': 'Rows',
    'test.saved.next': 'Next',
    'test.saved.link': 'See the rows',
    'test.saved.open': 'Open the rows',
    'test.badge.on': 'Rows on',
    'test.badge.off': 'Rows off',
};

/** The store's answer to the settings save: each change saved, and the printed state with the new store name. */
function answerSettingsSave(url: string, init?: RequestInit): Promise<Response> {
    if (!new URL(url).pathname.startsWith('/admin/hryvinskyi_setup_wizard/wizard/save/') || init?.method !== 'POST') {
        return Promise.reject(new Error(`This test answers the settings save only, not ${url}`));
    }
    const state = withField(Reflect.get(Object(printedConfig()), 'state'), ['settings', 0, 'values', 'website:1'], 'Renamed');
    const results = [{ scope: 'website:1', key: 'store_name', status: 'saved' }];
    return Promise.resolve(new Response(JSON.stringify({ results, state }), { status: 200 }));
}

it('runs the built shell with the built plug-in\'s step reading the shell\'s provider, from one SDK', async () => {
    const logged = mock.method(console, 'error', () => undefined);
    const root = placeWizardPage(document, PHRASES);

    await import(pathToFileURL(join(built, 'wizard.js')).href);

    const identity = (): string | null | undefined => root.querySelector('[data-testid="identity"]')?.textContent;
    await waitFor(() => assert.equal(identity(), 'Test Shop · 1 · 3'));
    assert.equal(root.querySelector('[data-role="admin-setup-wizard-loading"]'), null, 'the loading line is gone');
    assert.equal(within(root).getByRole('heading', { level: 1 }).textContent, 'Set up the test feature');
    assert.equal(within(root).getByRole('heading', { level: 2 }).textContent, 'Store identity');
    const stepper = within(root).getByRole('navigation', { name: 'frame.stepper.label' });
    const titles = [...stepper.querySelectorAll('.admin-setup-wizard-step__title')].map((title) => title.textContent);
    assert.deepEqual(titles, ['Store identity', 'Review and save'], 'the review is the closing step');

    const field = root.querySelector('.hui-field');
    assert.ok(field instanceof HTMLElement, 'the plug-in draws the SDK\'s setting field');
    assert.equal(field.querySelector('label')?.textContent, 'Store Name');
    assert.equal(field.querySelector('input')?.disabled, true, 'the store name is inherited at the website');
    assert.match(field.textContent ?? '', /Inherited from Default Config/);

    const row = root.querySelector('[role="switch"][aria-label="one"]');
    assert.ok(row instanceof HTMLElement);
    assert.deepEqual([row.getAttribute('aria-checked'), row.textContent], ['true', 'Yes']);
    row.click();
    await waitFor(() => assert.equal(
        root.querySelector('[role="switch"][aria-label="one"]')?.textContent,
        'No',
        'the edit applies',
    ));

    within(stepper).getByRole('button', { name: /^Review and save/ }).click();
    await waitFor(() => assert.ok(within(root).getByRole('table', { name: 'frame.review.changes' })));
    const table = within(root).getByRole('table', { name: 'frame.review.changes' });
    const rows = within(table).getAllByRole('row').filter((item) => within(item).queryAllByRole('cell').length > 0);
    assert.deepEqual(
        rows.map((item) => within(item).getAllByRole('cell').map((cell) => cell.textContent).slice(0, 2)),
        [['Yes', 'No']],
        'the item\'s row, worded by the item',
    );
    assert.match(rows[0]?.textContent ?? '', /Default/, 'at the scope the item names');
    assert.equal(root.querySelector('[data-testid="rows-section"]')?.textContent, '1 rows switched', 'its section');
    const badge = (): string | null | undefined =>
        root.querySelector('.admin-setup-wizard-header__actions .hui-badge')?.textContent;
    assert.equal(badge(), 'Rows on', 'its badge, from what is stored');

    const primary = (): string | null | undefined =>
        root.querySelector('.admin-setup-wizard-footer .hui-button--primary')?.textContent;
    assert.equal(primary(), 'Save and switch on', 'its label while its rows are switched');

    within(stepper).getByRole('button', { name: /^Store identity/ }).click();
    await waitFor(() => assert.ok(root.querySelector('[role="switch"][aria-label="one"]')));
    root.querySelector<HTMLElement>('[role="switch"][aria-label="one"]')?.click();
    within(root).getByRole('button', { name: 'Override here' }).click();
    await waitFor(() => assert.equal(within(root).getByLabelText<HTMLInputElement>('Store Name').disabled, false));
    const name = within(root).getByLabelText<HTMLInputElement>('Store Name');
    name.value = 'Renamed';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    within(stepper).getByRole('button', { name: /^Review and save/ }).click();
    await waitFor(() => assert.equal(primary(), 'frame.action.save_all', 'the frame\'s label once its rows are not'));
    assert.equal(root.querySelector('[data-testid="rows-section"]')?.textContent, '0 rows switched');

    const fetched = mock.method(globalThis, 'fetch', answerSettingsSave);
    within(root).getByRole('button', { name: 'frame.action.save_all' }).click();
    await waitFor(() => assert.ok(within(root).getByRole('heading', { level: 3, name: 'Rows saved.' })));
    assert.equal(fetched.mock.callCount(), 1, 'the settings only: the item has nothing pending');
    fetched.mock.restore();
    const facts = [...root.querySelectorAll('.hui-facts__item')].map((fact) => fact.textContent);
    assert.deepEqual(facts, ['frame.success.fact.changes1', 'frame.success.fact.scopesMain Website', 'Rows1']);
    assert.ok(within(root).getByRole('heading', { level: 3, name: 'Next' }), 'its way on, as a card');
    assert.equal(within(root).getByRole('link', { name: 'Open the rows' }).getAttribute('href'), 'https://admin.test/rows');
    assert.equal(root.querySelector('[data-testid="rows-section"]'), null, 'no section once everything is saved');
    assert.equal(badge(), 'Rows on');

    assert.deepEqual(logged.mock.calls.map((call) => call.arguments.map(String).join(' ')), []);
});
