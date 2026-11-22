/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

/**
 * The review and save step inside the frame: the table of pending changes (settings worded from their kind, draft
 * item rows as their item words them), discarding, what holds Save all back, and what each row says after a save —
 * saved rows leave, the others stay with their outcome, and the next Save all sends only those.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/preact';
import type { JSX } from 'preact';
import {
    itemEdit,
    RequestError,
    requireStepId,
    useWizard,
    type PluginRegister,
    type RegisteredDraftItem,
    type SaveRequest,
    type SaveResponse,
    type SaveResult,
    type StepContribution,
    type WizardAction,
} from '@hryvinskyi/admin-setup-wizard';
import { rowsItem, rowsServer, serveRows, type RowsState, type RowSwitch } from '../../test/fake-items.ts';
import {
    deferred,
    recordingSettings,
    recordingTransports,
    settle,
    type CallRecord,
    type ItemCall,
    type RecordingSettings,
    type RecordingTransports,
} from '../../test/fakes.ts';
import { itemId, key, scope, snapshotOf } from '../../test/fixtures/ids.ts';
import { address, multiScopePageConfig } from '../../test/fixtures/page-config.ts';
import { multiScopeState, withChanges } from '../../test/fixtures/wire-state.ts';
import { renderShell, type RenderedShell } from '../../test/render-shell.tsx';
import { stepNamed } from '../../test/wizard-harness.tsx';

afterEach(cleanup);

const TEST_ITEM = rowsItem(itemId('test_item'));
const OTHER_ITEM = rowsItem(itemId('other_item'));

const set = (at: string, setting: string, value: string | boolean | { readonly replace: string }): WizardAction =>
    ({ type: 'set', scope: scope(at), key: key(setting), value });
const inherit = (at: string, setting: string): WizardAction =>
    ({ type: 'inherit', scope: scope(at), key: key(setting) });
const switchRow = (item: RegisteredDraftItem<RowsState, RowSwitch>, code: string, enabled: boolean): WizardAction =>
    ({ type: 'editItem', edit: itemEdit(item, { code, enabled }) });

/**
 * A step standing in for the steps before the review: a button per named list of store actions, so a test makes the
 * same edits a person makes there, then moves on to the review.
 */
function probeStep(lists: Readonly<Record<string, readonly WizardAction[]>>): StepContribution {
    function ProbeStep(): JSX.Element {
        const { dispatch } = useWizard();
        return (
            <div>
                {Object.entries(lists).map(([name, actions]) => (
                    <button key={name} type="button" onClick={() => actions.forEach(dispatch)}>{name}</button>
                ))}
            </div>
        );
    }
    return { ...stepNamed('sample'), component: ProbeStep };
}

interface ReviewOptions {
    readonly settings?: RecordingSettings;
    readonly transports?: RecordingTransports;
    /** The steps besides the probe; by default the fixture's three. */
    readonly steps?: readonly StepContribution[];
    /** The test item, when a test needs one that reports issues; by default one that reports none. */
    readonly testItem?: RegisteredDraftItem<RowsState, RowSwitch>;
    /** The lists clicked before moving on; by default all of them. */
    readonly now?: readonly string[];
}

const DEFAULT_STEPS = [stepNamed('basics'), stepNamed('display'), stepNamed('remote')];

/** Opens the wizard on the probe step, makes the named edits and goes on to the review. */
function reviewAfter(
    lists: Readonly<Record<string, readonly WizardAction[]>>,
    options: ReviewOptions = {},
): RenderedShell {
    const testItem = options.testItem ?? TEST_ITEM;
    const items: PluginRegister = (sdk) => {
        sdk.registerDraftItem(testItem);
        sdk.registerDraftItem(OTHER_ITEM);
    };
    const shell = renderShell(multiScopePageConfig, {
        steps: [...(options.steps ?? DEFAULT_STEPS), probeStep(lists)],
        plugins: [items],
        step: requireStepId('sample'),
        ...(options.settings === undefined ? {} : { settings: options.settings }),
        ...(options.transports === undefined ? {} : { itemTransports: options.transports.transports }),
    });
    (options.now ?? Object.keys(lists)).forEach((name) => fireEvent.click(screen.getByRole('button', { name })));
    fireEvent.click(screen.getByRole('button', { name: 'frame.action.continue' }));
    assert.equal(screen.getByRole('heading', { level: 2 }).textContent, 'frame.step.review.title');
    return shell;
}

const table = (): HTMLElement => screen.getByRole('table', { name: 'frame.review.changes' });

/** The rows that carry a change: not the column headers, not a group's heading. */
const changeRows = (): HTMLElement[] =>
    within(table()).getAllByRole('row').filter((row) => within(row).queryAllByRole('cell').length > 0);

const labelOf = (row: HTMLElement): string => within(row).getByRole('rowheader').textContent ?? '';

const cellTexts = (row: HTMLElement): string[] => within(row).getAllByRole('cell')
    .filter((cell) => cell.getAttribute('aria-hidden') !== 'true')
    .map((cell) => cell.textContent ?? '');

const saveAll = (): HTMLElement => screen.getByRole('button', { name: 'frame.action.save_all' });

const footer = (): string => document.querySelector('.admin-setup-wizard-footer [role="status"]')?.textContent ?? '';

const savedResult = (at: string, setting: string): SaveResult =>
    ({ scope: scope(at), key: key(setting), status: 'saved' });

/** The answer of a store that saves every change it is sent. */
function storeEverything(request: SaveRequest): Promise<SaveResponse> {
    return Promise.resolve({
        results: request.changes.map((change) => savedResult(change.scope, change.key)),
        snapshot: snapshotOf(withChanges(multiScopeState, request.changes)),
    });
}

describe('the review step without changes', () => {
    it('says there is nothing to save, and Save all waits', () => {
        reviewAfter({});
        assert.ok(screen.getByRole('heading', { level: 3, name: 'frame.review.nothing.title' }));
        assert.ok(screen.getByText('frame.review.nothing.text'));
        assert.equal(screen.queryByRole('table'), null);
        assert.equal(saveAll().hasAttribute('disabled'), true);
    });
});

describe('the table of changes', () => {
    it('is a table with column headers, each change against what is stored at its scope', () => {
        reviewAfter({ edit: [set('website:1', 'shop_name', 'Renamed')] });

        const headers = within(table()).getAllByRole('columnheader').map((header) => header.textContent);
        assert.deepEqual(headers, [
            'frame.review.column.setting',
            'frame.review.column.current',
            'frame.review.column.new',
            'frame.scope.label',
        ]);
        const [row, ...others] = changeRows();
        assert.deepEqual(others, []);
        assert.ok(row);
        assert.equal(labelOf(row), 'shop_name');
        const [current, next, where] = cellTexts(row);
        assert.equal(current, 'Main shopframe.origin.inherited', 'what the website takes now, and from where');
        assert.equal(next, 'Renamed');
        assert.match(where ?? '', /^scope\.mainframe\.review\.discard$/);
        assert.equal(screen.getByText('frame.review.count').textContent, 'frame.review.count');
    });

    it('words a flag, a choice by its option and a scope going back to inheriting', () => {
        reviewAfter({
            edit: [
                set('default', 'notify_admin', false),
                set('store:2', 'layout', 'wide'),
                inherit('store:1', 'layout'),
            ],
        });

        const rows = changeRows();
        assert.deepEqual(rows.map(labelOf), ['notify_admin', 'layout', 'layout']);
        assert.deepEqual(rows.map(cellTexts).map((cells) => cells.slice(0, 2)), [
            ['frame.review.flag.yes', 'frame.review.flag.no'],
            ['layout.wide', 'frame.action.inheritframe.review.inherited_value'],
            ['layout.compactframe.origin.inherited_built_in', 'layout.wide'],
        ], 'scope by scope: the store view going back to inheriting, then the one that takes its own value');
    });

    it('never shows a secret, only that one is stored and that it will be replaced', () => {
        reviewAfter({ edit: [set('default', 'api_secret', { replace: 'top-secret-value' })] });

        const [row] = changeRows();
        assert.ok(row);
        assert.deepEqual(cellTexts(row).slice(0, 2), ['frame.review.secret', 'frame.review.secret.replace']);
        assert.equal(table().textContent?.includes('top-secret-value'), false);
    });

    it('shows a draft item\'s rows as the item words them, with no scope', () => {
        reviewAfter({ edit: [switchRow(TEST_ITEM, 'beta', true)] });

        const [row] = changeRows();
        assert.ok(row);
        assert.equal(labelOf(row), 'beta');
        assert.deepEqual(cellTexts(row), ['false', 'true', 'frame.review.discard']);
        assert.equal(within(row).getByRole('button').getAttribute('aria-label'), 'frame.review.discard_row.unscoped');
        assert.equal(screen.getByText('frame.changes.one').textContent, 'frame.changes.one', 'no scope to count');
    });

    it('groups the rows by step in wizard order, settings before items, a step not on the page last', () => {
        reviewAfter(
            {
                edit: [
                    switchRow(TEST_ITEM, 'beta', true),
                    set('default', 'retention_days', '30'),
                    set('default', 'layout', 'wide'),
                    set('default', 'notify_admin', false),
                ],
            },
            { steps: [stepNamed('basics'), stepNamed('remote')] },
        );

        const groups = within(table()).getAllByRole('rowgroup').slice(1);
        assert.deepEqual(groups.map((group) => group.querySelector('th[scope="rowgroup"]')?.textContent), [
            'frame.review.group',
            'frame.review.group',
            'frame.review.group.other',
        ]);
        assert.deepEqual(changeRows().map(labelOf), ['notify_admin', 'beta', 'retention_days', 'layout']);
    });
});

describe('discarding', () => {
    it('drops one change, leaves no edit behind and moves focus to the table', () => {
        const shell = reviewAfter({
            edit: [set('default', 'notify_admin', false), switchRow(TEST_ITEM, 'beta', true)],
        });

        const [flag] = changeRows();
        assert.ok(flag);
        fireEvent.click(within(flag).getByRole('button', { name: 'frame.review.discard_row' }));

        assert.deepEqual(changeRows().map(labelOf), ['beta']);
        assert.equal(document.activeElement, screen.getByRole('heading', { level: 3, name: 'frame.review.changes' }));
        assert.equal(footer(), 'frame.footer.unsaved.one');

        const [item] = changeRows();
        assert.ok(item);
        fireEvent.click(within(item).getByRole('button', { name: 'frame.review.discard_row.unscoped' }));
        const nothing = screen.getByRole('heading', { level: 3, name: 'frame.review.nothing.title' });
        assert.equal(document.activeElement, nothing);
        assert.equal(footer(), 'frame.footer.none');
        assert.deepEqual(shell.logger.errors, []);
    });

    it('drops everything once the person confirms, the question reachable and put away by keyboard', () => {
        reviewAfter({ edit: [set('default', 'notify_admin', false), switchRow(TEST_ITEM, 'beta', true)] });

        const discardAll = screen.getByRole('button', { name: 'frame.review.discard_all' });
        fireEvent.click(discardAll);
        const question = screen.getByRole('group', { name: 'frame.review.discard_all.confirm' });
        const keep = within(question).getByRole('button', { name: 'frame.review.discard_all.no' });
        assert.equal(document.activeElement, keep);

        fireEvent.keyDown(question, { key: 'Escape' });
        assert.equal(screen.queryByRole('group', { name: 'frame.review.discard_all.confirm' }), null);
        assert.equal(document.activeElement, screen.getByRole('button', { name: 'frame.review.discard_all' }));
        assert.equal(changeRows().length, 2, 'kept');

        fireEvent.click(screen.getByRole('button', { name: 'frame.review.discard_all' }));
        fireEvent.click(screen.getByRole('button', { name: 'frame.review.discard_all.no' }));
        assert.equal(changeRows().length, 2, 'kept');

        fireEvent.click(screen.getByRole('button', { name: 'frame.review.discard_all' }));
        fireEvent.click(screen.getByRole('button', { name: 'frame.review.discard_all.yes' }));
        assert.ok(screen.getByRole('heading', { level: 3, name: 'frame.review.nothing.title' }));
        assert.equal(footer(), 'frame.footer.none');
    });
});

describe('what holds Save all back', () => {
    it('names a step with problems at a scope it would write, and opens it at that scope', () => {
        const settings = recordingSettings(storeEverything);
        reviewAfter({ edit: [set('website:1', 'reference_code', 'not a reference')] }, { settings });

        assert.equal(saveAll().hasAttribute('disabled'), true);
        const strip = screen.getByRole('alert');
        assert.ok(within(strip).getByText('frame.review.blocked'));
        assert.ok(within(strip).getByText('frame.review.blocked.item'));
        fireEvent.click(saveAll());
        assert.equal(settings.calls.length, 0);

        fireEvent.change(screen.getByRole('combobox', { name: 'frame.scope.label' }), { target: { value: 'default' } });
        fireEvent.click(within(strip).getByRole('button', { name: 'frame.action.go_to_step' }));
        assert.equal(screen.getByRole('heading', { level: 2 }).textContent, 'step.basics.title');
        assert.equal(screen.getByRole<HTMLSelectElement>('combobox', { name: 'frame.scope.label' }).value, 'website:1');
    });

    it('names a pending draft item\'s issue in the item\'s words, and opens its step', () => {
        const testItem = rowsItem(itemId('test_item'), (state) => (state.edits.size === 0
            ? []
            : [{ step: requireStepId('basics'), row: null, message: 'item.problem' }]));
        reviewAfter({ edit: [switchRow(testItem, 'alpha', false)] }, { testItem });

        assert.equal(saveAll().hasAttribute('disabled'), true);
        const strip = screen.getByRole('alert');
        assert.ok(within(strip).getByText('step.basics.title'));
        assert.ok(within(strip).getByText('item.problem'));
        fireEvent.click(within(strip).getByRole('button', { name: 'frame.action.go_to_step' }));
        assert.equal(screen.getByRole('heading', { level: 2 }).textContent, 'step.basics.title');
    });
});

describe('saving everything', () => {
    it('stores every change, then says how many were saved and where', async () => {
        const settings = recordingSettings(storeEverything);
        const server = rowsServer({ rows: [{ code: 'alpha', enabled: true }, { code: 'beta', enabled: false }] });
        const transports = recordingTransports((call) => Promise.resolve(serveRows(server, call.body)));
        reviewAfter(
            { edit: [set('website:1', 'shop_name', 'Renamed'), switchRow(TEST_ITEM, 'beta', true)] },
            { settings, transports },
        );

        fireEvent.click(saveAll());
        await act(settle);

        assert.deepEqual(settings.calls, [
            { changes: [{ scope: 'website:1', key: 'shop_name', op: 'set', value: 'Renamed' }] },
        ]);
        assert.deepEqual(transports.calls, [
            { item: itemId('test_item'), endpoint: 'save', body: { rows: [{ code: 'beta', enabled: true }] } },
        ]);
        const panel = document.querySelector('.admin-setup-wizard-success');
        assert.ok(panel instanceof HTMLElement);
        assert.equal(panel.getAttribute('role'), 'status', 'the success is announced');
        assert.ok(within(panel).getByRole('heading', { level: 3, name: 'frame.success.count.other' }));
        const facts = [...panel.querySelectorAll('.hui-facts__item')].map((fact) => fact.textContent);
        assert.deepEqual(facts, ['frame.success.fact.changes2', 'frame.success.fact.scopesscope.main']);
        assert.deepEqual(within(panel).queryAllByRole('link'), [], 'the header carries the ways out');
        const header = (name: string): string | null => screen.getByRole('link', { name }).getAttribute('href');
        assert.equal(header('frame.action.advanced'), address('config'));
        assert.equal(screen.queryByRole('table'), null);
        assert.equal(footer(), 'frame.footer.all_saved');
    });

    it('marks every row after a mixed save, says it is partial, and sends only the rest again', async () => {
        const log: CallRecord[] = [];
        let settingsCalls = 0;
        const settings = recordingSettings((request) => {
            settingsCalls++;
            if (settingsCalls > 1) {
                return storeEverything(request);
            }
            const stored = request.changes.filter((change) => change.key === 'notify_admin');
            return Promise.resolve({
                results: request.changes.map((change): SaveResult => (change.key === 'layout'
                    ? { scope: scope(change.scope), key: key(change.key), status: 'failed', reason: 'locked' }
                    : savedResult(change.scope, change.key))),
                snapshot: snapshotOf(withChanges(multiScopeState, stored)),
            });
        }, log);
        const testServer = rowsServer({ rows: [{ code: 'alpha', enabled: true }, { code: 'beta', enabled: false }] });
        testServer.refuse.add('alpha');
        const otherServer = rowsServer({ rows: [{ code: 'gamma', enabled: false }] });
        let otherCalls = 0;
        const transports = recordingTransports((call: ItemCall) => {
            if (call.item === itemId('test_item')) {
                return Promise.resolve(serveRows(testServer, call.body));
            }
            otherCalls++;
            return otherCalls === 1
                ? Promise.reject(new RequestError('timeout'))
                : Promise.resolve(serveRows(otherServer, call.body));
        }, log);
        const shell = reviewAfter(
            {
                edit: [
                    set('default', 'notify_admin', false),
                    set('store:2', 'layout', 'wide'),
                    switchRow(TEST_ITEM, 'alpha', false),
                    switchRow(TEST_ITEM, 'beta', true),
                    switchRow(OTHER_ITEM, 'gamma', true),
                ],
            },
            { settings, transports },
        );

        fireEvent.click(saveAll());
        await act(settle);

        const alerts = screen.getAllByRole('alert').map((alert) => alert.textContent);
        assert.deepEqual(alerts, ['frame.request.timeout', 'frame.save.partial']);
        const rows = changeRows();
        assert.deepEqual(rows.map(labelOf), ['alpha', 'gamma', 'layout'], 'the saved rows left the list');
        const outcome = (row: HTMLElement | undefined): string | null | undefined =>
            row?.querySelector('.admin-setup-wizard-review__outcome')?.textContent;
        assert.deepEqual(rows.map(outcome), [
            'alpha cannot change',
            'frame.review.outcome.timeout',
            'frame.review.outcome.locked',
        ]);
        assert.deepEqual(rows.map((row) => row.getAttribute('data-outcome')), ['refused', 'failed', 'refused']);
        assert.equal(footer(), 'frame.footer.unsaved.other');
        assert.equal(saveAll().hasAttribute('disabled'), false);

        log.length = 0;
        fireEvent.click(saveAll());
        await act(settle);
        assert.deepEqual(log, [
            { to: 'settings', request: { changes: [{ scope: 'store:2', key: 'layout', op: 'set', value: 'wide' }] } },
            {
                to: 'item',
                item: itemId('test_item'),
                endpoint: 'save',
                body: { rows: [{ code: 'alpha', enabled: false }] },
            },
            {
                to: 'item',
                item: itemId('other_item'),
                endpoint: 'save',
                body: { rows: [{ code: 'gamma', enabled: true }] },
            },
        ], 'only the three rows still pending are sent');
        assert.deepEqual(shell.logger.errors, []);
    });

    it('says when nothing was stored because the server refused every change', async () => {
        const settings = recordingSettings((request) => Promise.resolve({
            results: request.changes.map((change): SaveResult => ({
                scope: scope(change.scope),
                key: key(change.key),
                status: 'failed',
                reason: 'refused',
                message: '<b>Not a shop name</b>',
            })),
            snapshot: snapshotOf(multiScopeState),
        }));
        reviewAfter({ edit: [set('default', 'shop_name', 'Renamed')] }, { settings });

        fireEvent.click(saveAll());
        await act(settle);

        assert.equal(screen.getByRole('alert').textContent, 'frame.save.none');
        const [row] = changeRows();
        assert.equal(row?.querySelector('.admin-setup-wizard-review__outcome')?.textContent, '<b>Not a shop name</b>');
        assert.equal(row?.querySelector('b'), null, 'the server\'s sentence is text, never markup');
    });

    it('keeps listing new changes made after a save instead of the success state', async () => {
        const settings = recordingSettings(storeEverything);
        reviewAfter(
            { first: [set('default', 'notify_admin', false)], second: [set('default', 'shop_name', 'Renamed')] },
            { settings, now: ['first'] },
        );
        fireEvent.click(saveAll());
        await act(settle);
        assert.ok(screen.getByText('frame.success.text'));

        const stepper = (): HTMLElement => screen.getByRole('navigation', { name: 'frame.stepper.label' });
        fireEvent.click(within(stepper()).getByRole('button', { name: /^step\.sample\.title/ }));
        fireEvent.click(screen.getByRole('button', { name: 'second' }));
        fireEvent.click(within(stepper()).getByRole('button', { name: /^frame\.step\.review\.title/ }));

        assert.equal(screen.queryByText('frame.success.text'), null);
        assert.deepEqual(changeRows().map(labelOf), ['shop_name']);
    });

    it('shows what was sent until the save settles: nothing can be discarded meanwhile', async () => {
        const answer = deferred<SaveResponse>();
        const settings = recordingSettings(() => answer.promise);
        reviewAfter(
            { edit: [set('default', 'notify_admin', false), set('default', 'shop_name', 'Renamed')] },
            { settings },
        );
        fireEvent.click(saveAll());

        const [row] = changeRows();
        assert.ok(row);
        fireEvent.click(within(row).getByRole('button', { name: 'frame.review.discard_row' }));
        assert.equal(changeRows().length, 2, 'what was sent is what is shown');

        await act(async () => {
            answer.reject(new RequestError('network'));
            await settle();
        });
        assert.equal(screen.getByRole('alert').textContent, 'frame.request.network');
        const outcomes = changeRows()
            .map((item) => item.querySelector('.admin-setup-wizard-review__outcome')?.textContent);
        assert.deepEqual(outcomes, [
            'frame.review.outcome.network',
            'frame.review.outcome.network',
        ]);
        const [first] = changeRows();
        assert.ok(first);
        fireEvent.click(within(first).getByRole('button', { name: 'frame.review.discard_row' }));
        assert.equal(changeRows().length, 1, 'editable again');
    });
});
